import { VAGUE } from './engine'
import { hiExplain } from './hindi'
import type { Item } from './types'

export interface Explanation {
  /** Why this wording cannot be built or priced as written. */
  why: string
  /** Sentences the client could send back instead. Templates: fill the <angle brackets>. */
  rewrites: string[]
}

/** One entry per rule in VAGUE, same order. A test keeps the two lists the same length. */
const REWRITES: ((t: string) => Explanation)[] = [
  (t) => ({
    why: `"${t}" is a taste word. Two designers will read it two ways, and the disagreement shows up at the first review.`,
    rewrites: [
      `Looks like <site you like> and <second site>, not like <site you dislike>.`,
      `Two colours at most, <colour> and <colour>, one typeface, no animation.`,
      `Match our existing logo and brand colours, and keep it as plain as <site>.`,
    ],
  }),
  (t) => ({
    why: `"${t}" can mean fewer features, fewer pages or only a plain look. Each one is a different amount of work.`,
    rewrites: [
      `At most <number> pages, and these features only: <list>.`,
      `One screen, one main action: <action>. Everything else comes later.`,
      `Plain look, no animation, but all of these features: <list>.`,
    ],
  }),
  (t) => ({
    why: `"${t}" has no date in it. It cannot be planned, and it makes every other request look urgent.`,
    rewrites: [
      `Final delivery by <date>. First draft by <date> so we have time to review.`,
      `The launch is <event> on <date>, so it must be live two days before.`,
      `No hard date. Aim for <month>, and we will agree a date once the scope is fixed.`,
    ],
  }),
  (t) => ({
    why: `"${t}" says how it should feel but not who it is for or what they must manage to do.`,
    rewrites: [
      `A first-time visitor can <do the main task> in under <number> clicks, without help.`,
      `<Role> uses it on <device> and must be able to <task> in <number> minutes.`,
      `We will test it with <number> real users and count it done when <number> finish <task> unaided.`,
    ],
  }),
  (t) => ({
    why: `"${t}" is a price feeling, not a price. Nothing can be quoted against it.`,
    rewrites: [
      `Budget is <amount> in total, including <what is included>.`,
      `Between <low> and <high>. Tell us what we can get at each end.`,
      `<Amount> now for version one, with a separate budget for later changes.`,
    ],
  }),
  (t) => ({
    why: `"${t}" is a count that was never counted. The size of the work depends on the number.`,
    rewrites: [
      `Exactly <number> items, and they are: <list>.`,
      `At least <number>, at most <number>. More than that is a separate request.`,
      `The first <number> now. Further ones are added later at <rate>.`,
    ],
  }),
  (t) => ({
    why: `"${t}" leaves the list open. Whatever comes after it can be claimed as part of the job later.`,
    rewrites: [
      `The list is final: <item>, <item>, <item>. Anything else is a change request.`,
      `These are required: <list>. These are nice to have: <list>.`,
      `Include <list>. Leave out <list>.`,
    ],
  }),
  (t) => ({
    why: `"${t}" has no number or test behind it, so nobody can ever say it was met.`,
    rewrites: [
      `A page loads in under <number> seconds on a mid-range phone.`,
      `It handles <number> people at once and is down for no more than <time> a month.`,
      `Logins use <method>, and passwords are never stored in plain text.`,
    ],
  }),
  (t) => ({
    why: `"${t}" has no edge. "Everything" is a promise that can always be extended.`,
    rewrites: [
      `These <number> things are in scope: <list>. Nothing else is.`,
      `Done means: <condition 1>, <condition 2>, <condition 3>.`,
      `Version one covers <list>. Version two is planned for <month>.`,
    ],
  }),
  (t) => ({
    why: `"${t}" points at a baseline only the client has in mind.`,
    rewrites: [
      `Same as <example site or product>, with these differences: <list>.`,
      `Here is a sample of what we mean: <attach or link an example>.`,
      `Describe one typical case from start to finish, step by step.`,
    ],
  }),
  (t) => ({
    why: `"${t}" does not say what ships first. Work can be quietly pushed to a later that never gets scheduled.`,
    rewrites: [
      `Version one ships on <date> with <list>. Version two, <list>, is not part of this price.`,
      `Phase 2 is out of scope. We will quote it separately after launch.`,
      `Launch needs <list>. These can wait: <list>.`,
    ],
  }),
  (t) => ({
    why: `"${t}" is a size with no unit. It cannot be compared with anything.`,
    rewrites: [
      `About <number> pages and <number> products.`,
      `Expect <number> visitors a day, up to <number> on a busy day.`,
      `Around <number> screens, based on the flow in <attached sketch>.`,
    ],
  }),
]

const HEDGE: (t: string) => Explanation = (t) => ({
  why: `"${t}" is hedged. It is not clear whether it is a requirement or only an idea, and the answer changes both price and plan.`,
  rewrites: [
    `Required: ${trim(t)}.`,
    `Optional, only if time allows: ${trim(t)}.`,
    `Not needed for version one: ${trim(t)}.`,
  ],
})

const BY_FIELD: Partial<Record<string, (t: string) => Explanation>> = {
  budget: (t) => ({
    why: `"${t}" talks about money without a figure. It cannot be quoted against.`,
    rewrites: [`Budget is <amount>.`, `Between <low> and <high>.`, `<Amount> for version one, more only if we agree it first.`],
  }),
  timeline: (t) => ({
    why: `"${t}" does not name a day.`,
    rewrites: [`Final delivery by <date>.`, `First draft by <date>, final by <date>.`],
  }),
}

function trim(t: string): string {
  return t.replace(/^(maybe|perhaps|probably|possibly|ideally|if possible|if you can|would be nice|nice to have|optional)\s*/i, '').trim()
}

/** Tells the user why an Unclear point is vague and what the client could write instead. Null for points that are not vague. */
export function explain(item: Item): Explanation | null {
  if (item.label === 'confirmed' || !item.quote) return null
  const quote = item.quote.trim()
  // A Hindi or Hinglish term is explained in the language it was written in, because these words go back to that client.
  const hi = hiExplain(quote)
  if (hi) return hi
  if (/^Hedged:/.test(item.title)) return HEDGE(quote)
  if (/^Reference/.test(item.title)) {
    return {
      why: `"${quote}" points at an existing product. It does not say which parts to copy, and the client may be picturing the whole thing.`,
      rewrites: [
        `Like ${quote.replace(/^(like|similar to|same as|as in)\s+/i, '')} for <the part you mean: layout, checkout, colours>, and nothing else.`,
        `Use ${quote.replace(/^(like|similar to|same as|as in)\s+/i, '')} only as a style reference. The features are: <list>.`,
      ],
    }
  }
  if (!/^Vague:/.test(item.title)) {
    const f = BY_FIELD[item.field]
    return f && item.category !== 'Deliverable' ? f(quote) : null
  }
  // prefer the rule for the same field, then any rule that matches the quoted words
  const order = [...VAGUE.keys()].sort((a, b) => Number(VAGUE[b].field === item.field) - Number(VAGUE[a].field === item.field))
  for (const idx of order) {
    const re = new RegExp(VAGUE[idx].re.source, VAGUE[idx].re.flags.replace('g', ''))
    const m = re.exec(quote)
    if (m) return REWRITES[idx](m[0].trim())
  }
  return null
}

export const REWRITE_RULE_COUNT = REWRITES.length
