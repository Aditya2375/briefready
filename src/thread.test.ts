import { describe, expect, it } from 'vitest'
import { analyseThread, splitThread, threadSummary } from './thread'

const WHATSAPP = `12/5/26, 10:32 AM - Priya: We need a 5 page bakery website by 20 December. Budget is Rs 40,000. We also need a blog section.
12/5/26, 11:04 AM - Priya: Actually make that 8 pages.
13/5/26, 09:12 AM - Priya: We don't need the blog section any more. The deadline is now 5 January.`

const GMAIL = `Thanks, noted.

On Mon, 5 Dec 2026 at 10:32, Priya <priya@example.com> wrote:
> Budget is Rs 55,000.

On Fri, 2 Dec 2026 at 09:10, Priya <priya@example.com> wrote:
> We need a 5 page bakery website by 20 December. Budget is Rs 40,000.`

describe('splitting a thread into messages', () => {
  it('reads chat lines and keeps the sender and the date as written', () => {
    const { messages } = splitThread(WHATSAPP)
    expect(messages.length).toBe(3)
    expect(messages[0].who).toBe('Priya')
    expect(messages[0].when).toBe('12/5/26')
    expect(messages[1].body).toMatch(/8 pages/)
  })

  it('reads a Gmail-style reply oldest first, because each reply quotes the one under it', () => {
    const { messages, order } = splitThread(GMAIL)
    expect(order).toBe('bottom-up')
    expect(messages.length).toBe(3)
    expect(messages[0].body).toMatch(/20 December/)
    expect(messages[2].body).toMatch(/noted/)
  })

  it('says so plainly when the paste is a single message', () => {
    const res = analyseThread('We need a 5 page bakery website by 20 December.')
    expect(res.messages.length).toBe(1)
    expect(res.note).toMatch(/one message/)
  })

  it('handles an empty paste without crashing', () => {
    const res = analyseThread('   \n  ')
    expect(res.messages).toEqual([])
    expect(res.points).toEqual([])
    expect(res.drift).toEqual([])
  })
})

describe('tracing what changed', () => {
  it('marks the date that moved and the count that moved', () => {
    const res = analyseThread(WHATSAPP)
    const timeline = res.drift.find((p) => p.field === 'timeline')
    expect(timeline).toBeTruthy()
    expect(timeline!.quote).toMatch(/20 December/)
    expect(timeline!.changes[0].quote).toMatch(/5 January/)
    const count = res.drift.find((p) => p.key.includes('count:page'))
    expect(count).toBeTruthy()
    expect(count!.changes.some((c) => /8 pages/.test(c.quote))).toBe(true)
  })

  it('marks a feature that a later message dropped, and quotes the sentence that dropped it', () => {
    const res = analyseThread(WHATSAPP)
    const blog = res.drift.find((p) => /blog/i.test(p.quote))
    expect(blog).toBeTruthy()
    const drop = blog!.changes.find((c) => c.kind === 'dropped')
    expect(drop).toBeTruthy()
    expect(drop!.quote).toMatch(/don't need the blog section/)
  })

  it('finds the budget change in a Gmail thread and reads it oldest first', () => {
    const res = analyseThread(GMAIL)
    const budget = res.drift.find((p) => p.field === 'budget')
    expect(budget).toBeTruthy()
    expect(budget!.first).toBe(1)
    expect(budget!.changes[0].n).toBe(2)
    expect(budget!.quote).toMatch(/40,000/)
    expect(budget!.changes[0].quote).toMatch(/55,000/)
  })

  it('writes a summary that names the message and quotes both versions', () => {
    const res = analyseThread(GMAIL)
    const s = threadSummary(res)
    expect(s).toMatch(/First stated: message 1/)
    expect(s).toMatch(/Changed in message 2/)
  })

  it('reports no drift when nothing changed', () => {
    const res = analyseThread(`12/5/26, 10:32 AM - Priya: We need a 5 page bakery website by 20 December.
12/5/26, 10:40 AM - Priya: Thanks, sounds good.`)
    expect(res.drift).toEqual([])
    expect(threadSummary(res)).toMatch(/No point changed/)
  })
})
