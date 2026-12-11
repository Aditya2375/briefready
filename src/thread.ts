import { analyse } from './engine'
import type { Category, Field } from './types'

/**
 * Thread mode.
 *
 * A request rarely arrives as one message. It arrives as a thread: the first mail, a reply that moves
 * the date, another that adds a page, a chat message that drops a feature. This module splits a pasted
 * thread into messages, runs the same rule layer on each one, and reports which message first stated
 * each point and which later message changed it, so scope drift points at a date and a sentence.
 *
 * It attributes; it does not decide. A point it cannot place stays unplaced and says so.
 */

export const THREAD_MAX = 24000

export interface ThreadMessage {
  /** 1-based, in reading order. */
  n: number
  start: number
  end: number
  header: string
  body: string
  who: string | null
  when: string | null
}

export interface ThreadChange {
  n: number
  quote: string
  when: string | null
  kind: 'changed' | 'dropped'
}

export interface ThreadPoint {
  key: string
  field: Field
  category: Category
  title: string
  quote: string
  first: number
  firstWhen: string | null
  changes: ThreadChange[]
}

export interface ThreadResult {
  messages: ThreadMessage[]
  points: ThreadPoint[]
  drift: ThreadPoint[]
  /** How the thread was read, in plain words, so the user can check the reading. */
  note: string
  order: 'as-pasted' | 'bottom-up'
}

const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'
const DATE_ANY = new RegExp(
  `(?:\\d{1,2}[\\/.-]\\d{1,2}[\\/.-]\\d{2,4})|(?:\\d{1,2}\\s+(?:${MONTH})[a-z]*\\.?(?:\\s*\\d{2,4})?)|(?:(?:${MONTH})[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s*\\d{2,4})?)|(?:\\d{4}-\\d{2}-\\d{2})|(?:\\d{1,2}:\\d{2}(?::\\d{2})?\\s*(?:am|pm)?)`,
  'i',
)

/** A line that starts a new message. */
const STARTS: { re: RegExp; kind: 'header' | 'quote-block' | 'chat' }[] = [
  { re: /^\s*-{2,}\s*(?:original message|forwarded message)\s*-{2,}\s*$/i, kind: 'quote-block' },
  { re: /^\s*On\s.{5,160}\bwrote:\s*$/i, kind: 'header' },
  { re: /^\s*From:\s*\S.{0,100}$/i, kind: 'header' },
  { re: /^\s*\[?\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\]?\s*[-–]?\s*[^:\n]{0,40}:/i, kind: 'chat' },
]

function firstDate(s: string): string | null {
  const m = DATE_ANY.exec(s)
  return m ? m[0].trim() : null
}

function senderOf(line: string, kind: 'header' | 'quote-block' | 'chat'): string | null {
  if (kind === 'chat') {
    // "12/5/26, 10:32 AM - Priya: text" and "[12/5/26, 10:32] Priya: text"
    const m = /(?:\]|[-–])\s*([^:\n]{1,40}):\s/.exec(line)
    if (m) return m[1].trim()
    const m2 = /^\s*\[?[\d\/.,:\s apm-]+\]?\s*([^:\n]{1,40}):\s/i.exec(line)
    return m2 ? m2[1].trim() : null
  }
  const from = /^\s*From:\s*"?([^"<\n]{1,60})"?\s*(?:<[^>\n]+>)?/i.exec(line)
  if (from) return from[1].trim()
  const on = /^\s*On\s.{5,120}?,\s*([^,<]{1,60}?)\s*(?:<[^>\n]+>)?\s+wrote:/i.exec(line)
  if (on) return on[1].trim()
  return null
}

/**
 * Splits a pasted thread into messages. Recognises Gmail and Outlook reply headers, "-----Original
 * Message-----" separators, and WhatsApp / chat export lines. When nothing marks a boundary, the text
 * is one message and says so.
 */
export function splitThread(raw: string): { messages: ThreadMessage[]; order: ThreadResult['order'] } {
  // A thread is longer than one request, so it gets its own cap rather than the single-request one.
  const text = raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .slice(0, THREAD_MAX)
  const lines = text.split('\n')
  const offsets: number[] = []
  let at = 0
  for (const line of lines) {
    offsets.push(at)
    at += line.length + 1
  }
  const starts: { line: number; kind: 'header' | 'quote-block' | 'chat' }[] = []
  for (let i = 0; i < lines.length; i++) {
    for (const s of STARTS) {
      if (s.re.test(lines[i])) {
        starts.push({ line: i, kind: s.kind })
        break
      }
    }
  }
  // A "From:" header block that is really the header of a single forwarded mail at the top of the paste
  // is still a boundary: the body after it is one message.
  const quoted = starts.some((s) => s.kind === 'header')
  if (starts.length === 0) {
    const body = text.trim()
    return {
      messages: body ? [{ n: 1, start: 0, end: text.length, header: '', body, who: null, when: firstDate(text.slice(0, 200)) }] : [],
      order: 'as-pasted',
    }
  }
  const out: ThreadMessage[] = []
  // Anything above the first boundary is a message too: a reply pasted newest-first starts with its own body.
  const blocks: { line: number; kind: 'header' | 'quote-block' | 'chat' }[] = starts[0].line > 0 ? [{ line: 0, kind: 'header' }, ...starts] : starts
  const isMeta = (l: string) => /^\s*(?:From|Sent|Date|To|Cc|Bcc|Subject):/i.test(l)
  const isBoundary = (l: string) => STARTS.some((s) => s.re.test(l))
  const stripChatPrefix = /^\s*\[?[\d\/.,:\s apm-]+\]?\s*[-–]?\s*[^:\n]{1,40}:\s*/i
  for (let k = 0; k < blocks.length; k++) {
    const from = blocks[k].line
    const to = k + 1 < blocks.length ? blocks[k + 1].line : lines.length
    const block = lines.slice(from, to)
    const head = block[0]
    const start = offsets[from]
    const end = to < lines.length ? offsets[to] - 1 : text.length
    // The message text can sit on the header line itself (a chat export) or under it (an email).
    let bodyLines = block.filter((l, i) => !isMeta(l) && !(i === 0 && blocks[k].kind !== 'chat' && (isBoundary(l) || isMeta(l))))
    if (blocks[k].kind === 'chat') bodyLines = [bodyLines[0]?.replace(stripChatPrefix, '') ?? '', ...bodyLines.slice(1)]
    const body = bodyLines.join('\n').replace(/^(?:>|>>)\s?/gm, '').trim()
    if (!body) continue
    out.push({
      n: out.length + 1,
      start,
      end,
      header: head.trim(),
      body,
      who: senderOf(head, blocks[k].kind),
      when: firstDate(head),
    })
  }
  // Gmail quotes the message it replies to underneath, so the newest message is the first block.
  const order: ThreadResult['order'] = quoted && out.length > 1 ? 'bottom-up' : 'as-pasted'
  const messages = order === 'bottom-up' ? [...out].reverse().map((m, i) => ({ ...m, n: i + 1 })) : out
  return { messages, order }
}

const VALUE_FIELDS = new Set<Field>(['timeline', 'budget'])

/** "8 pages" and "5 pages" are the same decision about the same thing, so a change of number is a change. */
function countUnit(quote: string): string | null {
  const m = /(\d[\d,]*)\s+(pages?|screens?|products?|items?|sections?|posts?|articles?|languages?|designs?|videos?)\b/i.exec(quote)
  return m ? m[2].toLowerCase().replace(/s$/, '') : null
}

function normValue(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** The part of a quote that carries the value: the date, the amount, or the count. */
function valueToken(field: Field, quote: string): string {
  if (field === 'timeline') {
    const m = DATE_ANY.exec(quote)
    if (m) return normValue(m[0])
    const rel = /\b(?:next|this|in)\s+\w+|\b\d+\s*(?:days?|weeks?|months?)\b/i.exec(quote)
    return rel ? normValue(rel[0]) : normValue(quote)
  }
  if (field === 'budget') {
    const m = /[\d][\d,.]*\s*(?:k|lakh|lac|cr|crore|m|mn|million)?/i.exec(quote)
    return m ? normValue(m[0]) : normValue(quote)
  }
  return normValue(quote)
}

const NEGATIVE = /\b(no longer|not needed|don'?t need|do not need|drop(?:ped)?|remove[d]?|skip|scrap|cancel(?:led)?|instead of)\b|\b(?:nahi chahiye|mat karo|hata do|zaroorat nahi|cancel kar do|ab nahi chahiye)\b/i

/** Words worth matching when one message drops something another one asked for. */
function keyNouns(quote: string): string[] {
  return normValue(quote)
    .split(' ')
    .filter((w) => w.length >= 4 && !['with', 'that', 'this', 'have', 'want', 'need', 'should', 'would', 'could', 'page', 'pages', 'will', 'from', 'they', 'their', 'some'].includes(w))
}

/**
 * Reads the thread. Each message is analysed by the same engine as a single request, then the points are
 * matched across messages: a value that changed (a date, an amount, a count) becomes a change on the
 * earlier point, and a later message that says something is no longer needed marks it dropped.
 */
export function analyseThread(raw: string): ThreadResult {
  const { messages, order } = splitThread(raw)
  const points: ThreadPoint[] = []
  const byKey = new Map<string, ThreadPoint>()
  const byField = new Map<string, ThreadPoint>()
  if (messages.length === 0) {
    return { messages, points, drift: [], note: 'Nothing to read yet. Paste the thread first.', order }
  }
  for (const msg of messages) {
    if (!msg.body.trim()) continue
    const a = analyse(msg.body)
    for (const item of a.items) {
      if (item.label === 'missing' || !item.quote) continue
      const value = normValue(item.quote)
      if (!value) continue
      const unit = item.category === 'Deliverable' && item.field === 'scope' ? countUnit(item.quote) : null
      const key = unit
        ? `scope|Deliverable|count:${unit}`
        : VALUE_FIELDS.has(item.field)
          ? `${item.field}|${item.category}`
          : `${item.field}|${item.category}|${value}`
      const isValue = VALUE_FIELDS.has(item.field) || unit !== null
      const existing = byKey.get(key)
      if (!existing) {
        const point: ThreadPoint = {
          key,
          field: item.field,
          category: item.category,
          title: item.title,
          quote: item.quote.trim(),
          first: msg.n,
          firstWhen: msg.when,
          changes: [],
        }
        points.push(point)
        byKey.set(key, point)
        if (VALUE_FIELDS.has(item.field) && !byField.has(key)) byField.set(key, point)
        continue
      }
      if (isValue) {
        const before = valueToken(item.field, existing.quote)
        const now = valueToken(item.field, item.quote)
        if (now && before && now !== before) {
          existing.changes.push({ n: msg.n, quote: item.quote.trim(), when: msg.when, kind: 'changed' })
        }
      }
    }
    // a message that drops something an earlier message asked for
    if (NEGATIVE.test(msg.body)) {
      const sentences = msg.body.split(/(?<=[.!?\n])/)
      for (const s of sentences) {
        if (!NEGATIVE.test(s) || !s.trim()) continue
        const nouns = new Set(keyNouns(s))
        if (nouns.size === 0) continue
        for (const p of points) {
          if (p.first >= msg.n) continue
          if (p.changes.some((c) => c.n === msg.n && c.kind === 'dropped')) continue
          const shared = keyNouns(p.quote).filter((w) => nouns.has(w))
          if (shared.length === 0) continue
          p.changes.push({ n: msg.n, quote: s.trim(), when: msg.when, kind: 'dropped' })
          break
        }
      }
    }
  }
  const drift = points.filter((p) => p.changes.length > 0)
  let note: string
  if (messages.length === 1) {
    note = 'This reads as one message, so there is nothing to trace between messages. Paste the whole thread, with its "From:" headers or its chat lines, to see which message changed what.'
  } else if (order === 'bottom-up') {
    note = `Read bottom-up: ${messages.length} messages, oldest first, because a reply quotes the message under it. Dates are shown as written in the thread.`
  } else {
    note = `Read in the order pasted: ${messages.length} messages. Dates are shown as written in the thread.`
  }
  return { messages, points, drift, note, order }
}

/** One plain-text summary of the drift, for the export and for the PDF. */
export function threadSummary(res: ThreadResult): string {
  if (!res.drift.length) return 'No point changed after it was first stated.\n'
  const L: string[] = []
  for (const p of res.drift) {
    L.push(`${p.title}`)
    L.push(`  First stated: message ${p.first}${p.firstWhen ? ` (${p.firstWhen})` : ''} - "${p.quote}"`)
    for (const c of p.changes) {
      L.push(`  ${c.kind === 'dropped' ? 'Dropped' : 'Changed'} in message ${c.n}${c.when ? ` (${c.when})` : ''} - "${c.quote}"`)
    }
    L.push('')
  }
  return L.join('\n')
}
