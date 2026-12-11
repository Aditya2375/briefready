import type { Raw } from './engine'
import type { Category, Field } from './types'

/**
 * Hindi and Hinglish support.
 *
 * Requests from Indian clients are often written in Devanagari or in romanised Hindi mixed with
 * English. The rule layer already works on any text: a detector returns a span, and the span is the
 * quote. So support for these requests is a lexicon and a sentence rule, not a new subsystem.
 *
 * The brief stays in English. The explanation and the rewrites come back in the language the
 * client wrote in, because those are the words the freelancer will send back to that client.
 */

export type Lang = 'en' | 'hi' | 'hinglish'

export interface HiRule {
  re: RegExp
  field: Field
  category: Category
  priority: 1 | 2 | 3
  /** English, shown on the card next to the point. */
  note: string
  /** Asked in the client's own language, because this question goes back to them. */
  question: (t: string) => string
  /** Why this cannot be built or priced as written, in the client's own language. */
  why: (t: string) => string
  /** What the client could write instead. Templates: fill the <angle brackets>. */
  rewrites: (t: string) => string[]
}

/** Devanagari, or romanised Hindi words that do not occur in English. */
const DEVANAGARI = /[\u0900-\u097F]/

/** Words that only appear in romanised Hindi. Weak words ("ke", "mein", "din") are counted separately. */
const STRONG_HI = new Set([
  'hai', 'hain', 'nahi', 'nahin', 'chahiye', 'jaldi', 'thoda', 'thode', 'thodi', 'bahut', 'bahot',
  'achha', 'accha', 'acha', 'theek', 'thik', 'banao', 'banana', 'banwana', 'bhejo', 'bhej', 'bhejna',
  'milega', 'kitna', 'kitne', 'paisa', 'paise', 'kharcha', 'parso', 'shayad', 'shayaad', 'jaisa',
  'jaise', 'kuch', 'kuchh', 'sabkuch', 'zaroorat', 'turant', 'fatafat', 'karo', 'karna', 'karein',
  'karenge', 'chalega', 'dekhte', 'dekhenge', 'badhiya', 'mast', 'lagta', 'aapko', 'humko', 'matlab',
  'jald', 'kijiye', 'dijiye', 'batao', 'bataiye', 'sahi', 'kaam', 'zyada', 'jyada', 'pura', 'poora',
])

const WEAK_HI = new Set(['ke', 'ka', 'ki', 'mein', 'me', 'se', 'ko', 'hai', 'ho', 'kar', 'din', 'kal', 'sab', 'bhi', 'toh', 'to', 'aur', 'liye'])

function words(text: string): string[] {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').split(/\s+/).filter(Boolean)
}

/**
 * Which language the request is written in. Devanagari wins outright. Romanised Hindi needs at least
 * three strong markers and a tenth of the words, so an English request with one stray "karo" stays English.
 */
export function detectLang(text: string): Lang {
  const dev = text.match(new RegExp(DEVANAGARI.source, 'gu'))?.length ?? 0
  if (dev >= 3) return 'hi'
  const w = words(text)
  if (w.length === 0) return 'en'
  let strong = 0
  let weak = 0
  for (const x of w) {
    if (STRONG_HI.has(x)) strong++
    else if (WEAK_HI.has(x)) weak++
  }
  const ratio = (strong + weak * 0.35) / w.length
  if (strong >= 3 && ratio >= 0.1) return 'hinglish'
  if (strong >= 2 && ratio >= 0.2) return 'hinglish'
  return 'en'
}

const d = (latin: string, dev: string) => new RegExp(`(?:\\b(?:${latin})\\b|${dev})`, 'gi')

export const HI_VAGUE: HiRule[] = [
  {
    re: d('jaldi|jald|turant|fatafat|fauran|foran', 'जल्दी|जल्द|तुरंत|फटाफट|फ़ौरन'),
    field: 'timeline',
    category: 'Wording',
    priority: 1,
    note: 'A deadline. "Jaldi" is not a date: it can mean tomorrow or next month.',
    question: (t) => `"${t}" kis tareekh tak chahiye? Date bata dijiye, aur bata dijiye ki date fixed hai ya flexible.`,
    why: (t) =>
      `"${t}" me koi date nahi hai. Isliye na plan ban sakta hai na price: kisi ke liye jaldi ka matlab kal hota hai, kisi ke liye agla mahina.`,
    rewrites: () => [
      'Final delivery <date> tak. Pehla draft <date> tak, taaki review ka time mile.',
      'Launch <event> par hai, to usse do din pehle live hona chahiye.',
      'Koi fixed date nahi. <month> tak ka target rakhte hain, scope fix hone par date pakki karenge.',
    ],
  },
  {
    re: d('kal', 'कल'),
    field: 'timeline',
    category: 'Wording',
    priority: 1,
    note: 'A date word with two meanings: yesterday and tomorrow.',
    question: (t) => `"${t}" se aapka matlab kis din hai? Exact date likh dijiye (jaise 14 December).`,
    why: (t) => `"${t}" ka matlab do cheez ho sakta hai, isliye date pakki nahi hoti. Exact date likhne se hi plan banta hai.`,
    rewrites: () => ['Delivery <date> tak chahiye.', 'Mera matlab <date> hai, <weekday> wala din.', 'Deadline <date> hai, usse pehle chahiye.'],
  },
  {
    re: d('parso|parson', 'परसों'),
    field: 'timeline',
    category: 'Wording',
    priority: 1,
    note: 'A relative day with two meanings, and no calendar date.',
    question: (t) => `"${t}" ka exact date kya hai? Kal-parso ke bajay date likh dijiye.`,
    why: (t) => `"${t}" do din aage-peeche ka ho sakta hai, aur usme koi calendar date nahi hoti.`,
    rewrites: () => ['<date> tak chahiye.', 'Do din me nahi, <date> tak kar dijiye.', 'Deadline <date> hai.'],
  },
  {
    re: d(
      'agle hafte|agley hafte|agle haftay|agle mahine|agle mahiney|is hafte|is mahine|ek hafte me|ek hafte mein|do din me|do din mein|teen din me|teen din mein|ek mahine me|ek mahine mein|kuch din me|kuch din mein',
      'अगले हफ्ते|अगले हफ़्ते|अगले महीने|इस हफ्ते|इस महीने|एक हफ्ते में|दो दिन में|तीन दिन में|एक महीने में|कुछ दिन में',
    ),
    field: 'timeline',
    category: 'Wording',
    priority: 2,
    note: 'A relative window, not a date. "Next week" covers seven different days.',
    question: (t) => `"${t}" me exact date kaun si hai? Week ya month ke bajay date bata dijiye.`,
    why: (t) => `"${t}" ek window hai, date nahi. Hafta ya mahina saat ya tees din ka hota hai, aur delivery usme kahin bhi ho sakti hai.`,
    rewrites: () => ['<date> tak deliver kar denge.', 'Week me <weekday> tak pehla version, <date> tak final.', 'Month ke andar nahi, <date> ko final chahiye.'],
  },
  {
    re: d('theek hai|thik hai|chalega|chal jayega|chal jaye|koi bhi|jo sahi lage|jo theek lage|aap decide kar lo|aap dekh lo|jaisa aapko lage', 'ठीक है|चलेगा|चल जाएगा|कोई भी|जो सही लगे|जो ठीक लगे|आप डिसाइड कर लो|आप देख लो'),
    field: 'style',
    category: 'Wording',
    priority: 2,
    note: 'Approval, not a requirement. Nothing here says what "fine" looks like.',
    question: (t) => `"${t}" se aap kis cheez par agree kar rahe hain? Ek example ya do colours/do sites bata dijiye.`,
    why: (t) => `"${t}" approval hai, requirement nahi. Isse pata nahi chalta ki kya banega, aur review me "yeh nahi chahiye tha" ho sakta hai.`,
    rewrites: () => [
      'Design <site> jaisa rakhein, rang <colour> aur <colour>, ek hi font.',
      'Pehla draft dekh kar haan ya na keh denge, uske baad sirf <number> badlav.',
      'Mujhe yeh pasand hai: <example>. Isse alag: <example>.',
    ],
  },
  {
    re: d('achha|accha|acha|achhi|acchi|badhiya|mast|shandar|sundar', 'अच्छा|अच्छी|बढ़िया|मस्त|शानदार|सुंदर'),
    field: 'style',
    category: 'Wording',
    priority: 2,
    note: 'A taste word. Two people read it two ways, and the argument shows up at the first review.',
    question: (t) => `"${t}" ka matlab har kisi ke liye alag hota hai. Do site ya app bhej dijiye jo aapko pasand hain, aur ek jo pasand nahi.`,
    why: (t) => `"${t}" taste ka word hai. Isse pata nahi chalta ki rang, font ya layout kaisa chahiye, aur do log ise do tarah se padhte hain.`,
    rewrites: () => [
      'Design <site> aur <site> jaisa, <site> jaisa nahi.',
      'Do rang: <colour> aur <colour>. Ek font. Koi animation nahi.',
      'Hamare logo aur brand colours se match karein, <site> jitna simple rakhein.',
    ],
  },
  {
    re: d('thoda|thode|thodi|kuch|kuchh|kam se kam|thoda sa', 'थोड़ा|थोड़े|थोड़ी|कुछ|कम से कम'),
    field: 'scope',
    category: 'Wording',
    priority: 1,
    note: 'A count that was never counted. The size of the work depends on it.',
    question: (t) => `"${t}" me kitna exactly? Number bata dijiye, ya list bhej dijiye.`,
    why: (t) => `"${t}" me koi number nahi hai, aur kaam ka size usi number par depend karta hai.`,
    rewrites: () => ['Exactly <number> page aur <number> feature.', 'Kam se kam <number>, zyada se zyada <number>.', 'Pehle <number> chahiye, baaki baad me.'],
  },
  {
    re: d('bahut|bahot|zyada|jyada|bahut saare|bahut sare|bahut saari', 'बहुत|ज़्यादा|ज्यादा|बहुत सारे'),
    field: 'scope',
    category: 'Wording',
    priority: 2,
    note: 'A size with no number behind it.',
    question: (t) => `"${t}" kis hisaab se? Number me bata dijiye (kitne page, kitne item, kitne user).`,
    why: (t) => `"${t}" kis cheez se compare karta hai, yeh nahi batata. Number ke bina scope tay nahi hota.`,
    rewrites: () => ['<number> page, <number> item.', '<number> user roz, busy day par <number>.', 'Around <number> screen, jaise sketch me hai.'],
  },
  {
    re: d('sab kuch|sabkuch|poora|pura|poori|puri|sab', 'सब कुछ|सबकुछ|पूरा|पूरी|सब'),
    field: 'scope',
    category: 'Wording',
    priority: 1,
    note: 'Where the scope ends. "Everything" has no edge.',
    question: (t) => `"${t}" me kaun kaun si cheezein chahiye? List bana dijiye: kya andar hai, kya bahar.`,
    why: (t) => `"${t}" ka koi end nahi hota. Baad me kuch bhi "yeh to sab kuch me tha" kaha ja sakta hai.`,
    rewrites: () => ['Inme se yeh <number> cheezein chahiye: <list>. Baaki nahi.', 'Version one me <list>. Version two <month> me.', 'Done ka matlab: <condition 1>, <condition 2>.'],
  },
  {
    re: d('jaisa|jaise|jese|same to same|bilkul waisa', 'जैसा|जैसे|बिल्कुल वैसा'),
    field: 'scope',
    category: 'Wording',
    priority: 2,
    note: 'A reference to something else, without saying which part to copy.',
    question: (t) => `"${t}" me kis cheez ko copy karna hai: layout, colours, features ya flow? Ek example bhej dijiye.`,
    why: (t) => `"${t}" kisi doosre product ki taraf ishara karta hai, par yeh nahi batata ki usme se kya lena hai. Poora copy karna kaam nahi hai, aur aadha copy karna disagreement hai.`,
    rewrites: () => ['<site> jaisa layout, par features yeh: <list>.', '<site> sirf style ke liye. Kaam wahi jo list me hai.', 'Example: <link>. Isme se <part> chahiye.'],
  },
  {
    re: d('manage kar lena|manage kar lenge|dekh lena|dekh lenge|sambhal lena|sambhal lenge|karwa lena|aap kar dena', 'मैनेज कर लेना|देख लेना|देख लेंगे|संभाल लेना|करवा लेना'),
    field: 'done',
    category: 'Responsibility',
    priority: 1,
    note: 'Work handed over without saying who does it or when it counts as done.',
    question: (t) => `"${t}" me kaam kaun karega, aur kab done mana jayega? Ek line me likh dijiye.`,
    why: (t) => `"${t}" me kaam kisi ko diya nahi gaya, sirf chhoda gaya hai. Isse pata nahi chalta ki kaam kaun karega aur kab khatam hoga.`,
    rewrites: () => ['Yeh kaam main karunga, aur <date> tak done hoga.', 'Yeh hissa aap karenge: <list>. Baaki main.', 'Done tab jab <condition>.'],
  },
  {
    re: d('paisa|paise|kharcha|kharch|rate kya|kam paise|paisa kam', 'पैसा|पैसे|खर्च|कम पैसे'),
    field: 'budget',
    category: 'Budget',
    priority: 1,
    note: 'Money is mentioned without a figure. Nothing can be quoted against it.',
    question: (t) => `"${t}" ki baat ho rahi hai, par number nahi hai. Budget ya budget ka range bata dijiye.`,
    why: (t) => `"${t}" me rakam nahi hai. Number ke bina price tay nahi hoti, aur baad me "itna mehenga nahi socha tha" hota hai.`,
    rewrites: () => ['Budget <amount>, isme <what is included> shamil hai.', 'Range <low> se <high>. Har range me kya milega, bata dijiye.', 'Version one ke liye <amount>, aage ke changes alag.'],
  },
  {
    re: d('baad me|baad mein|phir dekhenge|baad me dekhenge|abhi ke liye|filhaal|filhal', 'बाद में|फिर देखेंगे|अभी के लिए|फिलहाल'),
    field: 'scope',
    category: 'Wording',
    priority: 2,
    note: 'Work moved to a later that was never scheduled.',
    question: (t) => `"${t}" me kya pehle chahiye aur kya baad me? Pehle delivery ki list bana dijiye.`,
    why: (t) => `"${t}" se pata nahi chalta ki pehle kya banega. Jo baad me chhod diya jata hai, wo kabhi schedule nahi hota.`,
    rewrites: () => ['Version one <date> tak, isme <list>. Version two baad me, alag quote.', 'Pehle <list>. Baaki abhi scope me nahi hai.', 'Launch ke liye <list> chahiye. Yeh ruk sakte hain: <list>.'],
  },
]

export const HI_HEDGE: HiRule = {
  re: d('shayad|shayaad|lagta hai|lag raha hai|ho sakta hai|dekhte hain|dekhte hai|pata nahi|confirm nahi|pakka nahi', 'शायद|लगता है|हो सकता है|देखते हैं|पता नहीं|कन्फर्म नहीं|पक्का नहीं'),
  field: 'scope',
  category: 'Wording',
  priority: 2,
  note: 'Hedged. It is not clear whether this is a requirement or only an idea.',
  question: (t) => `"${t}" - yeh zaroori hai ya sirf soch rahe hain? Confirm kar dijiye.`,
  why: (t) => `"${t}" me shabd "shayad" wala hai. Isse pata nahi chalta ki yeh requirement hai ya sirf idea, aur dono ka price alag hota hai.`,
  rewrites: (t) => [`Zaroori: ${t.replace(/\b(shayad|shayaad|lagta hai|ho sakta hai)\b/gi, '').trim()}.`, `Optional, time bache to: ${t}.`, `Version one me nahi chahiye: ${t}.`],
}

/** A money figure anywhere in the text, which means the budget was actually stated. */
const HAS_AMOUNT = /(?:₹|rs\.?\s*\d|inr\s*\d|\d{1,3}(?:,\d{2,3})+\b|\b\d{3,}\b)/i

function clampEnd(text: string, start: number, end: number): number {
  // never cut a quote in the middle of a word
  let e = end
  if (e < text.length && /[\p{L}\p{N}]/u.test(text[e]) && /[\p{L}\p{N}]/u.test(text[e - 1])) {
    while (e > start && /[\p{L}\p{N}]/u.test(text[e - 1])) e--
    while (e > start && /[\s,;:-]/.test(text[e - 1])) e--
    if (e > start) return e
  }
  return end
}

/**
 * Points found by the Hindi and Hinglish lexicon. Same shape as every other detector: a span in the
 * original text, which is then verified against that text like any other quote.
 */
export function hiRaws(text: string): Raw[] {
  const out: Raw[] = []
  const moneyStated = HAS_AMOUNT.test(text)
  for (const rule of HI_VAGUE) {
    const re = new RegExp(rule.re.source, rule.re.flags)
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
      if (m[0].length === 0) {
        re.lastIndex++
        continue
      }
      // "paisa" with a figure beside it is a stated budget, not a vague one
      if (rule.field === 'budget' && moneyStated) continue
      if (!devBoundaryOk(text, m.index, m.index + m[0].length)) continue
      const term = m[0].trim()
      out.push({
        label: 'unclear',
        category: rule.category,
        field: rule.field,
        title: `Vague: "${term}"`,
        start: m.index,
        end: clampEnd(text, m.index, m.index + m[0].length),
        note: rule.note,
        priority: rule.priority,
        question: rule.question(term),
      })
    }
  }
  const hre = new RegExp(HI_HEDGE.re.source, HI_HEDGE.re.flags)
  let hm: RegExpExecArray | null
  while ((hm = hre.exec(text))) {
    if (!devBoundaryOk(text, hm.index, hm.index + hm[0].length)) continue
    const rest = text.slice(hm.index + hm[0].length)
    const clause = /^[^.,;!?\n।]{0,48}/.exec(rest)?.[0] ?? ''
    const end = clampEnd(text, hm.index, hm.index + hm[0].length + clause.replace(/\s+$/, '').length)
    const quote = text.slice(hm.index, end)
    out.push({
      label: 'unclear',
      category: 'Wording',
      field: HI_HEDGE.field,
      title: `Hedged: "${quote.trim()}"`,
      start: hm.index,
      end,
      note: HI_HEDGE.note,
      priority: HI_HEDGE.priority,
      question: HI_HEDGE.question(quote.trim()),
    })
  }
  return out
}

/** The Hinglish explanation for a quote, or null when the quote is not a Hindi or Hinglish term. */
export function hiExplain(quote: string): { why: string; rewrites: string[] } | null {
  const q = quote.trim()
  if (!q) return null
  for (const rule of [...HI_VAGUE, HI_HEDGE]) {
    const re = new RegExp(rule.re.source, rule.re.flags.replace('g', ''))
    const m = re.exec(q)
    if (m) return { why: rule.why(m[0].trim()), rewrites: rule.rewrites(m[0].trim()) }
  }
  return null
}

export const LANG_NAME: Record<Lang, string> = {
  en: 'English',
  hi: 'Hindi',
  hinglish: 'Hinglish',
}

export const HI_SAMPLES: { name: string; text: string }[] = [
  {
    name: 'Hindi request',
    text: 'नमस्ते, मुझे अपनी बेकरी के लिए एक अच्छी वेबसाइट चाहिए, जल्दी बन जाए तो अच्छा है। कुछ पेज हों और ऑर्डर लेने का तरीका भी हो। डिज़ाइन ज़्यादा भारी न हो, आप देख लेना जैसा ठीक लगे। पैसे की कोई दिक्कत नहीं है।',
  },
  {
    name: 'Hinglish request',
    text: 'Hi, mujhe apne gym ke liye ek app banwana hai. Members class book kar sakein aur attendance dekh sakein. Jaldi chahiye, agle hafte tak. Flutter me banana, pehle Android. Budget ka kuch fix nahi hai, aap bata do. Logo aur timetable main de dunga. Achha aur simple hona chahiye, jaise Cult.fit.',
  },
]

/* ---------- Hindi deliverables ---------- */

const DEV_CHAR = /[\u0900-\u097F]/

/**
 * Devanagari has no word boundaries in a JavaScript regex, so a plain alternation would find "मस्त"
 * inside "नमस्ते". A match only counts when the characters either side are not Devanagari.
 */
export function devBoundaryOk(text: string, start: number, end: number): boolean {
  if (!DEV_CHAR.test(text.slice(start, end))) return true
  const before = start > 0 ? text[start - 1] : ''
  const after = end < text.length ? text[end] : ''
  if (before && DEV_CHAR.test(before)) return false
  if (after && DEV_CHAR.test(after)) return false
  return true
}

interface HiDeliverable {
  re: RegExp
  type: 'website' | 'store' | 'app' | 'design' | 'video' | 'document'
  name: string
}

const HI_DELIVERABLES: HiDeliverable[] = [
  { re: /वेब\s?साइट|वेबसाइट|वेब\s?पेज|वेबपेज|साइट/gi, type: 'website', name: 'Website' },
  { re: /ई-?कॉमर्स|ऑनलाइन\s+स्टोर|ऑनलाइन\s+दुकान/gi, type: 'store', name: 'Online store' },
  { re: /मोबाइल\s+(?:ऐप|एप|ऐप्लिकेशन)|(?:ऐप|एप|ऐप्लिकेशन|एप्लिकेशन)/gi, type: 'app', name: 'App' },
  { re: /लोगो|लोगो\s+डिज़ाइन/gi, type: 'design', name: 'Logo' },
  { re: /डिज़ाइन|डिजाइन|पोस्टर|ब्रोशर|फ्लायर|बैनर/gi, type: 'design', name: 'Design work' },
  { re: /वीडियो|एनिमेशन|रील/gi, type: 'video', name: 'Video' },
  { re: /प्रेज़ेंटेशन|प्रेजेंटेशन|डेक|रिपोर्ट|डॉक्यूमेंट/gi, type: 'document', name: 'Document' },
]

/** A request for something, in Hindi: "चाहिए", "बनाना", "बनवाना", "डिज़ाइन". */
const HI_NEED = /चाहि|चाहिए|चाहिये|बना|बनवा|करवा|डिज़ाइन|डिजाइन|तैयार|करना/

/** The thing being asked for, in Devanagari, with the same evidence rules as the English detector. */
export function hiDeliverables(text: string): { raws: Raw[]; types: ('website' | 'store' | 'app' | 'design' | 'video' | 'document')[] } {
  const raws: Raw[] = []
  const types: ('website' | 'store' | 'app' | 'design' | 'video' | 'document')[] = []
  const seen = new Set<string>()
  for (const d of HI_DELIVERABLES) {
    const re = new RegExp(d.re.source, d.re.flags)
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
      if (m[0].length === 0) {
        re.lastIndex++
        continue
      }
      const start = m.index
      const end = m.index + m[0].length
      if (!devBoundaryOk(text, start, end)) continue
      if (raws.some((r) => start < r.end && end > r.start)) continue
      const near = text.slice(Math.max(0, start - 40), end + 40)
      if (!HI_NEED.test(near)) continue
      if (seen.has(d.name)) continue
      seen.add(d.name)
      raws.push({
        label: 'confirmed',
        category: 'Deliverable',
        field: 'project',
        title: `Deliverable: ${d.name}`,
        start,
        end,
        note: 'The request names this thing to be made.',
        priority: 1,
        question: '',
      })
      types.push(d.type)
    }
  }
  return { raws, types }
}
