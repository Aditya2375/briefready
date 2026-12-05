import { describe, expect, it } from 'vitest'
import { analyse } from './engine'
import { changeNote, scopeGuard } from './scope'

const first = analyse('Build a website with 5 pages, a blog and a contact form. Budget is 50,000 rupees. Deadline 20 December. For my bakery.')

describe('scope guard', () => {
  it('flags new work, a changed size, a changed budget and a changed date', () => {
    const f = scopeGuard(first.items, 'Also add an online shop with payments, make it 8 pages, budget now 80,000 rupees, and finish by 5 January.')
    const text = f.map((x) => `${x.kind}:${x.now.quote}`).join(' | ')
    expect(f.some((x) => x.kind === 'new' && /shop/i.test(x.now.quote!))).toBe(true)
    expect(f.some((x) => x.kind === 'conflict' && x.now.quote === '8 pages' && x.agreed!.title.includes('5 pages'))).toBe(true)
    expect(f.some((x) => x.kind === 'conflict' && x.now.quote === '80,000 rupees')).toBe(true)
    expect(f.some((x) => x.kind === 'conflict' && /5 January/.test(x.now.quote!))).toBe(true)
    expect(text).not.toMatch(/contact form/)
  })
  it('stays quiet when the message repeats what was agreed', () => {
    expect(scopeGuard(first.items, 'Just confirming: the blog and the contact form, 5 pages.')).toEqual([])
  })
  it('treats a budget as new when none was agreed, and never flags vague words', () => {
    const a = analyse('I need a website')
    const f = scopeGuard(a.items, 'Budget is 20,000 rupees. Make it nice.')
    expect(f.map((x) => x.kind)).toEqual(['stated'])
  })
  it('uses the client answer for the agreed side of a conflict', () => {
    const items = first.items.map((i) => (i.field === 'budget' && i.label === 'confirmed' ? { ...i, answer: '40,000 rupees' } : i))
    const note = changeNote(scopeGuard(items, 'Budget is now 90,000 rupees.'))
    expect(note).toContain('Agreed: 40,000 rupees')
    expect(note).toContain('"90,000 rupees"')
  })
  it('does not call a newly stated budget or date new work, or offer a price change for it', () => {
    const a = analyse('I need a website')
    const note = changeNote(scopeGuard(a.items, 'Budget is 20,000 rupees, deadline 20 December.'))
    expect(note).toMatch(/not settled before/)
    expect(note).not.toMatch(/new, so they were not part/)
    expect(note).not.toMatch(/price and the date/)
  })
  it('writes a note that quotes the client and offers a price change, never a price', () => {
    const note = changeNote(scopeGuard(first.items, 'Also add an online shop with payments.'))
    expect(note).toMatch(/new, so they were not part of the agreed work/)
    expect(note).toMatch(/price and the date/)
    expect(note).not.toMatch(/₹|rupees\b.*\d/)
    expect(changeNote([])).toMatch(/nothing changes/)
  })
})

describe('never throws on odd input', () => {
  const odd = ['', '   ', '\n\n', '😀'.repeat(50), '<script>alert(1)</script>', 'a'.repeat(12000), '5 pages 5 pages 5 pages', '$$$ ### ((( [[[ ]]] ***', 'budget budget budget deadline deadline']
  it('scope guard, explanations and the questionnaire handle all of it', async () => {
    const { explain } = await import('./explain')
    const { buildQuestionnaireHtml, signature } = await import('./exporter')
    const { questionList } = await import('./engine')
    for (const t of odd) {
      const a = analyse(t)
      for (const i of a.items) explain(i)
      scopeGuard(first.items, t)
      scopeGuard(a.items, 'Also add a blog, 12 pages, budget 1 rupee.')
      const html = buildQuestionnaireHtml(t.slice(0, 40), questionList(a.items), signature(t, a.items))
      expect(html).not.toMatch(/<script>alert/)
    }
  })
})
