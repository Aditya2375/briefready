import { FIELD_LABEL, questionList } from './engine'
import type { CheckLine, QuestionLine } from './engine'
import type { Item, ProjectType } from './types'

const TYPE_NAME: Record<ProjectType, string> = {
  website: 'Website', store: 'Online store', app: 'App or software', design: 'Design work', video: 'Video', document: 'Document or copy', other: 'Project',
}

export function fileSafe(name: string): string {
  const s = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return s || 'brief'
}

/* ---------- markdown ---------- */

export interface ExportInput {
  name: string
  type: ProjectType
  request: string
  items: Item[]
  brief: string
  checklist: CheckLine[]
  ticked: Set<string>
  questions: string
}

const fence = (s: string) => (s.includes('```') ? '~~~~' : '```')

export function buildMarkdown(x: ExportInput): string {
  const L: string[] = []
  const counts = { confirmed: 0, unclear: 0, missing: 0 }
  for (const i of x.items) counts[i.label]++
  L.push(`# ${x.name}`)
  L.push('')
  L.push(`Reviewed as: ${TYPE_NAME[x.type]}. ${counts.confirmed} confirmed, ${counts.unclear} unclear, ${counts.missing} missing.`)
  L.push('')
  L.push('## Draft brief')
  L.push('')
  const f = fence(x.brief)
  L.push(f, x.brief.trimEnd(), f, '')
  L.push('## Deliverables checklist', '')
  for (const c of x.checklist) L.push(`- [${x.ticked.has(c.id) ? 'x' : ' '}] ${c.text}${c.state === 'tbc' ? ' (to be confirmed)' : ''}`)
  if (!x.checklist.length) L.push('- Nothing is confirmed yet.')
  L.push('', '## Questions for the client', '')
  const q = fence(x.questions)
  L.push(q, x.questions.trimEnd(), q, '')
  L.push('## Every point, with the client\'s words', '')
  for (const label of ['confirmed', 'unclear', 'missing'] as const) {
    const list = x.items.filter((i) => i.label === label)
    if (!list.length) continue
    L.push(`### ${label[0].toUpperCase()}${label.slice(1)}`, '')
    for (const i of list) {
      const quote = i.quote ? ` Client wrote: "${i.quote.trim().replace(/\s+/g, ' ')}".` : ''
      const ans = i.answer ? ` Client answer: ${i.answer}.` : ''
      L.push(`- **${i.title}** (${FIELD_LABEL[i.field]}).${quote}${ans}`)
    }
    L.push('')
  }
  L.push('## Original request', '')
  for (const line of x.request.trim().split('\n')) L.push(`> ${line}`)
  L.push('', '---', 'Made with BriefReady. Every confirmed point above quotes the client\'s own words.', '')
  return L.join('\n')
}

/* ---------- client questionnaire (a single file the client opens, no server) ---------- */

export const REPLY_HEADER = 'BRIEFREADY REPLY v1'
export const REPLY_MAX = 400

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/**
 * A short fingerprint of the request and the point ids and positions. A reply carries it, so answers written
 * for one analysis can never be applied to a different one where "p3" means something else. Labels and answers
 * are left out on purpose, so answering points does not change it.
 */
export function signature(request: string, items: Item[]): string {
  let h = 0x811c9dc5
  const feed = (str: string) => {
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i)
      h = Math.imul(h, 0x01000193) >>> 0
    }
  }
  feed(request)
  for (const i of items) feed(`|${i.id}:${i.start}:${i.end}`)
  return h.toString(16).padStart(8, '0')
}

export function questionnaireLines(items: Item[]): QuestionLine[] {
  return questionList(items)
}

/**
 * A self-contained page. The client types answers and copies one block of text back to you.
 * It has no network access of its own: strict CSP, no forms posted anywhere, no external files.
 * Every string from the request is escaped before it is placed in the page.
 */
export function buildQuestionnaireHtml(name: string, lines: QuestionLine[], sig: string): string {
  const rows = lines
    .map(
      (l, n) => `<li class="q"><label for="a${n}"><span class="n">${n + 1}</span>${esc(l.q)}</label>
<textarea id="a${n}" data-ids="${esc(l.ids.join(' '))}" maxlength="${REPLY_MAX}" rows="2" placeholder="Your answer"></textarea></li>`,
    )
    .join('\n')
  const css = `*{box-sizing:border-box}body{margin:0;background:#f4f1ea;color:#1c1b19;font:17px/1.55 Georgia,'Times New Roman',serif}main{max-width:680px;margin:0 auto;padding:32px 20px 80px}h1{font-size:28px;line-height:1.2;margin:0 0 8px}p.lede{margin:0 0 24px;color:#4a4740}ol{list-style:none;margin:0;padding:0;display:grid;gap:20px}label{display:block;font-weight:700;margin-bottom:8px}.n{display:inline-block;min-width:1.6em;color:#8a3b12;font-family:ui-monospace,Menlo,monospace}textarea{width:100%;font:inherit;padding:10px 12px;border:1px solid #1c1b19;background:#fffdf8;border-radius:2px}textarea:focus{outline:3px solid #8a3b12;outline-offset:1px}button{font:inherit;font-weight:700;padding:12px 20px;margin-top:24px;border:2px solid #1c1b19;background:#1c1b19;color:#f4f1ea;cursor:pointer}button:focus{outline:3px solid #8a3b12;outline-offset:2px}#out{margin-top:20px;display:none}#out textarea{font-family:ui-monospace,Menlo,monospace;font-size:14px}#msg{margin:8px 0 0;color:#4a4740}`
  const js = `(function(){var H=${JSON.stringify(`${REPLY_HEADER} ${sig}`)},M=${REPLY_MAX};var qs=[].slice.call(document.querySelectorAll('textarea[data-ids]'));var out=document.getElementById('out'),box=document.getElementById('block'),msg=document.getElementById('msg');function build(){var lines=[H];qs.forEach(function(t){var a=t.value.replace(/\\s+/g,' ').trim().slice(0,M);if(!a)return;t.getAttribute('data-ids').split(' ').forEach(function(id){lines.push('#'+id+': '+a)})});return lines.length>1?lines.join('\\n'):''}document.getElementById('go').addEventListener('click',function(){var b=build();out.style.display='block';if(!b){box.value='';msg.textContent='Answer at least one question first.';return}box.value=b;box.focus();box.select();var done=function(){msg.textContent='Copied. Paste it into a message back to me.'};if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(b).then(done,function(){msg.textContent='Select the text above and copy it, then send it to me.'})}else{msg.textContent='Select the text above and copy it, then send it to me.'}})})();`
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><title>${esc(name)}: a few questions</title><style>${css}</style></head>
<body><main><h1>A few questions before we start</h1>
<p class="lede">About: ${esc(name)}. Answer what you can, skip what you cannot. Nothing is sent from this page. When you are done, press the button and send me the text it gives you.</p>
<ol>
${rows}
</ol>
<button id="go" type="button">Make my reply</button>
<div id="out"><label for="block">Copy this and send it to me</label><textarea id="block" rows="8" readonly></textarea><p id="msg" role="status"></p></div>
</main><script>${js}</script></body></html>
`
}

/* ---------- reading the client's reply back in ---------- */

export interface ReplyAnswer {
  id: string
  answer: string
}

/** Reads the block the questionnaire produces. Unknown ids are ignored by the caller; text is never treated as markup. */
export function parseReply(text: string): { sig: string; answers: ReplyAnswer[] } | null {
  const head = new RegExp(`${REPLY_HEADER} ([0-9a-f]{8})\\b`).exec(text)
  if (!head) return null
  const out = new Map<string, string>()
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*#(p\d{1,4}):\s*(.+?)\s*$/.exec(raw)
    if (!m) continue
    const answer = m[2].replace(/\s+/g, ' ').slice(0, REPLY_MAX)
    if (answer) out.set(m[1], answer)
  }
  return { sig: head[1], answers: [...out].map(([id, answer]) => ({ id, answer })) }
}

/** Applies parsed answers to open points only. Returns the new list and how many points changed. */
export function applyReply(items: Item[], answers: ReplyAnswer[]): { items: Item[]; applied: number } {
  const by = new Map(answers.map((a) => [a.id, a.answer]))
  let applied = 0
  const next = items.map((i) => {
    const a = by.get(i.id)
    if (a === undefined || i.label === 'confirmed') return i
    applied++
    return { ...i, answer: a, label: 'confirmed' as const }
  })
  return { items: next, applied }
}
