import { describe, expect, it } from 'vitest'
import { analyse, buildBrief, buildChecklist, buildQuestions, buildSegments, sanitize, verifyItems, SAMPLES, MAX_CHARS } from './engine'

const titles = (t: string) => analyse(t).items.map((i) => `${i.label}:${i.title}`)

describe('the example from the brief', () => {
  const text = 'Build a modern website quickly'
  const a = analyse(text)
  it('confirms only that a website is wanted', () => {
    const confirmed = a.items.filter((i) => i.label === 'confirmed')
    expect(confirmed).toHaveLength(1)
    expect(confirmed[0].quote).toBe('website')
  })
  it('flags "modern" and "quickly" as unclear, with quotes', () => {
    const unclear = a.items.filter((i) => i.label === 'unclear')
    expect(unclear.map((i) => i.quote)).toEqual(['modern website', 'quickly'])
  })
  it('marks pages, budget, content, hosting and sign-off as missing', () => {
    const missing = a.items.filter((i) => i.label === 'missing').map((i) => i.field)
    for (const f of ['scope', 'budget', 'content', 'hosting', 'approver']) expect(missing).toContain(f)
  })
  it('never fills unresolved fields in the brief', () => {
    const brief = buildBrief(a.items, a.type, text)
    expect(brief).toContain('BUDGET\n- To be confirmed')
    expect(brief).toContain('SIZE OF THE WORK\n- To be confirmed')
    expect(brief).toContain('> Build a modern website quickly')
  })
  it('asks the deadline and budget questions first', () => {
    const q = buildQuestions(a.items)
    expect(q.indexOf('"quickly"')).toBeLessThan(q.indexOf('rounds of changes'))
    expect(q).toMatch(/Needed first:/)
  })
})

describe('quote integrity', () => {
  for (const s of SAMPLES) {
    it(`every quote in "${s.name}" is verbatim at its offsets`, () => {
      const a = analyse(s.text)
      for (const i of a.items) {
        if (i.quote !== null) expect(sanitize(s.text).slice(i.start, i.end)).toBe(i.quote)
      }
    })
  }
  it('downgrades a confirmed item whose quote is not in the text', () => {
    const a = analyse('I need a website')
    const bad = a.items.map((i) => (i.quote ? { ...i, quote: 'a made up phrase' } : i))
    const fixed = verifyItems(bad, 'I need a website')
    expect(fixed.filter((i) => i.label === 'confirmed' && i.source === 'request')).toHaveLength(0)
  })
})

describe('extraction', () => {
  it('confirms a clear request and finds few missing items', () => {
    const t = SAMPLES[2].text
    const a = analyse(t)
    const l = a.items.map((i) => `${i.label}:${i.field}`)
    expect(l).toContain('confirmed:budget')
    expect(l).toContain('confirmed:revisions')
    expect(l).toContain('confirmed:hosting')
    expect(a.items.filter((i) => i.label === 'unclear')).toHaveLength(0)
    expect(a.items.some((i) => i.label === 'missing' && i.field === 'budget')).toBe(false)
  })
  it('treats "around Rs 80,000" as approximate', () => {
    expect(titles('Need an app. Budget is around Rs 80,000.').join('|')).toMatch(/unclear:Budget \(approximate\)/)
  })
  it('catches conflicting numbers', () => {
    const a = analyse('We need 5 pages. Actually make it 8 pages.')
    expect(a.items.filter((i) => i.label === 'unclear' && /Size/.test(i.title))).toHaveLength(2)
  })
  it('flags a named product as a reference, not a requirement', () => {
    const a = analyse('Make a site like Airbnb.')
    expect(a.items.some((i) => i.label === 'unclear' && i.title === 'Reference: Airbnb')).toBe(true)
  })
  it('does not treat the verb "may" as a month', () => {
    expect(titles('You may send the files.').some((t) => t.includes('Date'))).toBe(false)
    expect(titles('Launch in May.').some((t) => t.startsWith('confirmed:Date'))).toBe(true)
  })
  it('treats relative dates as unclear', () => {
    expect(titles('I need a logo by next week.').some((t) => t.startsWith('unclear:Date'))).toBe(true)
  })
  it('does not call something the client will supply a deliverable', () => {
    const a = analyse('Build a website. I will provide the logo.')
    expect(a.items.some((i) => i.title === 'Deliverable: Logo')).toBe(false)
    expect(a.items.some((i) => i.category === 'Responsibility')).toBe(true)
  })
  it('applies store-only rules to stores', () => {
    const a = analyse('I need an online store for shoes.')
    expect(a.type).toBe('store')
    expect(a.items.some((i) => i.field === 'payments' && i.label === 'missing')).toBe(true)
    const w = analyse('I need a logo for my cafe.')
    expect(w.items.some((i) => i.field === 'payments')).toBe(false)
    expect(w.items.some((i) => i.field === 'formats' && i.label === 'missing')).toBe(true)
  })
})

describe('robustness', () => {
  it('handles empty and whitespace input', () => {
    expect(analyse('').items.every((i) => i.label === 'missing')).toBe(true)
    expect(() => analyse('   \n\n  ')).not.toThrow()
  })
  it('caps very long input', () => {
    const a = analyse('website '.repeat(10000))
    expect(sanitize('x'.repeat(MAX_CHARS * 2)).length).toBe(MAX_CHARS)
    expect(a.items.length).toBeGreaterThan(0)
  })
  it('keeps markup as plain text and does not throw', () => {
    const t = '<script>alert(1)</script> Build a website with <img src=x onerror=alert(1)>'
    const a = analyse(t)
    const segs = buildSegments(sanitize(t), a.items)
    expect(segs.map((s) => s.text).join('')).toBe(sanitize(t))
  })
  it('handles pathological repetition quickly', () => {
    const t0 = Date.now()
    analyse('a, '.repeat(3000) + 'or maybe ' + 'quick '.repeat(500))
    expect(Date.now() - t0).toBeLessThan(2000)
  })
  it('segments always rebuild the original text', () => {
    for (const s of SAMPLES) {
      const a = analyse(s.text)
      expect(buildSegments(s.text, a.items).map((x) => x.text).join('')).toBe(s.text)
    }
  })
})

describe('resolve loop', () => {
  it('moves an answered item into the brief', () => {
    const text = 'Build a modern website quickly'
    const a = analyse(text)
    const items = a.items.map((i) => (i.field === 'timeline' ? { ...i, label: 'confirmed' as const, answer: '20 December, fixed' } : i))
    const brief = buildBrief(items, a.type, text)
    expect(brief).toContain('TIMELINE\n- 20 December, fixed (client answer)')
    expect(buildQuestions(items)).not.toContain('"quickly"')
  })
  it('builds a checklist from confirmed items only', () => {
    const a = analyse('Build a website for my gym with a contact form.')
    const c = buildChecklist(a.items, a.type)
    expect(c.some((x) => x.state === 'confirmed' && /Website/.test(x.text))).toBe(true)
    expect(c.some((x) => x.state === 'tbc')).toBe(true)
  })
})
