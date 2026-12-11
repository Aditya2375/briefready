import type { CheckLine } from './engine'

/**
 * Estimate breakdown.
 *
 * The freelancer types an hourly rate and the hours they expect per confirmed item. BriefReady adds
 * them up and shows a range around that total using a band the freelancer sets. No figure is invented:
 * an empty rate or empty hours shows no money at all, and every number carries the label "estimate to
 * confirm", never "confirmed". Anything still to be confirmed is listed as excluded from the total.
 */

export type Currency = 'INR' | 'USD' | 'EUR' | 'GBP'

export const CURRENCIES: Currency[] = ['INR', 'USD', 'EUR', 'GBP']

export interface EstSettings {
  /** Typed, not defaulted: an empty rate shows no money. */
  rate: string
  /** Planning band in percent, set by the freelancer. Not a guess about their work. */
  band: string
  currency: Currency
}

export const DEFAULT_SETTINGS: EstSettings = { rate: '', band: '20', currency: 'INR' }

export const MAX_HOURS = 10000
export const MAX_RATE = 10_000_000
export const MAX_BAND = 100

export interface EstRow {
  id: string
  text: string
  /** Exactly what was typed, so the field never fights the typist. */
  hours: string
  hoursValue: number | null
  low: number | null
  high: number | null
  /** Set when the typed value cannot be used. The row is then left out of the total. */
  problem: string | null
}

export interface EstResult {
  rows: EstRow[]
  hoursTotal: number
  low: number
  high: number
  priced: boolean
  pricedRows: number
  rateProblem: string | null
  bandValue: number
  bandProblem: string | null
  /** Everything still to be confirmed: not in the total. */
  excluded: string[]
}

export interface NumParse {
  ok: boolean
  empty: boolean
  value: number | null
}

/** Reads a typed number. Empty is not an error, and neither is a stray space or a thousands separator. */
export function parseNumber(raw: string): NumParse {
  const s = String(raw ?? '').trim()
  if (s === '') return { ok: false, empty: true, value: null }
  const cleaned = s.replace(/[₹$€£]/g, '').replace(/[\s,_]/g, '')
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return { ok: false, empty: false, value: null }
  const v = Number(cleaned)
  if (!Number.isFinite(v)) return { ok: false, empty: false, value: null }
  return { ok: true, empty: false, value: v }
}

export function formatMoney(n: number, currency: Currency): string {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US'
  return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(Math.round(n))
}

export function formatHours(n: number): string {
  return `${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(n)} h`
}

/**
 * One row per confirmed checklist line. A row with no hours typed is left out of the total rather than
 * filled in with an average: the tool does not know this freelancer's speed.
 */
export function computeEstimate(lines: CheckLine[], settings: EstSettings, hours: Record<string, string>): EstResult {
  const rate = parseNumber(settings.rate)
  let rateProblem: string | null = null
  if (!rate.empty && !rate.ok) rateProblem = 'The hourly rate is not a number.'
  else if (rate.ok && rate.value !== null && rate.value <= 0) rateProblem = 'Enter a rate above zero.'
  else if (rate.ok && rate.value !== null && rate.value > MAX_RATE) rateProblem = 'That rate is too large to be a per-hour figure.'
  const rateValue = rateProblem === null && rate.ok ? rate.value : null

  const bandParse = parseNumber(settings.band)
  let bandValue = 20
  let bandProblem: string | null = null
  if (bandParse.ok && bandParse.value !== null) {
    if (bandParse.value > MAX_BAND) {
      bandProblem = 'The band is a percentage, so it cannot be over 100.'
      bandValue = MAX_BAND
    } else bandValue = bandParse.value
  } else if (!bandParse.empty) {
    bandProblem = 'The band was not a number, so 20% is used.'
  }

  const rows: EstRow[] = []
  const excluded: string[] = []
  for (const line of lines) {
    if (line.state === 'tbc') {
      excluded.push(line.text)
      continue
    }
    const typed = hours[line.id] ?? ''
    const p = parseNumber(typed)
    let problem: string | null = null
    let hoursValue: number | null = null
    if (p.ok && p.value !== null) {
      if (p.value > MAX_HOURS) problem = 'That many hours is not usable for one line.'
      else hoursValue = p.value
    } else if (!p.empty) {
      problem = 'Not a number of hours.'
    }
    const low = hoursValue !== null && rateValue !== null ? hoursValue * rateValue * (1 - bandValue / 100) : null
    const high = hoursValue !== null && rateValue !== null ? hoursValue * rateValue * (1 + bandValue / 100) : null
    rows.push({ id: line.id, text: line.text, hours: typed, hoursValue, low, high, problem })
  }

  let hoursTotal = 0
  let pricedRows = 0
  for (const r of rows) {
    if (r.hoursValue === null) continue
    hoursTotal += r.hoursValue
    if (r.low !== null) pricedRows++
  }
  const priced = rateValue !== null && pricedRows > 0
  const low = priced ? hoursTotal * rateValue! * (1 - bandValue / 100) : 0
  const high = priced ? hoursTotal * rateValue! * (1 + bandValue / 100) : 0
  return { rows, hoursTotal, low, high, priced, pricedRows, rateProblem, bandValue, bandProblem, excluded }
}

/** The estimate as a section of the Markdown export. Says plainly which rows are priced and which are not. */
export function estimateMarkdown(res: EstResult, settings: EstSettings): string {
  const L: string[] = []
  L.push('## Estimate to confirm', '')
  if (!res.priced) {
    L.push('No price yet. The hourly rate and the hours per item are typed in by the freelancer, and nothing is filled in for them.')
    if (res.excluded.length) {
      L.push('', 'Excluded from any total because they are still to be confirmed:')
      for (const e of res.excluded) L.push(`- ${e}`)
    }
    return L.join('\n') + '\n'
  }
  L.push(`Rate: ${formatMoney(Number(settings.rate.replace(/[₹$€£,\s]/g, '')), settings.currency)} per hour. Planning band: ${res.bandValue}% either side, set by the freelancer.`)
  L.push('')
  L.push('| Item | Hours | Low | High |')
  L.push('| --- | --- | --- | --- |')
  for (const r of res.rows) {
    if (r.hoursValue === null) continue
    L.push(`| ${r.text} | ${r.hoursValue} | ${r.low === null ? '-' : formatMoney(r.low, settings.currency)} | ${r.high === null ? '-' : formatMoney(r.high, settings.currency)} |`)
  }
  L.push('')
  L.push(`Total: ${formatHours(res.hoursTotal)}, ${formatMoney(res.low, settings.currency)} to ${formatMoney(res.high, settings.currency)}.`)
  const unpriced = res.rows.filter((r) => r.hoursValue === null)
  if (unpriced.length) {
    L.push('', 'Left out of the total, because no hours were entered:')
    for (const r of unpriced) L.push(`- ${r.text}`)
  }
  if (res.excluded.length) {
    L.push('', 'Excluded because they are still to be confirmed:')
    for (const e of res.excluded) L.push(`- ${e}`)
  }
  L.push('', 'Every figure above is an estimate to confirm, not a quote and not a confirmed fact.')
  return L.join('\n') + '\n'
}
