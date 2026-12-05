import { analyse, sanitize, buildSegments, buildBrief, buildQuestions, buildChecklist } from './engine'
import { test, expect } from 'vitest'
const seeds = ['Build a modern website quickly','Rs 80,000 budget, launch by 15 January. iOS later.','We need 5 pages. Actually 8 pages.','<script>alert(1)</script> website','\u0000\u202e weird ₹5,00,000 app','a'.repeat(20000),'website '.repeat(3000),'!!!???...','','   \n\n  ','Budget $1,500–$2,000 or maybe $3k; deadline ASAP/next week; Android+iOS & web']
function rnd(s:number){return()=> (s=(s*1664525+1013904223)>>>0)/2**32}
test('no crash, quotes verified, segments cover text', () => {
  const words = 'website app logo video deck budget Rs 5k ₹ $ 20 pages by Friday 15 Jan ASAP modern simple scalable fast maybe around about iOS Android Flutter React WordPress Shopify Stripe login admin dashboard reports hindi english I will provide you will design hosting domain GoDaddy approve revisions 2 rounds , . ; - \n'.split(' ')
  const r = rnd(7); const t0=Date.now()
  for (let n=0;n<400;n++){
    const k = Math.floor(r()*60); let t=''; for(let i=0;i<k;i++) t+=words[Math.floor(r()*words.length)]+(r()<.2?'':' ')
    seeds.push(t)
  }
  for (const s of seeds){
    const a = analyse(s); const clean = sanitize(s)
    for (const i of a.items) if (i.quote!==null) { expect(clean.slice(i.start,i.end)).toBe(i.quote); expect(i.end).toBeGreaterThan(i.start) }
    const seg = buildSegments(clean, a.items)
    expect(seg.map(x=>x.text).join('')).toBe(clean)
    buildBrief(a.items,a.type,clean); buildQuestions(a.items); buildChecklist(a.items,a.type)
    expect(new Set(a.items.map(i=>i.id)).size).toBe(a.items.length)
  }
  console.log('ms', Date.now()-t0, 'cases', seeds.length)
}, 60000)
