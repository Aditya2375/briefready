import { describe, expect, it } from 'vitest'
import { analyse, buildBrief, buildQuestions } from './engine'
import { explain } from './explain'
import { HI_SAMPLES, detectLang, hiExplain, hiRaws } from './hindi'

const HINDI = HI_SAMPLES[0].text
const HINGLISH = HI_SAMPLES[1].text

describe('language detection', () => {
  it('reads an English request as English', () => {
    expect(detectLang('Please design a 5 page website for my dental clinic. Launch before 20 December, budget Rs 40,000.')).toBe('en')
  })

  it('reads a Devanagari request as Hindi', () => {
    expect(detectLang(HINDI)).toBe('hi')
  })

  it('reads a romanised Hindi request as Hinglish', () => {
    expect(detectLang(HINGLISH)).toBe('hinglish')
  })

  it('leaves English alone when one Hindi word appears', () => {
    expect(detectLang('The launch is soon and the budget is fixed. We have a plan and a date.')).toBe('en')
  })

  it('treats an empty string as English rather than crashing', () => {
    expect(detectLang('')).toBe('en')
    expect(analyse('').items.every((i) => i.label === 'missing')).toBe(true)
  })
})

describe('Hindi and Hinglish detection', () => {
  it('finds the deadline word in a Devanagari request and quotes it exactly', () => {
    const a = analyse(HINDI)
    expect(a.lang).toBe('hi')
    const timeline = a.items.filter((i) => i.field === 'timeline' && i.quote)
    expect(timeline.length).toBeGreaterThan(0)
    for (const i of timeline) expect(HINDI.includes(i.quote!)).toBe(true)
  })

  it('flags money mentioned without a figure, and not when a figure is there', () => {
    const withoutFigure = analyse(HINDI).items.filter((i) => i.field === 'budget' && i.quote)
    expect(withoutFigure.length).toBeGreaterThan(0)
    const withFigure = analyse('मुझे वेबसाइट चाहिए, बजट ₹40,000 है, जल्दी बन जाए।').items.filter((i) => i.field === 'budget' && i.quote)
    expect(withFigure.some((i) => i.quote!.includes('पैसे'))).toBe(false)
  })

  it('marks a Hinglish request and keeps every quote inside the text', () => {
    const a = analyse(HINGLISH)
    expect(a.lang).toBe('hinglish')
    const quoted = a.items.filter((i) => i.quote !== null)
    expect(quoted.length).toBeGreaterThan(3)
    for (const i of quoted) {
      expect(i.start).toBeGreaterThanOrEqual(0)
      expect(HINGLISH.slice(i.start, i.end)).toBe(i.quote)
    }
  })

  it('turns "jaldi" into a deadline question and "kuch" into a count question', () => {
    const items = analyse(HINGLISH).items
    const jaldi = items.find((i) => i.quote && /jaldi/i.test(i.quote))
    expect(jaldi?.field).toBe('timeline')
    expect(jaldi?.priority).toBe(1)
    const kuch = items.find((i) => i.quote && /^kuch$/i.test(i.quote.trim()))
    expect(kuch?.field).toBe('scope')
  })

  it('keeps the brief in English while the explanation is in the client\'s language', () => {
    const a = analyse(HINDI)
    const brief = buildBrief(a.items, a.type, HINDI)
    const hindi = a.items.find((i) => i.quote && /जल्दी/.test(i.quote))
    expect(hindi).toBeTruthy()
    // titles and field labels are English, so the brief reads in English
    expect(hindi!.title).toMatch(/^Vague: /)
    // the only Devanagari left in the brief is the client's own words, kept as evidence
    const withoutQuotes = brief.replace(/"[^"]*"/g, '').replace(/^>.*$/gm, '')
    expect(withoutQuotes).not.toMatch(/[\u0900-\u097F]/)
    expect(brief).toMatch(/WHAT IS BEING MADE|TIMELINE|BUDGET/)
    // the thing being asked for is recognised, so the brief is not all "to be confirmed"
    expect(a.items.some((i) => i.label === 'confirmed' && i.category === 'Deliverable')).toBe(true)
    const ex = explain(hindi!)
    expect(ex).toBeTruthy()
    expect(ex!.rewrites.length).toBe(3)
    // the explanation is written in the language the client used
    expect(ex!.why).toMatch(/[\u0900-\u097F]|date|matlab/i)
  })

  it('asks its questions in Hinglish so they can be sent straight back to the client', () => {
    const qs = buildQuestions(analyse(HINGLISH).items)
    expect(qs).toMatch(/kis tareekh|kitna|bata dijiye/i)
  })

  it('never produces a Hindi rule for plain English text', () => {
    expect(hiRaws('Please design a 5 page website for my clinic by 20 December.')).toEqual([])
  })

  it('explains a Hinglish hedge in Hinglish', () => {
    const ex = hiExplain('shayad blog bhi chahiye')
    expect(ex).toBeTruthy()
    expect(ex!.why).toMatch(/shayad/i)
  })
})
