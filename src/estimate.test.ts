import { describe, expect, it } from 'vitest'
import type { CheckLine } from './engine'
import { DEFAULT_SETTINGS, computeEstimate, estimateMarkdown, formatMoney, parseNumber } from './estimate'

const lines: CheckLine[] = [
  { id: 'p1', text: 'Website for a bakery', state: 'confirmed' },
  { id: 'p2', text: '5 pages', state: 'confirmed' },
  { id: 'tbc-content', text: 'Content: to be confirmed', state: 'tbc' },
]

describe('reading typed numbers', () => {
  it('accepts plain numbers, decimals and thousands separators', () => {
    expect(parseNumber('3')).toEqual({ ok: true, empty: false, value: 3 })
    expect(parseNumber('3.5')).toEqual({ ok: true, empty: false, value: 3.5 })
    expect(parseNumber('1,000')).toEqual({ ok: true, empty: false, value: 1000 })
    expect(parseNumber(' ₹ 2 500 ')).toEqual({ ok: true, empty: false, value: 2500 })
  })

  it('separates "nothing typed yet" from "not a number"', () => {
    expect(parseNumber('').empty).toBe(true)
    expect(parseNumber('   ').empty).toBe(true)
    expect(parseNumber('ten').ok).toBe(false)
    expect(parseNumber('ten').empty).toBe(false)
    expect(parseNumber('-5').ok).toBe(false)
    expect(parseNumber('3.5.2').ok).toBe(false)
  })
})

describe('estimate breakdown', () => {
  it('adds up the hours that were typed and shows the band around them', () => {
    const r = computeEstimate(lines, { ...DEFAULT_SETTINGS, rate: '500', band: '20' }, { p1: '10', p2: '5' })
    expect(r.hoursTotal).toBe(15)
    expect(r.priced).toBe(true)
    expect(r.low).toBe(15 * 500 * 0.8)
    expect(r.high).toBe(15 * 500 * 1.2)
    expect(r.excluded).toEqual(['Content: to be confirmed'])
  })

  it('shows no money at all until a rate is typed', () => {
    const r = computeEstimate(lines, { ...DEFAULT_SETTINGS, rate: '' }, { p1: '10' })
    expect(r.priced).toBe(false)
    expect(r.rateProblem).toBeNull()
    expect(r.low).toBe(0)
    expect(r.high).toBe(0)
    expect(estimateMarkdown(r, DEFAULT_SETTINGS)).toMatch(/No price yet/)
  })

  it('leaves a row out of the total when its hours are not a number, and says why', () => {
    const r = computeEstimate(lines, { ...DEFAULT_SETTINGS, rate: '500' }, { p1: 'ten', p2: '5' })
    expect(r.hoursTotal).toBe(5)
    expect(r.rows.find((x) => x.id === 'p1')?.problem).toBe('Not a number of hours.')
    expect(r.priced).toBe(true)
  })

  it('reports a bad rate instead of pricing on it', () => {
    const r = computeEstimate(lines, { ...DEFAULT_SETTINGS, rate: 'abc' }, { p1: '10' })
    expect(r.rateProblem).toBe('The hourly rate is not a number.')
    expect(r.priced).toBe(false)
  })

  it('refuses an impossible band and falls back to 20%', () => {
    const r = computeEstimate(lines, { ...DEFAULT_SETTINGS, rate: '500', band: '250' }, { p1: '10' })
    expect(r.bandValue).toBe(100)
    expect(r.bandProblem).toBeTruthy()
    const r2 = computeEstimate(lines, { ...DEFAULT_SETTINGS, rate: '500', band: 'lots' }, { p1: '10' })
    expect(r2.bandValue).toBe(20)
    expect(r2.bandProblem).toBeTruthy()
  })

  it('prices nothing when every row is empty, and does not invent hours', () => {
    const r = computeEstimate(lines, { ...DEFAULT_SETTINGS, rate: '500' }, {})
    expect(r.hoursTotal).toBe(0)
    expect(r.priced).toBe(false)
    expect(r.rows.filter((x) => x.hoursValue === null).length).toBe(2)
  })

  it('formats money in the chosen currency', () => {
    expect(formatMoney(4000, 'INR')).toMatch(/4,000/)
    expect(formatMoney(4000, 'USD')).toMatch(/4,000/)
  })

  it('labels every figure as an estimate to confirm in the export', () => {
    const r = computeEstimate(lines, { ...DEFAULT_SETTINGS, rate: '500' }, { p1: '10', p2: '5' })
    const md = estimateMarkdown(r, { ...DEFAULT_SETTINGS, rate: '500' })
    expect(md).toMatch(/estimate to confirm, not a quote/)
    expect(md).toMatch(/Content: to be confirmed/)
  })
})
