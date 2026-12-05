import { describe, expect, it } from 'vitest'
import { analyse } from './engine'

const has = (t: string, label: string, title: RegExp) => analyse(t).items.some((i) => i.label === label && title.test(i.title))
const lacks = (t: string, title: RegExp) => !analyse(t).items.some((i) => i.label !== 'missing' && title.test(i.title))

describe('regressions found in manual review', () => {
  it('does not treat "like Stripe" as a payment tool', () => {
    const t = 'Redesign our logo, something like Stripe but more fun.'
    expect(has(t, 'unclear', /Reference: Stripe/)).toBe(true)
    expect(lacks(t, /Tool or platform|Payment provider/)).toBe(true)
  })
  it('does not treat a supplied logo as a deliverable', () => {
    const t = 'I need a website. Logo is done. We already have a logo.'
    expect(lacks(t, /Deliverable: Logo/)).toBe(true)
    expect(has(t, 'confirmed', /Who does what: Logo is done/)).toBe(true)
  })
  it('reads a "for our SaaS" phrase as context, and blog posts as a document', () => {
    const a = analyse('Write 10 blog posts for our SaaS, 1000 words each.')
    expect(a.type).toBe('document')
    expect(a.items.some((i) => i.title === 'Quantity: 10 posts')).toBe(true)
    expect(a.items.some((i) => i.title === 'Length: 1000 words')).toBe(true)
  })
  it('reads "Timeline: 3 months" and "Deadline: 20 Dec"', () => {
    expect(has('Timeline: 3 months.', 'confirmed', /Date/)).toBe(true)
    expect(has('Deadline: 20 Dec', 'confirmed', /Date/)).toBe(true)
  })
  it('catches sign-off and supplied-API responsibilities', () => {
    const t = 'Our CTO will sign off. Backend APIs are provided by us.'
    expect(analyse(t).items.filter((i) => i.field === 'approver' && i.label === 'confirmed')).toHaveLength(1)
    expect(has(t, 'confirmed', /Backend APIs are provided/)).toBe(true)
  })
  it('keeps acronyms in capitals', () => {
    const titles = analyse('Needs SEO, UPI payments and KYC. RBI compliant.').items.map((i) => i.title).join('|')
    for (const w of ['SEO', 'UPI', 'KYC', 'RBI']) expect(titles).toContain(w)
  })
  it('stops the audience span at filler words', () => {
    const q = analyse('website for my bakery asap pls make it nice').items.find((i) => i.field === 'audience')
    expect(q?.quote).toBe('for my bakery')
  })
  it('flags "or maybe" budgets as unclear', () => {
    const a = analyse('Budget Rs 20,000 or maybe Rs 30,000.')
    expect(a.items.filter((i) => i.field === 'budget' && i.label === 'unclear').length).toBeGreaterThan(0)
  })
})
