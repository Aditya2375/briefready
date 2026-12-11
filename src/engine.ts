import type { Category, Field, Item, Label, ProjectType } from './types'
import { detectLang, hiDeliverables, hiRaws } from './hindi'
import type { Lang } from './hindi'

export const MAX_CHARS = 12000

export interface Raw {
  label: Label
  category: Category
  field: Field
  title: string
  start: number
  end: number
  note: string
  priority: 1 | 2 | 3
  question: string
}

/* ---------- small helpers ---------- */

const NUM_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12,
}

const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'
const DAYS = 'mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?'

const HEDGE = /\b(maybe|perhaps|probably|possibly|might|not sure|i think|i guess|or something|ideally|if possible|if you can|would be nice|nice to have|optional|tbd|we'll see|we will see|not decided|undecided|haven't decided|yet to decide|depends)\b/i

function norm(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim()
}

const ACRONYMS: Record<string, string> = { seo: 'SEO', upi: 'UPI', kyc: 'KYC', crm: 'CRM', api: 'API', apis: 'APIs', cms: 'CMS', ui: 'UI', ux: 'UX', qr: 'QR', pdf: 'PDF', ios: 'iOS', sms: 'SMS', otp: 'OTP', saas: 'SaaS', gst: 'GST', faq: 'FAQ', rbi: 'RBI', gdpr: 'GDPR', hipaa: 'HIPAA', pci: 'PCI' }

function cap(s: string): string {
  const c = s.length ? s[0].toUpperCase() + s.slice(1) : s
  return c.replace(/\b(seo|upi|kyc|crm|apis?|cms|ui|ux|qr|pdf|ios|sms|otp|saas|gst|faq|rbi|gdpr|hipaa|pci)\b/gi, (w) => ACRONYMS[w.toLowerCase()])
}

function windowBefore(text: string, start: number, n = 32): string {
  return text.slice(Math.max(0, start - n), start)
}

function hedgedAt(text: string, start: number): boolean {
  const before = windowBefore(text, start)
  const sentenceStart = Math.max(before.lastIndexOf('.'), before.lastIndexOf('\n'), before.lastIndexOf('!'), before.lastIndexOf('?'))
  return HEDGE.test(sentenceStart >= 0 ? before.slice(sentenceStart + 1) : before)
}

/* ---------- vague wording ---------- */

export interface VagueRule {
  re: RegExp
  field: Field
  priority: 1 | 2 | 3
  hides: string
  question: (term: string) => string
}

export const VAGUE: VagueRule[] = [
  {
    re: /\b(modern|contemporary|sleek|stylish|trendy|fresh|cool|awesome|beautiful|pretty|attractive|elegant|energetic|engaging|playful|vibrant|dynamic|exciting|impactful|punchy|bold|nice[- ]looking|nice|catchy|eye[- ]catching|premium|professional|high[- ]quality|good[- ]looking|great|good|polished|classy)\b/gi,
    field: 'style',
    priority: 2,
    hides: 'The look and feel. Two people can picture very different things for this word.',
    question: (t) => `You said "${t}". Can you share two or three sites, apps or designs you like, and one you do not?`,
  },
  {
    re: /\b(simple|clean|minimal(?:ist)?|basic|lightweight|straightforward|no[- ]frills)\b/gi,
    field: 'scope',
    priority: 2,
    hides: 'Whether this means fewer features, fewer pages, or just a plain look.',
    question: (t) => `When you say "${t}", do you mean fewer features, fewer pages, or a plain look?`,
  },
  {
    re: /\b(asap|a\.s\.a\.p|as soon as possible|urgent(?:ly)?|quick(?:ly)?|fast turnaround|right away|immediately|rush(?:ed)?|soon|in no time|short notice|fast)\b/gi,
    field: 'timeline',
    priority: 1,
    hides: 'The deadline. "Quickly" can mean tomorrow or next month.',
    question: (t) => `"${t}" needs a date. What day must this be finished, and is that date fixed or flexible?`,
  },
  {
    re: /\b(user[- ]friendly|intuitive|easy[- ]to[- ]use|easy to use|easy|seamless(?:ly)?|smooth|effortless|hassle[- ]free)\b/gi,
    field: 'features',
    priority: 2,
    hides: 'What "easy" is measured against, and who has to find it easy.',
    question: (t) => `"${t}" for whom, and what is the one thing they must be able to do without help?`,
  },
  {
    re: /\b(cheap(?:ly)?|affordabl[ey]|low[- ]cost|inexpensive|reasonabl[ey] priced|reasonable|budget[- ]friendly|economical)\b/gi,
    field: 'budget',
    priority: 1,
    hides: 'The budget. No number has been stated.',
    question: (t) => `"${t}" needs a number. What is the budget, or the range you have in mind?`,
  },
  {
    re: /\b(some|a few|few|several|many|a couple(?: of)?|various|multiple|numerous|lots of|a lot of|a bunch of|plenty of|a number of)\b/gi,
    field: 'scope',
    priority: 1,
    hides: 'A count. The size of the work is not settled.',
    question: (t) => `"${t}": how many exactly, and can you list them?`,
  },
  {
    re: /\b(etc\.?|et cetera|and so on|and more|and stuff|and things|whatever else|anything else|and others)\b|\b(stuff|things)\b/gi,
    field: 'scope',
    priority: 1,
    hides: 'An open-ended list. Whatever follows is not part of any agreement yet.',
    question: (t) => `"${t}" leaves the list open. Which items are definitely in, and which are out?`,
  },
  {
    re: /\b(scalable|robust|secure|powerful|high[- ]performance|performant|reliable|enterprise[- ]grade|bulletproof|future[- ]proof|optimi[sz]ed|lightning[- ]fast)\b/gi,
    field: 'done',
    priority: 2,
    hides: 'A target that can be tested, such as users, load time or uptime.',
    question: (t) => `"${t}" means different things to different people. What number or test would show it is true?`,
  },
  {
    re: /\b(full(?:y)?[- ](?:featured|functional)|complete|comprehensive|end[- ]to[- ]end|everything|all[- ]in[- ]one|whole|entire)\b/gi,
    field: 'scope',
    priority: 1,
    hides: 'Where the scope ends. "Everything" has no edge.',
    question: (t) => `"${t}": which specific parts are included? A list works.`,
  },
  {
    re: /\b(regular|standard|normal|usual|typical|generic|the usual|like always)\b/gi,
    field: 'scope',
    priority: 3,
    hides: 'An assumed baseline that only the client may know.',
    question: (t) => `What does "${t}" cover here? Please describe one example.`,
  },
  {
    re: /\b(later|eventually|in the future|down the line|phase (?:2|two)|at some point|for now|to start|initially|first version)\b/gi,
    field: 'scope',
    priority: 2,
    hides: 'What is in the first delivery and what is left for later.',
    question: (t) => `"${t}": what must ship first, and what can wait?`,
  },
  {
    re: /\b(big|large|huge|small|tiny|medium|major|massive)\b/gi,
    field: 'scope',
    priority: 3,
    hides: 'A size with no numbers behind it.',
    question: (t) => `"${t}" compared to what? A rough number helps (pages, users, items).`,
  },
]

const HEDGE_RULE: Omit<VagueRule, 're'> = {
  field: 'scope',
  priority: 2,
  hides: 'Whether this is a requirement or only an idea.',
  question: (t) => `You wrote "${t}". Is this required, or optional?`,
}

const FOLLOW_STOP = new Set(['and', 'or', 'but', 'with', 'that', 'which', 'to', 'for', 'in', 'on', 'at', 'by', 'of', 'the', 'a', 'an', 'is', 'are', 'was', 'be', 'it', 'as', 'so', 'if', 'i', 'we', 'you', 'my', 'our', 'can', 'will', 'should', 'must', 'than', 'then', 'too', 'very', 'really', 'not', 'no'])

function detectVague(text: string): Raw[] {
  const out: Raw[] = []
  for (const rule of VAGUE) {
    const re = new RegExp(rule.re.source, rule.re.flags)
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
      const term = m[0]
      let end = m.index + term.length
      // keep the next word when it is the thing being described ("modern look")
      const tail = /^(\s+)([A-Za-z][A-Za-z-]{2,})/.exec(text.slice(end))
      if (tail && !FOLLOW_STOP.has(tail[2].toLowerCase()) && rule.field === 'style') end += tail[0].length
      // "good" etc. in "good morning"/"thanks, great" noise
      if (/^(good|great)$/i.test(term)) {
        const next = text.slice(end, end + 12).toLowerCase()
        if (/^\s*(morning|evening|afternoon|day|night|to see|to hear|news|luck|thanks)/.test(next)) continue
      }
      // "fast" next to "fast food"
      if (/^fast$/i.test(term) && /^\s+(food|forward|track)/i.test(text.slice(end))) continue
      // "some" in "someone"/"something" is handled by \b; "soon" in "as soon as possible" collides
      if (/^soon$/i.test(term) && /as\s+$/i.test(windowBefore(text, m.index, 4))) continue
      const perf = /^(fast|quick|quickly|smooth|lightning[- ]fast)$/i.test(term) && /\b(be|is|are|feel|feels|load|loads|loading|run|runs|running|work|works|working|stay|stays|keep|site|app|page|pages)\s+(?:very\s+|really\s+|super\s+|extremely\s+)?$/i.test(windowBefore(text, m.index, 24))
      if (perf) {
        out.push({
          label: 'unclear', category: 'Wording', field: 'done', title: `Vague: "${term.trim()}"`,
          start: m.index, end, priority: 2,
          note: 'A speed target that can be tested, such as seconds to load.',
          question: `"${term.trim()}" for what, and what would count as fast enough (for example, a page loads in under 2 seconds)?`,
        })
        continue
      }
      out.push({
        label: 'unclear',
        category: 'Wording',
        field: rule.field,
        title: `Vague: "${term.trim()}"`,
        start: m.index,
        end,
        note: rule.hides,
        priority: rule.priority,
        question: rule.question(text.slice(m.index, m.index + term.length).trim()),
      })
    }
  }
  return out
}

function detectHedges(text: string): Raw[] {
  const out: Raw[] = []
  const re = new RegExp(HEDGE.source, 'gi')
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    // quote the hedge plus the words it governs, up to the clause end
    const rest = text.slice(m.index + m[0].length)
    const clause = /^[^.,;!?\n]{0,48}/.exec(rest)?.[0] ?? ''
    const end = m.index + m[0].length + clause.replace(/\s+$/, '').length
    const quote = text.slice(m.index, end)
    out.push({
      label: 'unclear',
      category: 'Wording',
      field: HEDGE_RULE.field,
      title: `Hedged: "${quote.trim()}"`,
      start: m.index,
      end,
      note: HEDGE_RULE.hides,
      priority: HEDGE_RULE.priority,
      question: HEDGE_RULE.question(quote.trim()),
    })
  }
  return out
}

function detectReferences(text: string): Raw[] {
  const out: Raw[] = []
  const re = /\b(similar to|something like|just like|like|same as|inspired by|in the style of|along the lines of|copy of|clone of)\s+((?:[A-Z][\w&'-]*(?:\.\w+)*)(?:\s+[A-Z][\w&'-]*(?:\.\w+)*){0,2}|(?:www\.)?[a-z0-9-]+\.(?:com|in|io|co|org|net|app|ai)\b)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    // a sentence-initial capital after "like" is usually a normal word
    if (/^(I|We|The|A|An|It|You|My|Our)$/.test(m[2])) continue
    out.push({
      label: 'unclear',
      category: 'Wording',
      field: 'style',
      title: `Reference: ${m[2]}`,
      start: m.index,
      end: m.index + m[0].length,
      note: 'A reference names a product but not which parts to copy: the look, the features, or the flow.',
      priority: 1,
      question: `You mention ${m[2]}. Which parts of it do you want: the look, specific features, or the whole flow?`,
    })
  }
  return out
}

/* ---------- confirmed facts ---------- */

const DELIVERABLE_NOUNS: { re: string; type: ProjectType; name: string }[] = [
  { re: 'e-?commerce (?:site|store|website|platform)|online (?:store|shop)|web ?shop|webstore', type: 'store', name: 'Online store' },
  { re: 'landing page', type: 'website', name: 'Landing page' },
  { re: 'one[- ]page (?:site|website)', type: 'website', name: 'One-page website' },
  { re: 'web ?site|web ?page|site', type: 'website', name: 'Website' },
  { re: 'portfolio(?: site| website)?', type: 'website', name: 'Portfolio' },
  { re: 'blog posts?|blog articles?', type: 'document', name: 'Blog posts' },
  { re: 'blog', type: 'website', name: 'Blog' },
  { re: 'web ?app(?:lication)?|saas(?: platform| product| app(?:lication)?)?|web platform|platform|portal|crm|dashboard|admin panel', type: 'app', name: 'Web application' },
  { re: '(?:mobile|android|ios|iphone|cross[- ]platform) app(?:lication)?|mobile application', type: 'app', name: 'Mobile app' },
  { re: 'app(?:lication)?|software|tool|system|bot|chatbot|api|backend|plugin|extension|script|automation|game|prototype', type: 'app', name: 'Application' },
  { re: 'logo(?:s| design)?|brand(?:ing| identity| kit)|business cards?|brochure|flyer|leaflet|poster|banner|packaging|label|app icon|infographic|illustration|mockups?|wireframes?|ui design|social media (?:posts?|graphics|kit)|thumbnail', type: 'design', name: 'Design work' },
  { re: 'video|animation|reel|explainer|promo|trailer|ad film|motion graphic', type: 'video', name: 'Video' },
  { re: 'pitch deck|deck|presentation|slides?|report|e-?book|whitepaper|proposal|newsletter|case study|copywriting|article', type: 'document', name: 'Document' },
]

function projectTypeOf(kinds: ProjectType[]): ProjectType {
  const order: ProjectType[] = ['store', 'app', 'website', 'video', 'design', 'document']
  for (const t of order) if (kinds.includes(t)) return t
  return 'other'
}

function detectDeliverables(text: string): { raws: Raw[]; types: ProjectType[] } {
  const raws: Raw[] = []
  const types: ProjectType[] = []
  const seen = new Set<string>()
  for (const d of DELIVERABLE_NOUNS) {
    const re = new RegExp(`\\b(?:(?:a|an|the|our|my|your|some|new)\\s+)?(?:${d.re})\\b`, 'gi')
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
      const phrase = m[0]
      const core = norm(phrase.replace(/^(a|an|the|our|my|your|some|new)\s+/i, ''))
      // "site" inside "website" etc. is already covered by the longer rule
      const overlapsExisting = raws.some((r) => m!.index < r.end && m!.index + phrase.length > r.start)
      if (overlapsExisting || seen.has(core)) continue
      // generic nouns need a build verb nearby, otherwise "content", "system", "tool" are just talk
      const generic = /^(platform|portal|system|tool|content|site|api|backend|script|bot|label|deck|slides?|report|proposal|article|promo|extension|plugin|automation|game|software|application|app)$/.test(core)
      const before = windowBefore(text, m.index, 60)
      const after = text.slice(m.index + phrase.length, m.index + phrase.length + 20)
      const buildCue = /\b(build|make|create|design|develop|need|want|looking for|require|set up|setup|launch|redo|revamp|rebuild|write|produce|edit|shoot|prepare|deliver|code|ship|craft|get)\b/i.test(before) || /^\s+(for|that|which|to|where)\b/i.test(after)
      if (generic && !buildCue) continue
      // "for our SaaS", "for my app": the thing is the context, not the deliverable
      if ((d.type === 'app' || d.type === 'website') && /\bfor\s+$/i.test(text.slice(Math.max(0, m.index - 6), m.index)) && /^(?:saas|platform|portal|app(?:lication)?|software|tool|system|web ?app(?:lication)?|crm|dashboard)$/.test(core)) continue
      // "logo is done", "we have a logo": already supplied, not asked for
      if (/^\s*(?:is|are)\s+(?:already\s+)?(?:done|ready|final|sorted|finished|designed|available|provided)\b/i.test(after) || /\b(?:have|has|own|got|provide|send|share|existing|already)\s+(?:a|an|the|our|my|your)?\s*$/i.test(text.slice(Math.max(0, m.index - 22), m.index))) continue
      seen.add(core)
      const hedged = hedgedAt(text, m.index)
      raws.push({
        label: hedged ? 'unclear' : 'confirmed',
        category: 'Deliverable',
        field: 'project',
        title: hedged ? `Possible deliverable: ${cap(core)}` : `Deliverable: ${cap(core)}`,
        start: m.index,
        end: m.index + phrase.length,
        note: hedged ? 'Mentioned with a hedge. Confirm that it is really wanted.' : 'The request names this thing to be made.',
        priority: 1,
        question: hedged ? `Do you definitely want ${phrase.replace(/^(a|an|the|our|my|your|some|new)\s+/i, 'a ')}, or is it only an idea?` : '',
      })
      types.push(d.type)
    }
  }
  return { raws, types }
}

const QUANT_UNITS: { re: string; field: Field; label: string }[] = [
  { re: 'pages?|screens?|sections?|slides?|views?', field: 'scope', label: 'Size' },
  { re: 'revisions?|rounds? of (?:changes|edits|revisions|feedback)|edits', field: 'revisions', label: 'Revisions' },
  { re: 'languages?|currencies', field: 'scope', label: 'Languages' },
  { re: 'products?|items|skus|templates?|posts?|logos?|concepts?|variations?|options?|videos?|banners?|users?|roles?|reels?|illustrations?|articles?|chapters?', field: 'scope', label: 'Quantity' },
  { re: 'seconds?|secs?|minutes?|mins?|words?', field: 'formats', label: 'Length' },
]

function plural(unit: string, n: string): string {
  if (n === '1' || /s$/.test(unit) || /^rounds? of/.test(unit)) return unit
  return unit + 's'
}

function wordsToNum(s: string): string {
  const n = NUM_WORDS[s.toLowerCase()]
  return n !== undefined ? String(n) : s
}

function detectQuantities(text: string): Raw[] {
  const out: Raw[] = []
  const units = QUANT_UNITS.map((u) => u.re).join('|')
  const re = new RegExp(`\\b(\\d{1,3}(?:,\\d{3})+|\\d{1,6}|${Object.keys(NUM_WORDS).join('|')})(?:\\s*[-+]?\\s*)(?:(?:blog|social media|instagram|product|web|linkedin)\\s+)?(${units})\\b`, 'gi')
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const unit = m[2]
    const def = QUANT_UNITS.find((u) => new RegExp(`^(?:${u.re})$`, 'i').test(unit))
    if (!def) continue
    // durations like "2 weeks" are not in the list, "minutes" next to "in/within" is a deadline, skip
    if (def.field === 'formats' && /\b(in|within|by)\s+$/i.test(windowBefore(text, m.index, 10))) continue
    out.push({
      label: hedgedAt(text, m.index) ? 'unclear' : 'confirmed',
      category: def.field === 'revisions' ? 'Constraint' : 'Deliverable',
      field: def.field,
      title: `${def.label}: ${wordsToNum(m[1])} ${plural(unit.toLowerCase(), wordsToNum(m[1]))}`,
      start: m.index,
      end: m.index + m[0].length,
      note: 'A number the request states outright.',
      priority: 2,
      question: '',
    })
  }
  // "one-page", "single page"
  const single = /\b(?:one|single|1)[- ]page(?:r)?\b/gi
  while ((m = single.exec(text))) {
    if (out.some((r) => m!.index < r.end && m!.index + m![0].length > r.start)) continue
    out.push({
      label: 'confirmed', category: 'Deliverable', field: 'scope', title: 'Size: 1 page',
      start: m.index, end: m.index + m[0].length, note: 'A number the request states outright.', priority: 2, question: '',
    })
  }
  if (/\bunlimited revisions?\b/i.test(text)) {
    const mm = /\bunlimited revisions?\b/i.exec(text)!
    out.push({
      label: 'unclear', category: 'Constraint', field: 'revisions', title: 'Unlimited revisions',
      start: mm.index, end: mm.index + mm[0].length,
      note: 'Stated, but unlimited changes make the price and end date impossible to fix.',
      priority: 2, question: 'Unlimited revisions have no end. Can we agree a number of rounds, or a time limit for changes?',
    })
  }
  return out
}

const PAGE_NAMES = 'home|homepage|about(?: us)?|contact(?: us)?|pricing|services|faq|blog|shop|store|portfolio|gallery|team|careers|testimonials|products|login|sign[- ]?up|checkout|cart|menu|booking|events|news|login'

function detectNamedPages(text: string): Raw[] {
  const re = new RegExp(`\\b(?:${PAGE_NAMES})(?:\\s*(?:,|and|&|\\+)\\s*(?:${PAGE_NAMES}))+\\s*(?:pages?|sections?|screens?)\\b|\\b(?:${PAGE_NAMES})\\s+(?:pages?)\\b`, 'gi')
  const out: Raw[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    out.push({
      label: 'confirmed', category: 'Deliverable', field: 'scope', title: `Pages named: ${m[0].replace(/\s+(pages?|sections?|screens?)$/i, '')}`,
      start: m.index, end: m.index + m[0].length, note: 'Pages the request lists by name.', priority: 2, question: '',
    })
  }
  return out
}

const FEATURES: { re: string; name: string; field?: Field }[] = [
  { re: 'log ?in|sign ?in|sign[- ]?up|user accounts?|registration|authentication|auth', name: 'User accounts' },
  { re: 'payments?|checkout|shopping cart|cart|pay online|upi|cash on delivery', name: 'Payments / checkout', field: 'payments' },
  { re: 'bookings?|appointments?|scheduling|reservations?', name: 'Booking' },
  { re: 'search|filters?', name: 'Search / filters' },
  { re: 'chat(?:bot)?|live chat|messaging', name: 'Chat' },
  { re: '(?:push |email |sms )?notifications?|reminders?', name: 'Notifications' },
  { re: '[A-Za-z][\\w-]*\\s+integrations?|integrat(?:e|es|ing|ion)\\s+with\\s+[A-Za-z][\\w-]*', name: 'Integration' },
  { re: '(?:hindi|english|tamil|kannada|marathi|telugu|bengali|gujarati|malayalam|spanish|french|german|arabic)(?:\\s*(?:,|and|&|\\+)\\s*(?:hindi|english|tamil|kannada|marathi|telugu|bengali|gujarati|malayalam|spanish|french|german|arabic))+', name: 'Languages' },
  { re: 'biometric(?: login| auth(?:entication)?)?|face id|fingerprint|2fa|otp|two-factor|kyc', name: 'Identity / security' },
  { re: 'mobile[- ]friendly|responsive|mobile responsive', name: 'Responsive layout' },
  { re: '(?:background |upbeat |royalty-free )?music|voice-?overs?|subtitles|captions|b-?roll|motion graphics', name: 'Video elements' },
  { re: '[A-Za-z]+[- ]compliant|compliance|gdpr|hipaa|pci', name: 'Compliance' },
  { re: 'contact form|enquiry form|inquiry form|lead form|forms?', name: 'Forms' },
  { re: 'gallery|image upload|file upload|uploads?', name: 'Gallery / uploads' },
  { re: 'blog|cms|content management', name: 'Content management' },
  { re: 'admin (?:panel|dashboard|area)|dashboard', name: 'Admin / dashboard' },
  { re: 'analytics|reports?|reporting|charts?', name: 'Analytics / reports' },
  { re: 'seo|multi-?language|multilingual|dark mode|accessibility', name: 'SEO / languages / accessibility' },
  { re: 'reviews?|ratings?|comments?|testimonials?', name: 'Reviews / comments' },
  { re: 'newsletter|mailing list|email sign[- ]?up', name: 'Newsletter' },
  { re: 'maps?|geolocation|location tracking|calendar|invoices?|inventory|wishlist|qr codes?|barcode|pdf export|export', name: 'Integrations / utilities' },
]

const FEATURE_BLACKLIST = /\b(search engine|account manager)\b/i

function detectFeatures(text: string): Raw[] {
  const out: Raw[] = []
  const seen = new Set<string>()
  for (const f of FEATURES) {
    const re = new RegExp(`\\b(?:${f.re})\\b`, 'gi')
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
      const key = norm(m[0])
      if (seen.has(key)) continue
      if (/^blog$/i.test(m[0]) && /^\s+(?:posts?|articles?)\b/i.test(text.slice(m.index + m[0].length, m.index + m[0].length + 12))) continue
      if (FEATURE_BLACKLIST.test(text.slice(Math.max(0, m.index - 8), m.index + m[0].length + 8))) continue
      // "blog" is also a deliverable; leave to the deliverable rule if used as a noun with a build verb
      // "forms" is weak: only keep it with a lead word
      if (/^forms?$/i.test(m[0]) && !/\b(contact|enquiry|inquiry|lead|signup|booking|order|payment|application|feedback|registration)\s+$/i.test(windowBefore(text, m.index, 14))) continue
      if (/^(export|maps?|search|filters?|cart|uploads?|reports?|charts?|comments?|ratings?|reviews?|cod|auth)$/i.test(m[0]) && !/\b(with|include|including|need|needs|want|wants|add|have|has|support|supports|allow|allows|enable|should|must|also|plus|and|,|&)\s*$/i.test(windowBefore(text, m.index, 14))) continue
      seen.add(key)
      out.push({
        label: hedgedAt(text, m.index) ? 'unclear' : 'confirmed',
        category: 'Feature',
        field: f.field ?? 'features',
        title: `Feature: ${cap(m[0].toLowerCase())}`,
        start: m.index,
        end: m.index + m[0].length,
        note: hedgedAt(text, m.index) ? 'Mentioned with a hedge. Required or optional?' : 'The request names this capability.',
        priority: 2,
        question: hedgedAt(text, m.index) ? `Is "${m[0]}" required for the first version, or optional?` : '',
      })
    }
  }
  const verbRe = /\ba way (?:for|to)\s+[^.,;\n!?]{3,50}|\b(?:allow(?:s)?|let(?:s)?|enable(?:s)?)\s+(?:users|customers|clients|visitors|people|admins?|staff|members|students|teachers|patients)\s+to\s+[^.,;\n!?]{3,60}|\b(?:should|must|needs? to|has to|have to)\s+(?:also\s+)?(?:be able to\s+)?(?:show|display|send|track|manage|create|generate|export|import|upload|share|book|buy|pay|search|filter|sort|edit|delete|approve|schedule|reserve|order|download|sign|log)\b[^.,;\n!?]{3,60}/gi
  let m: RegExpExecArray | null
  while ((m = verbRe.exec(text))) {
    if (out.some((r) => m!.index < r.end && m!.index + m![0].length > r.start)) continue
    const quote = m[0].replace(/\s+(and|or|but|so|then|also)$/i, '')
    const hedged = hedgedAt(text, m.index)
    out.push({
      label: hedged ? 'unclear' : 'confirmed',
      category: 'Feature',
      field: 'features',
      title: `Feature: ${cap(quote.trim().replace(/^(allow(?:s)?|let(?:s)?|enable(?:s)?)\s+/i, '').replace(/^(should|must|needs? to|has to|have to)\s+(also\s+)?(be able to\s+)?/i, '').replace(/^a way (for|to)\s+/i, ''))}`,
      start: m.index,
      end: m.index + quote.length,
      note: hedged ? 'Mentioned with a hedge. Required or optional?' : 'A behaviour the request states.',
      priority: 2,
      question: hedged ? `Is this required for the first version: "${quote.trim()}"?` : '',
    })
  }
  return out
}

const DATE_CORE = `(?:(?:${DAYS})\\b|(?:(?:the\\s+)?(?:end|middle|mid|start|beginning|early|late|first half|second half)(?:\\s+of|-)\\s*)?(?:${MONTHS})(?:\\.?\\s*\\d{1,2}(?:st|nd|rd|th)?\\b|\\b)|(?:${MONTHS})\\b\\s*\\d{1,2}(?:st|nd|rd|th)?\\b|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTHS})\\b(?:\\s*,?\\s*\\d{4})?|(?:${MONTHS})\\b(?:\\s*\\d{4})?|\\d{1,3}\\s*(?:business\\s+|working\\s+)?(?:days?|weeks?|months?|hours?)\\b|(?:${Object.keys(NUM_WORDS).join('|')}|a|an)\\s+(?:business\\s+|working\\s+)?(?:days?|weeks?|months?)\\b|tomorrow\\b|tonight\\b|today\\b|(?:the\\s+)?end of (?:the\\s+)?(?:day|week|month|quarter|year)\\b|(?:next|this)\\s+(?:week|month|quarter|year)\\b|q[1-4]\\b)`

function detectDates(text: string): Raw[] {
  const out: Raw[] = []
  const lead = '(?:(?:timeline|timeframe|time frame|duration|turnaround|deadline)(?:\\s+is)?\\s*:?|go[- ]?live(?:\\s+(?:by|on|in))?|by|before|until|till|due(?:\\s+(?:on|by))?|on|within|in|for|launch(?:ing)?(?:\\s+(?:on|by))?|live(?:\\s+(?:on|by))?|deadline(?:\\s+is)?(?:\\s+(?:on|by))?|ready(?:\\s+(?:by|for|on))?|delivered?(?:\\s+(?:by|on))?|starting|from|start(?:ing)?(?:\\s+on)?)'
  const re = new RegExp(`\\b${lead}\\s+(?:now\\s+|next\\s+|this\\s+|coming\\s+|the\\s+)?(${DATE_CORE})`, 'gi')
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const core = m[1]
    // "in 2 weeks" ok. "for 3 months" is a duration, still a timeline fact. Skip "in june" style ambiguity? keep.
    const rel = /^(?:the\s+)?(?:end|middle|mid|start|beginning|early|late|first half|second half)(?:\s+of|-)|^(?:the\s+)?end of|^(?:next|this)\s+(?:week|month|quarter|year)|^q[1-4]|^today|^tonight/i.test(core) || /\b(next|this|coming)\s+$/i.test(m[0].slice(0, m[0].length - core.length))
    // "in" before a bare noun like "in may" fine. But "in the day" no. Guard against "in a week" etc fine.
    if (/^(?:mon|tue|wed|thu|fri|sat|sun)$/i.test(core) === false && /^\s*$/.test(core)) continue
    // "may" the verb: "may" only counts when followed by a day number or year, or when preceded by in/by/before/until
    if (/^may$/i.test(core) && !/\b(in|by|before|until|till|during)\s/i.test(m[0])) continue
    // "sun" or "sat" alone are rare, require full words
    if (/^(sat|sun|mon|tue|wed|thu|fri)$/i.test(core)) continue
    const hedged = hedgedAt(text, m.index)
    const bad = rel || hedged
    out.push({
      label: bad ? 'unclear' : 'confirmed',
      category: 'Timeline',
      field: 'timeline',
      title: bad ? `Date depends on the calendar: ${m[0].trim()}` : `Date: ${m[0].trim()}`,
      start: m.index,
      end: m.index + m[0].length,
      note: bad
        ? 'A relative or hedged date. The exact day is not fixed until someone names it.'
        : 'A date or duration the request states.',
      priority: 1,
      question: bad ? `"${m[0].trim()}": which exact date do you mean, and is it fixed?` : '',
    })
  }
  const ev = /\b(?:by|before|after|around|during|for|in time for|ahead of)\s+(?:the\s+)?(diwali|christmas|new year|eid|holi|onam|pongal|black friday|summer|winter|monsoon|festival season|holidays|launch(?: event)?|conference|wedding|exams?|semester|season)\b/gi
  while ((m = ev.exec(text))) {
    out.push({
      label: 'unclear', category: 'Timeline', field: 'timeline', title: `Date set by an event: ${m[0].trim()}`,
      start: m.index, end: m.index + m[0].length,
      note: 'An event or season is not a calendar date. Its day can move.',
      priority: 1, question: `"${m[0].trim()}": what exact date is that, and is it fixed?`,
    })
  }
  const numeric = /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})\b/g
  while ((m = numeric.exec(text))) {
    if (out.some((r) => m!.index < r.end && m!.index + m![0].length > r.start)) continue
    out.push({
      label: 'confirmed', category: 'Timeline', field: 'timeline', title: `Date: ${m[0]}`,
      start: m.index, end: m.index + m[0].length, note: 'A date the request states.', priority: 1, question: '',
    })
  }
  return out
}

const CURRENCY = '(?:₹|rs\\.?|inr|\\$|usd|us\\$|€|eur|£|gbp)'
const MAG = '(?:k|lakhs?|lacs?|l|m|mn|million|crores?|cr)'
const NUM = '(?:\\d{1,3}(?:,\\d{2,3})+|\\d+)(?:\\.\\d+)?'

function detectBudget(text: string): Raw[] {
  const out: Raw[] = []
  const a = new RegExp(`${CURRENCY}\\s?${NUM}(?:\\s?${MAG}\\b)?(?:\\s?(?:-|to)\\s?${CURRENCY}?\\s?${NUM}(?:\\s?${MAG}\\b)?)?`, 'gi')
  const b = new RegExp(`\\b${NUM}\\s?(?:${MAG}\\s)?(?:rupees|dollars|bucks|usd|inr|euros|pounds)\\b`, 'gi')
  const c = new RegExp(`\\b${NUM}\\s?(?:lakhs?|lacs?|crores?)\\b`, 'gi')
  const d = new RegExp(`\\b${NUM}\\s?k\\b`, 'gi')
  const push = (m: RegExpExecArray, bare = false) => {
    if (out.some((r) => m.index < r.end && m.index + m[0].length > r.start)) return
    if (bare) {
      out.push({
        label: 'unclear', category: 'Budget', field: 'budget', title: `Budget (currency not stated): ${m[0].trim()}`,
        start: m.index, end: m.index + m[0].length,
        note: 'An amount with no currency. It could be rupees, dollars or something else.',
        priority: 1, question: `"${m[0].trim()}": in which currency, and is that the total budget?`,
      })
      return
    }
    const hedged = hedgedAt(text, m.index) || /^\s*(?:or|\/|and\/or)\s+(?:maybe\s+)?(?:\d|₹|rs|\$|usd|inr)/i.test(text.slice(m.index + m[0].length, m.index + m[0].length + 16)) || /\b(around|about|approx(?:imately)?|roughly|maybe|up to|at most|max(?:imum)?|under|below)\s*$/i.test(windowBefore(text, m.index, 16))
    out.push({
      label: hedged ? 'unclear' : 'confirmed',
      category: 'Budget',
      field: 'budget',
      title: hedged ? `Budget (approximate): ${m[0].trim()}` : `Budget: ${m[0].trim()}`,
      start: m.index,
      end: m.index + m[0].length,
      note: hedged ? 'A rough or capped figure. Confirm if it is the actual budget.' : 'An amount the request states.',
      priority: 1,
      question: hedged ? `"${m[0].trim()}" sounds approximate. Is that the real budget, and is it fixed?` : '',
    })
  }
  let m: RegExpExecArray | null
  while ((m = a.exec(text))) push(m)
  while ((m = b.exec(text))) push(m)
  while ((m = c.exec(text))) push(m)
  while ((m = d.exec(text))) {
    if (/\b(budget|pay|paying|price|cost|charge|spend|offer|give|rate|fee|salary|worth)\b/i.test(windowBefore(text, m.index, 40) + text.slice(m.index, m.index + 30))) push(m, true)
  }
  return out
}

const TECH = 'calendly|zapier|mailchimp|hubspot|slack|whatsapp|twilio|razorpay|zoho|airtable|google analytics|wordpress|shopify|wix|squarespace|webflow|woocommerce|react native|react|next\\.?js|vue|angular|svelte|node(?:\\.?js)?|express|django|flask|laravel|php|python|java|kotlin|swift|flutter|typescript|javascript|ios|android|aws|azure|firebase|supabase|vercel|netlify|stripe|razorpay|paypal|figma|notion|mongodb|mysql|postgres(?:ql)?|tailwind|bootstrap|unity|unreal|shopify|magento|ghost|strapi|cloudflare|godaddy|hostinger|bluehost|canva|photoshop|illustrator|premiere|after effects|final cut|davinci|excel|google sheets|pwa|cross[- ]platform'

function detectTech(text: string): Raw[] {
  const out: Raw[] = []
  const re = new RegExp(`\\b(?:${TECH})\\b`, 'gi')
  const seen = new Set<string>()
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const key = norm(m[0])
    if (seen.has(key)) continue
    if (/\b(?:like|similar to|inspired by|same as|style of|clone of|copy of)\s+$/i.test(windowBefore(text, m.index, 20))) continue
    seen.add(key)
    const near = windowBefore(text, m.index, 24) + text.slice(m.index + m[0].length, m.index + m[0].length + 20)
    const alt = /\b(or|either|whichever|any|but|instead|rather|alternatively|would be (?:great|nice|good)|fine too|prefer(?:red)?|ok too|okay too)\b/i.test(near)
    const hedged = hedgedAt(text, m.index) || alt
    const isPay = /stripe|razorpay|paypal/i.test(m[0])
    out.push({
      label: hedged ? 'unclear' : 'confirmed',
      category: 'Constraint',
      field: isPay ? 'payments' : /godaddy|hostinger|bluehost|vercel|netlify|cloudflare|aws|azure|firebase|supabase/i.test(m[0]) ? 'hosting' : 'tech',
      title: hedged ? `Tool or platform (not decided): ${m[0]}` : `${isPay ? 'Payment provider' : 'Platform or tool'}: ${m[0]}`,
      start: m.index,
      end: m.index + m[0].length,
      note: hedged ? 'Named as one option, not a decision.' : 'A tool or platform the request names.',
      priority: 2,
      question: hedged ? `You mention ${m[0]} next to other options. Is ${m[0]} a must, or is the choice mine?` : '',
    })
  }
  return out
}

function detectResponsibilities(text: string): Raw[] {
  const out: Raw[] = []
  const patterns: { re: RegExp; field: Field }[] = [
    {
      re: /\b(?:i|we|you|client|the client|they|(?:our|my|the|his|her|their)\s+[a-z]+)(?:'ll|'re going to| will| shall| can| would| am going to)?\s+(?:will\s+)?(?:provide|send|share|supply|give|write|handle|take care of|host|pay|approve|review|deliver|prepare|collect|bring|sign[- ]?off(?: on)?|decide)\b[^.;\n!?]{0,70}/gi,
      field: 'content',
    },
    {
      re: /\b(?:i|we)\s+(?:already\s+)?(?:have|own|got|bought|use)\s+(?:a|an|the|our|my)?\s*(?:[a-z-]+\s+){0,2}(?:logo|domain|hosting|content|brand guidelines?|branding|photos?|copy|designs?|figma|wireframes?|backend|api|server|footage|script|data|text|images?)\b[^.;\n!?]{0,40}/gi,
      field: 'content',
    },
    {
      re: /\b(?:content|copy|photos?|images?|text|footage|assets?|brand assets?|data|designs?|logo|branding)\b[^.;\n!?]{0,15}\b(?:is|are|will be)\s+(?:already\s+)?(?:ready|done|written|prepared|available|final(?:i[sz]ed)?|sorted|with me|in (?:google )?(?:docs?|drive|figma|dropbox))\b[^.;\n!?]{0,30}/gi,
      field: 'content',
    },
    {
      re: /\b(?:domain|hosting|server)\b[^.;\n!?]{0,25}\b(?:is|are|was|were)\s+(?:already\s+)?(?:bought|purchased|registered|set up|sorted|ready|arranged|taken care of)\b[^.;\n!?]{0,30}/gi,
      field: 'hosting',
    },
    {
      re: /\b(?:content|copy|photos?|images?|logo|text|data|footage|api keys?|apis?|backend|credentials|hosting|domain|assets?|designs?)\b[^.;\n!?]{0,25}\b(?:will be|is|are|to be)\s+(?:provided|supplied|sent|shared|handled|written|written|taken care of)\s+by\s+\w+/gi,
      field: 'content',
    },
  ]
  for (const p of patterns) {
    let m: RegExpExecArray | null
    while ((m = p.re.exec(text))) {
      if (out.some((r) => m!.index < r.end && m!.index + m![0].length > r.start)) continue
      let quote = m[0].replace(/\s+(and|or|but|so|then|also|because)$/i, '')
      quote = quote.replace(/[,\s]+$/, '')
      const lower = quote.toLowerCase()
      const field: Field = p.field === 'hosting' || /domain|hosting|server|host\b/.test(lower) ? 'hosting' : /approve|review|sign[- ]?off/.test(lower) ? 'approver' : /\bpay\b|payment|invoice/.test(lower) ? 'budget' : p.field
      const hedged = hedgedAt(text, m.index)
      out.push({
        label: hedged ? 'unclear' : 'confirmed',
        category: 'Responsibility',
        field,
        title: `Who does what: ${quote.trim()}`,
        start: m.index,
        end: m.index + quote.length,
        note: hedged ? 'Mentioned with a hedge.' : 'Someone is named as responsible.',
        priority: 2,
        question: hedged ? `Is this settled: "${quote.trim()}"?` : '',
      })
    }
  }
  return out
}

function detectAudience(text: string): Raw[] {
  const out: Raw[] = []
  const a = /\bfor\s+(?:my|our|a|an|the)?\s*(?:[a-z-]+\s+){0,3}?(?:customers?|clients?|students?|users?|patients?|members?|teachers?|parents?|kids|farmers?|shoppers?|developers?|freelancers?|businesses|owners?|restaurants?|gyms?|clinics?|startups?|employees|team|audience|buyers?|sellers?|vendors?|drivers?|riders?|tenants?|landlords?|fans|readers|visitors)\b/i
  const b = /\b(?:[A-Za-z-]+\s+)?(?:target audience|audience)\b|\b(?:users?|customers?|clients?)\s+(?:are|will be)\b[^.,;\n!?]{3,60}|\b(?:aimed|targeted) at\b[^.,;\n!?]{3,60}/i
  const c = /\bfor\s+(?:my|our)\s+(?:small\s+|local\s+|new\s+|family\s+)?[a-z][a-z' -]{2,30}?(?=\s*(?:[.,;!?\n]|and\b|with\b|that\b|which\b|where\b|so\b|asap\b|pls\b|plz\b|please\b|make\b|need\b|want\b|should\b|must\b|by\b|before\b|in\b|ready\b|live\b|who\b|to\b|$))/i
  for (const [re, kind] of [[a, 'Audience'], [b, 'Audience'], [c, 'Context']] as [RegExp, string][]) {
    const m0 = re.exec(text)
    const m = m0 ? Object.assign([m0[0].replace(/\s+(quickly|asap|soon|now|today|urgently|please|badly)$/i, '')], { index: m0.index }) as unknown as RegExpExecArray : null
    if (m && !out.length) {
      out.push({
        label: 'confirmed', category: 'Constraint', field: 'audience',
        title: `${kind}: ${m[0].trim().replace(/^for\s+/i, '')}`,
        start: m.index, end: m.index + m[0].trim().length,
        note: 'Who this is for, in the request\'s words.', priority: 2, question: '',
      })
    }
  }
  return out
}

function detectDone(text: string): Raw[] {
  const out: Raw[] = []
  const re = /\b(?:done when|complete when|finished when|success (?:is|means|looks like)|acceptance criteria|definition of done|sign[- ]?off (?:when|after)|goal is to|goal is|the goal|so that|in order to|should (?:increase|reduce|improve|bring|get us|help us|make it easier)|kpi|metric|target of)\b[^.;\n!?]{3,80}/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const quote = m[0].replace(/[,\s]+$/, '')
    const strict = /done when|complete when|finished when|success|acceptance|definition of done|sign[- ]?off|kpi|metric|target of/i.test(quote)
    out.push({
      label: hedgedAt(text, m.index) ? 'unclear' : 'confirmed',
      category: 'Constraint',
      field: strict ? 'done' : 'audience',
      title: strict ? `Done means: ${quote.trim()}` : `Goal: ${quote.trim()}`,
      start: m.index,
      end: m.index + quote.length,
      note: strict ? 'A test for when the work is finished.' : 'The reason for the project, as written.',
      priority: 2,
      question: '',
    })
  }
  return out
}

function detectMentions(text: string): { revisions: boolean; hosting: boolean; approver: boolean; support: boolean; formats: boolean; brand: boolean; platform: boolean } {
  return {
    revisions: /\b(revisions?|rounds? of (?:changes|edits|feedback)|changes included)\b/i.test(text),
    hosting: /\b(hosting|domain|deploy(?:ed|ment)?|server|vercel|netlify|aws|godaddy|hostinger|dns)\b/i.test(text),
    approver: /\b(approv(?:e|al|er)|sign[- ]?off|final say|decision[- ]maker|stakeholders?|board|partner|boss|manager)\b/i.test(text),
    support: /\b(maintenance|maintain|support after|after launch|post[- ]launch|retainer|warranty|updates? after|bug fixes?)\b/i.test(text),
    formats: /\b(png|jpe?g|svg|pdf|mp4|mov|ai file|psd|eps|vector|1080p|4k|16:9|9:16|instagram|youtube|tiktok|linkedin|print|cmyk|a4|a5)\b/i.test(text),
    brand: /\b(brand (?:colou?rs?|guidelines?|kit)|colou?rs?|fonts?|typeface|logo|reference|moodboard|figma|palette)\b/i.test(text),
    platform: /\b(ios|android|both|cross[- ]platform|pwa|flutter|react native|web only|desktop|mobile only|mobile and web)\b/i.test(text),
  }
}

/* ---------- the fixed checklist ---------- */

interface CheckRule {
  field: Field
  title: string
  applies: (t: ProjectType) => boolean
  satisfied: (items: Raw[], text: string, m: ReturnType<typeof detectMentions>) => boolean
  question: string
  why: string
  priority: 1 | 2 | 3
}

const ANY = () => true
const DIGITAL = (t: ProjectType) => t === 'website' || t === 'store' || t === 'app' || t === 'other'
const CHECKLIST: CheckRule[] = [
  {
    field: 'scope',
    title: 'Size of the work: pages, screens or items',
    applies: (t) => t !== 'video',
    satisfied: (items) => items.some((i) => i.field === 'scope' && i.label === 'confirmed' && /^(Size|Quantity|Pages named|Languages)/.test(i.title)),
    question: 'How many pages, screens or items are included, and which ones? A short list is fine.',
    why: 'Nothing in the request sets how big this is, so any price or date would be a guess.',
    priority: 1,
  },
  {
    field: 'timeline',
    title: 'Deadline',
    applies: ANY,
    satisfied: (items) => items.some((i) => i.field === 'timeline'),
    question: 'What date does this need to be finished, and is that date fixed or flexible?',
    why: 'No date or duration appears anywhere in the request.',
    priority: 1,
  },
  {
    field: 'budget',
    title: 'Budget',
    applies: ANY,
    satisfied: (items) => items.some((i) => i.field === 'budget'),
    question: 'What budget have you set aside for this, or what range would you be comfortable with?',
    why: 'No amount is mentioned.',
    priority: 1,
  },
  {
    field: 'content',
    title: 'Content: who writes the text and supplies images',
    applies: (t) => t !== 'document',
    satisfied: (items) => items.some((i) => i.field === 'content' && i.label === 'confirmed'),
    question: 'Who will write the text and provide the photos, logo and other files, and by when?',
    why: 'The request does not say who supplies the material. Waiting for content is the most common delay.',
    priority: 2,
  },
  {
    field: 'audience',
    title: 'Audience and purpose',
    applies: ANY,
    satisfied: (items) => items.some((i) => i.field === 'audience' && i.label === 'confirmed'),
    question: 'Who is this for, and what is the first thing they should be able to do?',
    why: 'The request does not say who will use the result.',
    priority: 2,
  },
  {
    field: 'tech',
    title: 'Platform or tools',
    applies: (t) => t === 'website' || t === 'store' || t === 'app',
    satisfied: (items, _t, m) => items.some((i) => i.field === 'tech') || m.platform,
    question: 'Do you need a specific platform or tools (for example WordPress, Shopify, iOS, Android), or is that my choice?',
    why: 'No platform is named. Whoever maintains it later is affected by this choice.',
    priority: 2,
  },
  {
    field: 'style',
    title: 'Look and feel: brand assets or references',
    applies: (t) => t === 'website' || t === 'store' || t === 'app' || t === 'design' || t === 'video',
    satisfied: (items, _t, m) => items.some((i) => i.field === 'style') || m.brand,
    question: 'Do you have a logo, brand colours or fonts? Please share two or three examples you like.',
    why: 'Nothing describes the look, and no brand material is mentioned.',
    priority: 2,
  },
  {
    field: 'done',
    title: 'Definition of done',
    applies: ANY,
    satisfied: (items) => items.some((i) => i.field === 'done' && i.label === 'confirmed'),
    question: 'How will we both know the work is finished? For example: pages live, you have tested it, you have signed off.',
    why: 'There is no test for "finished", which is where most disputes start.',
    priority: 2,
  },
  {
    field: 'revisions',
    title: 'Rounds of changes',
    applies: ANY,
    satisfied: (items, _t, m) => items.some((i) => i.field === 'revisions') || m.revisions,
    question: 'How many rounds of changes are included before extra work is charged?',
    why: 'The request does not set a limit on changes.',
    priority: 2,
  },
  {
    field: 'hosting',
    title: 'Domain and hosting',
    applies: (t) => t === 'website' || t === 'store' || t === 'app',
    satisfied: (items, _t, m) => items.some((i) => i.field === 'hosting') || m.hosting,
    question: 'Do you already own a domain and hosting? If not, who will buy and pay for them?',
    why: 'Nothing says who owns or pays for the domain and hosting.',
    priority: 2,
  },
  {
    field: 'payments',
    title: 'Payments',
    applies: (t) => t === 'store',
    satisfied: (items) => items.some((i) => i.field === 'payments'),
    question: 'Which payment methods and currencies do you need, and who holds the payment account?',
    why: 'This is an online store but no payment method is named.',
    priority: 2,
  },
  {
    field: 'formats',
    title: 'Formats and sizes to deliver',
    applies: (t) => t === 'design' || t === 'video',
    satisfied: (items, _t, m) => items.some((i) => i.field === 'formats') || m.formats,
    question: 'Which file formats, sizes or lengths do you need, and where will they be used (print, Instagram, YouTube)?',
    why: 'The request does not say where the result will be used or in what format.',
    priority: 2,
  },
  {
    field: 'approver',
    title: 'Who approves',
    applies: ANY,
    satisfied: (items, _t, m) => items.some((i) => i.field === 'approver') || m.approver,
    question: 'Who gives the final approval, and is anyone else involved in decisions?',
    why: 'The request does not say who signs off.',
    priority: 3,
  },
  {
    field: 'support',
    title: 'After launch',
    applies: DIGITAL,
    satisfied: (items, _t, m) => items.some((i) => i.field === 'support') || m.support,
    question: 'Do you need support or updates after delivery? If yes, for how long?',
    why: 'Nothing says what happens after the work is handed over.',
    priority: 3,
  },
]

/* ---------- conflicts ---------- */

function markConflicts(raws: Raw[]): void {
  const groups = new Map<string, Raw[]>()
  for (const r of raws) {
    if (r.label !== 'confirmed') continue
    let key: string | null = null
    if (r.category === 'Budget') key = 'budget'
    const q = /^Size: (\d+) (\w+)/.exec(r.title)
    if (q) key = `size-${q[2].replace(/s$/, '')}`
    const rv = /^Revisions: (\d+)/.exec(r.title)
    if (rv) key = 'revisions'
    if (!key) continue
    const arr = groups.get(key) ?? []
    arr.push(r)
    groups.set(key, arr)
  }
  for (const [key, arr] of groups) {
    const distinct = new Set(arr.map((r) => norm(r.title.replace(/^[^:]+:\s*/, ''))))
    if (distinct.size > 1) {
      for (const r of arr) {
        r.label = 'unclear'
        r.note = `The request gives different ${key.startsWith('size') ? 'numbers for the same thing' : key === 'budget' ? 'amounts' : 'numbers'}. Only the client can say which one is right.`
        r.question = `The request says ${[...distinct].map((d) => `"${d}"`).join(' and ')}. Which one is correct?`
        r.priority = 1
      }
    }
  }
}

/* ---------- the pipeline ---------- */

function overlapPriority(a: Raw, b: Raw): number {
  // when two ranges overlap, keep the more specific (longer) one, and unclear over confirmed
  if (a.label !== b.label) return a.label === 'unclear' ? -1 : 1
  return b.end - b.start - (a.end - a.start)
}

function dedupe(raws: Raw[]): Raw[] {
  // vague terms inside a confirmed span are fine (they highlight differently), but identical ranges are collapsed
  const keep: Raw[] = []
  const seen = new Set<string>()
  for (const r of raws.sort((a, b) => a.start - b.start || overlapPriority(a, b))) {
    const key = `${r.start}:${r.end}:${r.label}:${r.field}`
    if (seen.has(key)) continue
    seen.add(key)
    keep.push(r)
  }
  return keep
}

export interface Analysis {
  items: Item[]
  type: ProjectType
  sentences: number
  /** English, Hindi or Hinglish, from the script and the words used. */
  lang: Lang
}

export function sanitize(input: string): string {
  return input.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/[\u200b-\u200d\ufeff]/g, '').slice(0, MAX_CHARS)
}

export function analyse(rawText: string): Analysis {
  const text = sanitize(rawText)
  const { raws: deliv, types } = detectDeliverables(text)
  const lang = detectLang(text)
  // a request written in Hindi or Hinglish also gets the Devanagari deliverable nouns
  const hi = lang === 'en' ? { raws: [] as Raw[], types: [] as ProjectType[] } : hiDeliverables(text)
  const type = projectTypeOf([...types, ...hi.types])
  let raws: Raw[] = [
    ...deliv,
    ...hi.raws,
    ...detectQuantities(text),
    ...detectNamedPages(text),
    ...detectFeatures(text),
    ...detectDates(text),
    ...detectBudget(text),
    ...detectTech(text),
    ...detectResponsibilities(text),
    ...detectAudience(text),
    ...detectDone(text),
    ...detectVague(text),
    ...detectHedges(text),
    ...detectReferences(text),
    // Hindi and Hinglish wording, only when the request is written that way
    ...(lang === 'en' ? [] : hiRaws(text)),
  ]
  // a thing the client says they will supply is not a thing we are asked to make
  const resp = raws.filter((r) => r.category === 'Responsibility')
  raws = raws.filter((r) => !(r.category === 'Deliverable' && r.field === 'project' && resp.some((o) => r.start >= o.start && r.end <= o.end)))
  // "budget is not a problem" is a statement about budget, but it is not a number
  const loose = /\bbudget\b[^.;\n!?]{0,25}\b(not (?:a|an) (?:problem|issue|concern)|flexible|open|tbd|negotiable|no (?:issue|problem|limit)|up to you)\b|\bmoney is no object\b/gi
  let lm: RegExpExecArray | null
  while ((lm = loose.exec(text))) {
    raws.push({
      label: 'unclear', category: 'Budget', field: 'budget', title: `Budget not stated: "${lm[0].trim()}"`,
      start: lm.index, end: lm.index + lm[0].length,
      note: 'The request talks about budget but gives no figure.',
      priority: 1, question: 'You said the budget is open. What range do you have in mind, even roughly? A number lets me suggest what fits.',
    })
  }
  // a feature and a deliverable on the same words: keep the deliverable. A feature that contains a bare deliverable noun: keep the feature.
  raws = raws.filter((r) => !(r.category === 'Feature' && raws.some((o) => o.category === 'Deliverable' && o.field === 'project' && o.start === r.start && o.end === r.end)))
  raws = raws.filter((r) => !(r.category === 'Deliverable' && r.field === 'project' && raws.some((o) => o.category === 'Feature' && o.start <= r.start && o.end >= r.end && o.end - o.start > r.end - r.start)))
  // never cut a quote in the middle of a word
  for (const r of raws) {
    if (r.category === 'Deliverable' && r.field === 'project') continue
    let e = r.end
    if (e < text.length && /\w/.test(text[e]) && /\w/.test(text[e - 1])) {
      while (e > r.start && /\w/.test(text[e - 1])) e--
      while (e > r.start && /[\s,;:-]/.test(text[e - 1])) e--
      if (e > r.start) r.end = e
    }
  }
  markConflicts(raws)
  raws = dedupe(raws)

  // a vague word that sits inside a number we already confirmed ("2 weeks") is not vague
  raws = raws.filter((r) => {
    if (r.category !== 'Wording') return true
    return !raws.some((o) => o.label === 'confirmed' && o.category === 'Budget' && r.start >= o.start && r.end <= o.end)
  })
  // hedge text that only restates a hedged item is dropped, the hedged item already carries the flag
  raws = raws.filter((r) => {
    if (!/^Hedged:/.test(r.title)) return true
    return !raws.some((o) => o !== r && o.label === 'unclear' && o.category !== 'Wording' && o.start >= r.start && o.end <= r.end + 3)
  })

  const mentions = detectMentions(text)
  const missing: Raw[] = []
  for (const rule of CHECKLIST) {
    if (!rule.applies(type)) continue
    if (rule.satisfied(raws, text, mentions)) continue
    // an Unclear item in the same field already carries the question, do not ask twice
    if (raws.some((r) => r.field === rule.field && r.label === 'unclear')) continue
    missing.push({
      label: 'missing',
      category: 'Decision',
      field: rule.field,
      title: rule.title,
      start: -1,
      end: -1,
      note: rule.why,
      priority: rule.priority,
      question: rule.question,
    })
  }

  const items: Item[] = [...raws.sort((a, b) => a.start - b.start || a.end - b.end), ...missing].map((r, i) => ({
    id: `p${i + 1}`,
    label: r.label,
    category: r.category,
    field: r.field,
    title: r.title,
    quote: r.start >= 0 ? text.slice(r.start, r.end) : null,
    start: r.start,
    end: r.end,
    note: r.note,
    priority: r.priority,
    question: r.question,
    source: r.start >= 0 ? ('request' as const) : ('checklist' as const),
  }))

  const verified = verifyItems(items, text)
  // Devanagari ends a sentence with a danda (।), which the English punctuation set does not include
  const sentences = (text.match(/[^.!?\n।]+[.!?।]?/g) ?? []).filter((s) => s.trim().length > 0).length
  return { items: verified, type, sentences, lang }
}

/**
 * Every quoted item must appear in the pasted text at the recorded offsets.
 * An item whose quote cannot be found is downgraded to Unclear and loses its offsets,
 * so a Confirmed label can never rest on words the client did not write.
 */
export function verifyItems(items: Item[], text: string): Item[] {
  return items.map((it) => {
    if (it.quote === null || it.source !== 'request') return it
    if (text.slice(it.start, it.end) === it.quote) return it
    const at = text.indexOf(it.quote)
    if (at >= 0) return { ...it, start: at, end: at + it.quote.length }
    return {
      ...it,
      label: it.label === 'confirmed' ? 'unclear' : it.label,
      quote: null,
      start: -1,
      end: -1,
      note: 'The quote could not be found in the request, so this point is not confirmed.',
    }
  })
}

/* ---------- brief, checklist, questions ---------- */

const FIELD_LABEL: Record<Field, string> = {
  project: 'What is being made',
  audience: 'Audience and purpose',
  scope: 'Size of the work',
  features: 'Features',
  style: 'Look and feel',
  tech: 'Platform and tools',
  content: 'Content and assets',
  timeline: 'Timeline',
  budget: 'Budget',
  revisions: 'Rounds of changes',
  hosting: 'Domain and hosting',
  done: 'Definition of done',
  approver: 'Who approves',
  payments: 'Payments',
  formats: 'Formats and sizes',
  support: 'After launch',
}

export { FIELD_LABEL }

const FIELD_ORDER: Field[] = ['project', 'audience', 'scope', 'features', 'style', 'tech', 'payments', 'formats', 'content', 'timeline', 'budget', 'revisions', 'hosting', 'approver', 'done', 'support']

function factText(it: Item): string {
  if (it.answer) return `${it.answer} (client answer)`
  const t = it.title.replace(/^[^:]+:\s*/, '')
  return t
}

function relevantFields(type: ProjectType, items: Item[]): Field[] {
  const set = new Set<Field>(['project', 'scope', 'timeline', 'budget', 'done', 'audience'])
  for (const rule of CHECKLIST) if (rule.applies(type)) set.add(rule.field)
  for (const i of items) set.add(i.field)
  return FIELD_ORDER.filter((f) => set.has(f))
}

export function buildBrief(items: Item[], type: ProjectType, original: string): string {
  const live = items
  const lines: string[] = []
  lines.push('PROJECT BRIEF (DRAFT)')
  lines.push('Built only from confirmed points. Anything still open reads "To be confirmed".')
  lines.push('')
  for (const f of relevantFields(type, live)) {
    const confirmed = live.filter((i) => i.field === f && i.label === 'confirmed')
    const open = live.filter((i) => i.field === f && i.label !== 'confirmed')
    lines.push(FIELD_LABEL[f].toUpperCase())
    if (confirmed.length) {
      for (const c of confirmed) lines.push(`- ${factText(c)}`)
    } else {
      lines.push('- To be confirmed')
    }
    if (open.length && confirmed.length === 0) {
      const words = open.filter((o) => o.quote).map((o) => `"${o.quote!.trim()}"`)
      if (words.length) lines.push(`  (client wording, not yet clear: ${[...new Set(words)].join(', ')})`)
    } else if (open.length) {
      const words = open.filter((o) => o.quote).map((o) => `"${o.quote!.trim()}"`)
      if (words.length) lines.push(`  (still open: ${[...new Set(words)].join(', ')})`)
    }
    lines.push('')
  }
  lines.push('ORIGINAL REQUEST (quoted word for word)')
  for (const l of original.trim().split('\n')) lines.push(`> ${l}`)
  return lines.join('\n').trim() + '\n'
}

export interface CheckLine {
  id: string
  text: string
  state: 'confirmed' | 'tbc'
}

export function buildChecklist(items: Item[], type: ProjectType): CheckLine[] {
  const out: CheckLine[] = []
  const seen = new Set<string>()
  const need: Field[] = ['scope', 'features', 'content', 'formats', 'payments', 'hosting', 'tech']
  for (const i of items) {
    if (i.label !== 'confirmed') continue
    const answeredNeed = !!i.answer && need.includes(i.field)
    if (i.category !== 'Deliverable' && i.category !== 'Feature' && !answeredNeed) continue
    const key = norm(factText(i))
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ id: i.id, text: factText(i), state: 'confirmed' })
  }
  for (const f of need) {
    const applicable = CHECKLIST.some((r) => r.field === f && r.applies(type)) || f === 'features'
    if (!applicable) continue
    const has = items.some((i) => i.field === f && i.label === 'confirmed' && (f !== 'features' || i.category === 'Feature'))
    if (!has) out.push({ id: `tbc-${f}`, text: `${FIELD_LABEL[f]}: to be confirmed`, state: 'tbc' })
  }
  return out
}

export function openItems(items: Item[]): Item[] {
  return items.filter((i) => i.label !== 'confirmed' && i.question)
}

export interface QuestionLine {
  /** Every point this question settles. A merged look-and-feel question settles several. */
  ids: string[]
  q: string
  p: 1 | 2 | 3
}

/** The ranked, de-duplicated questions. Both the message text and the client questionnaire read this list. */
export function questionList(items: Item[]): QuestionLine[] {
  const open = openItems(items)
    .map((i, idx) => ({ i, idx }))
    .sort((a, b) => a.i.priority - b.i.priority || a.idx - b.idx)
  const seen = new Map<string, QuestionLine>()
  const qs: QuestionLine[] = []
  // look-and-feel words ("modern", "good", "nice") all ask the same thing, so ask once
  const styleWords = open.filter(({ i }) => i.category === 'Wording' && i.field === 'style' && i.quote && !i.title.startsWith('Reference'))
  const styleFirst = styleWords[0]?.i.id
  let styleLine: QuestionLine | null = null
  for (const { i } of open) {
    if (styleWords.length > 1 && styleWords.some((w) => w.i.id === i.id)) {
      if (i.id !== styleFirst) {
        styleLine?.ids.push(i.id)
        continue
      }
      const terms = [...new Set(styleWords.map((w) => `"${w.i.quote!.trim().toLowerCase()}"`))]
      styleLine = { ids: [i.id], q: `You used ${terms.join(', ')} for the look. Can you share two or three sites, apps or designs you like, and one you do not?`, p: 2 }
      qs.push(styleLine)
      continue
    }
    const k = norm(i.question)
    const prior = seen.get(k)
    if (prior) {
      prior.ids.push(i.id)
      continue
    }
    const line: QuestionLine = { ids: [i.id], q: i.question, p: i.priority }
    seen.set(k, line)
    qs.push(line)
  }
  return qs
}

export function buildQuestions(items: Item[]): string {
  const qs = questionList(items)
  if (!qs.length) return 'No open questions. Every point has been confirmed.\n'
  const tag = (p: number) => (p === 1 ? 'Needed first' : p === 2 ? 'Needed before I quote' : 'Can wait')
  const lines: string[] = ['Hi, thanks for sending this over. Before I start, a few questions so we both expect the same result:', '']
  let last = 0
  let n = 1
  for (const q of qs) {
    if (q.p !== last) {
      if (last !== 0) lines.push('')
      lines.push(`${tag(q.p)}:`)
      last = q.p
    }
    lines.push(`${n}. ${q.q}`)
    n++
  }
  lines.push('')
  lines.push('Once I have these, I can send a clear scope and a date.')
  return lines.join('\n') + '\n'
}

/* ---------- display segments ---------- */

export interface Segment {
  text: string
  ids: string[]
  tone: Label | null
}

export function buildSegments(text: string, items: Item[]): Segment[] {
  const marks = items.filter((i) => i.quote !== null && i.start >= 0 && i.source === 'request')
  const cuts = new Set<number>([0, text.length])
  for (const m of marks) {
    cuts.add(m.start)
    cuts.add(m.end)
  }
  const pts = [...cuts].filter((c) => c >= 0 && c <= text.length).sort((a, b) => a - b)
  const segs: Segment[] = []
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k]
    const b = pts[k + 1]
    if (a === b) continue
    const ids = marks.filter((m) => m.start <= a && m.end >= b).map((m) => m.id)
    const cover = marks.filter((m) => ids.includes(m.id))
    const tone: Label | null = cover.some((c) => c.label === 'unclear') ? 'unclear' : cover.length ? 'confirmed' : null
    segs.push({ text: text.slice(a, b), ids, tone })
  }
  return segs
}

export const SAMPLES: { name: string; text: string }[] = [
  {
    name: 'Vague website',
    text: 'Hi, I need a modern website for my bakery quickly. Something simple and clean, like Zomato but nicer. It should have some pages and a way for people to order. Budget is not a problem, I just want it to look good. Let me know!',
  },
  {
    name: 'Mobile app idea',
    text: "We want to build a mobile app for our gym members. They should be able to book classes and see their attendance. We're thinking Flutter, maybe Android first and iOS later. Launch by 15 January. I will provide the logo and class timetable. Budget is around Rs 80,000. Should be scalable and easy to use.",
  },
  {
    name: 'Fairly clear request',
    text: 'Please design a 5 page website for my dental clinic: Home, About, Services, Pricing and Contact pages. Patients should be able to book appointments through a contact form. I will send all the text and photos by 10 December. Launch before 20 December, budget Rs 40,000, two rounds of revisions included. Domain is already bought on GoDaddy.',
  },
]
