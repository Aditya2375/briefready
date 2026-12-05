import { analyse } from './engine'
import type { Item } from './types'

export interface ScopeFinding {
  kind: 'new' | 'conflict' | 'stated'
  /** What the later message says. */
  now: Item
  /** The agreed point it clashes with, for conflicts. */
  agreed?: Item
}

const body = (i: Item) => i.title.replace(/^[^:]+:\s*/, '').toLowerCase().replace(/\s+/g, ' ').trim()
const size = (i: Item) => /^(\d[\d,]*)\s+([a-z]+)/.exec(body(i).replace(/^size:\s*/, ''))

/**
 * Compares a later client message with what was agreed. "Agreed" means the points currently Confirmed.
 * It finds work the message adds and numbers or dates that differ from an agreed one. It never decides
 * for the freelancer: it lists what to raise.
 */
export function scopeGuard(items: Item[], later: string): ScopeFinding[] {
  const agreed = items.filter((i) => i.label === 'confirmed')
  const have = new Set(agreed.map(body))
  const out: ScopeFinding[] = []
  const seen = new Set<string>()
  for (const n of analyse(later).items) {
    if (n.label !== 'confirmed' || !n.quote) continue
    const b = body(n)
    if (have.has(b) || seen.has(b)) continue
    const isSize = n.category === 'Deliverable' && n.field === 'scope' && size(n)
    const money = n.field === 'budget' && n.category === 'Budget'
    const when = n.field === 'timeline' && n.category === 'Timeline'
    if (money || when) {
      const was = agreed.find((a) => a.field === n.field && a.category === n.category)
      out.push(was ? { kind: 'conflict', now: n, agreed: was } : { kind: 'stated', now: n })
      seen.add(b)
      continue
    }
    if (isSize) {
      const unit = size(n)![2]
      const was = agreed.find((a) => a.category === 'Deliverable' && a.field === 'scope' && size(a)?.[2] === unit)
      out.push(was ? { kind: 'conflict', now: n, agreed: was } : { kind: 'new', now: n })
      seen.add(b)
      continue
    }
    if (n.category === 'Deliverable' || n.category === 'Feature') {
      out.push({ kind: 'new', now: n })
      seen.add(b)
    }
  }
  return out
}

const clean = (s: string) => s.replace(/^[^:]+:\s*/, '').trim()

/** A short, polite reply. Quotes the client's own words so nothing is paraphrased into something they did not say. */
export function changeNote(findings: ScopeFinding[]): string {
  if (!findings.length) return 'Thanks for the message. Everything in it matches what we agreed, so nothing changes on my side.\n'
  const lines = ['Thanks for the update. Comparing it with what we agreed:', '']
  const conflicts = findings.filter((f) => f.kind === 'conflict')
  const added = findings.filter((f) => f.kind === 'new')
  const stated = findings.filter((f) => f.kind === 'stated')
  if (conflicts.length) {
    lines.push('These differ from what we agreed. Which one is right?')
    for (const f of conflicts) lines.push(`- Agreed: ${f.agreed!.answer ?? clean(f.agreed!.title)}. Your message: "${f.now.quote!.trim()}".`)
    lines.push('')
  }
  if (stated.length) {
    lines.push('You also gave me these, which we had not settled before. I have noted them:')
    for (const f of stated) lines.push(`- "${f.now.quote!.trim()}"`)
    lines.push('')
  }
  if (added.length) {
    lines.push('These are new, so they were not part of the agreed work:')
    for (const f of added) lines.push(`- "${f.now.quote!.trim()}"`)
    lines.push('')
    lines.push('I can add them. That changes the price and the date, and I will send both once you confirm you want them. Or we can move them to a second phase.')
  } else if (conflicts.length) {
    lines.push('Once you confirm which is right, I will update the plan.')
  }
  return lines.join('\n') + '\n'
}
