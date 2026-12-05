import { describe, expect, it } from 'vitest'
import { analyse, buildBrief, buildChecklist, buildQuestions, questionList, SAMPLES, VAGUE } from './engine'
import { explain, REWRITE_RULE_COUNT } from './explain'
import { applyReply, buildMarkdown, buildQuestionnaireHtml, fileSafe, parseReply, REPLY_HEADER, signature } from './exporter'
import { KEY, MAX_VERSIONS, defaultName, diffVersions, loadProjects, persist, removeProject, removeVersion, saveVersion, tally } from './store'
import type { KV, Version } from './store'

class Mem implements KV {
  d = new Map<string, string>()
  getItem(k: string) { return this.d.get(k) ?? null }
  setItem(k: string, v: string) { this.d.set(k, v) }
}

const base = (text: string) => {
  const a = analyse(text)
  return { request: text, type: a.type, items: a.items, briefEdit: null, questionsEdit: null }
}

describe('vague-term explanations', () => {
  it('has one rewrite entry for every vague rule', () => {
    expect(REWRITE_RULE_COUNT).toBe(VAGUE.length)
  })
  it('explains every unclear wording in every sample, with usable rewrites', () => {
    for (const s of SAMPLES) {
      for (const i of analyse(s.text).items.filter((x) => x.category === 'Wording')) {
        const e = explain(i)
        expect(e, `${s.name}: ${i.title}`).not.toBeNull()
        expect(e!.why.length).toBeGreaterThan(20)
        expect(e!.rewrites.length).toBeGreaterThanOrEqual(2)
        expect(e!.rewrites.length).toBeLessThanOrEqual(3)
      }
    }
  })
  it('quotes the client term in the explanation and never explains a confirmed point', () => {
    const a = analyse('Build a modern website quickly')
    const quickly = a.items.find((i) => i.quote === 'quickly')!
    expect(explain(quickly)!.why).toContain('"quickly"')
    expect(explain(quickly)!.rewrites.join(' ')).toMatch(/<date>/)
    const site = a.items.find((i) => i.label === 'confirmed')!
    expect(explain(site)).toBeNull()
  })
  it('explains hedges and gives required, optional and later rewrites', () => {
    const a = analyse('We want a blog, maybe a shop section')
    const h = a.items.find((i) => i.title.startsWith('Hedged'))!
    const e = explain(h)!
    expect(e.rewrites[0]).toMatch(/^Required:/)
    expect(e.rewrites[1]).toMatch(/^Optional/)
  })
})

describe('question list', () => {
  it('matches the message text and settles merged points together', () => {
    const a = analyse('We need a modern, sleek, premium website')
    const list = questionList(a.items)
    const text = buildQuestions(a.items)
    list.forEach((l, n) => expect(text).toContain(`${n + 1}. ${l.q}`))
    const style = list.find((l) => l.q.startsWith('You used'))
    expect(style!.ids.length).toBeGreaterThan(1)
  })
})

describe('saved projects', () => {
  it('saves a project, adds versions to it, and reads them back', () => {
    const kv = new Mem()
    const t0 = 1_700_000_000_000
    let r = saveVersion([], null, '', base('Build a modern website quickly'), t0)
    expect(r.projects).toHaveLength(1)
    expect(r.projects[0].name).toBe('Build a modern website quickly')
    r = saveVersion(r.projects, r.projectId, 'Bakery site', base('Build a modern website quickly'), t0 + 1000)
    expect(r.projects).toHaveLength(1)
    expect(r.projects[0].versions).toHaveLength(2)
    expect(r.projects[0].name).toBe('Bakery site')
    expect(persist(kv, r.projects)).toBe(true)
    const back = loadProjects(kv)
    expect(back[0].versions[1].items.length).toBe(r.projects[0].versions[1].items.length)
  })
  it('keeps only the newest versions past the limit', () => {
    let r = saveVersion([], null, 'p', base('A website'), 1)
    for (let n = 0; n < MAX_VERSIONS + 5; n++) r = saveVersion(r.projects, r.projectId, 'p', base('A website'), 2 + n)
    expect(r.projects[0].versions).toHaveLength(MAX_VERSIONS)
  })
  it('survives damaged or hostile storage', () => {
    const kv = new Mem()
    for (const bad of ['not json', '{}', '[1,2,3]', '[{"id":"x","name":"n","versions":"no"}]', '[{"id":1}]', 'null']) {
      kv.setItem(KEY, bad)
      expect(loadProjects(kv)).toEqual([])
    }
    const broken: KV = { getItem() { throw new Error('denied') }, setItem() { throw new Error('quota') } }
    expect(loadProjects(broken)).toEqual([])
    expect(persist(broken, [])).toBe(false)
    expect(loadProjects(null)).toEqual([])
    expect(persist(null, [])).toBe(false)
  })
  it('drops a version with a malformed point instead of loading it', () => {
    const kv = new Mem()
    const r = saveVersion([], null, 'p', base('A website'), 1)
    const raw = JSON.parse(JSON.stringify(r.projects))
    raw[0].versions[0].items[0].label = '<img src=x onerror=alert(1)>'
    kv.setItem(KEY, JSON.stringify(raw))
    expect(loadProjects(kv)).toEqual([])
  })
  it('removes projects and versions, and a project with no versions disappears', () => {
    let r = saveVersion([], null, 'a', base('A website'), 1)
    r = saveVersion(r.projects, r.projectId, 'a', base('A website'), 2)
    const only = saveVersion(r.projects, null, 'b', base('An app'), 3)
    const vid = only.projects.find((p) => p.name === 'a')!.versions[0].id
    const pid = only.projects.find((p) => p.name === 'a')!.id
    expect(removeVersion(only.projects, pid, vid).find((p) => p.id === pid)!.versions).toHaveLength(1)
    expect(removeProject(only.projects, pid)).toHaveLength(1)
    const solo = saveVersion([], null, 'c', base('A website'), 1)
    expect(removeVersion(solo.projects, solo.projects[0].id, solo.projects[0].versions[0].id)).toEqual([])
  })
  it('names a project from the first line', () => {
    expect(defaultName('')).toBe('Untitled request')
    expect(defaultName('x'.repeat(100)).length).toBeLessThanOrEqual(48)
  })
})

describe('change log between versions', () => {
  const text = 'Build a modern website quickly'
  const mk = (): Version => ({ id: 'a', at: 1, ...base(text) })
  it('reports a missing point that became confirmed, with the client answer', () => {
    const a = mk()
    const b: Version = { ...mk(), id: 'b', items: a.items.map((i) => (i.label === 'missing' && i.field === 'budget' ? { ...i, label: 'confirmed' as const, answer: '50,000 rupees' } : i)) }
    const log = diffVersions(a, b)
    expect(log.some((c) => c.kind === 'resolved' && /Missing to Confirmed/.test(c.text))).toBe(true)
    expect(tally(b).confirmed).toBe(tally(a).confirmed + 1)
  })
  it('reports added points, removed points and an edited request, and nothing when nothing moved', () => {
    const a = mk()
    expect(diffVersions(a, { ...a, id: 'b' })).toEqual([])
    const bigger = analyse(`${text}. Budget is 50,000 rupees. Deadline 20 December.`)
    const b: Version = { id: 'b', at: 2, request: `${text}. Budget is 50,000 rupees. Deadline 20 December.`, type: bigger.type, items: bigger.items, briefEdit: null, questionsEdit: null }
    const log = diffVersions(a, b)
    expect(log.some((c) => c.kind === 'request')).toBe(true)
    expect(log.some((c) => c.kind === 'added' || c.kind === 'resolved')).toBe(true)
    expect(diffVersions(b, a).some((c) => c.kind === 'removed' || c.kind === 'reopened')).toBe(true)
  })
})

describe('markdown export', () => {
  it('contains the brief, checklist, questions, every quote and the original request', () => {
    const text = SAMPLES[0].text
    const a = analyse(text)
    const md = buildMarkdown({
      name: 'Sample', type: a.type, request: text, items: a.items,
      brief: buildBrief(a.items, a.type, text), checklist: buildChecklist(a.items, a.type), ticked: new Set(), questions: buildQuestions(a.items),
    })
    expect(md.startsWith('# Sample')).toBe(true)
    for (const h of ['## Draft brief', '## Deliverables checklist', '## Questions for the client', '## Original request']) expect(md).toContain(h)
    for (const i of a.items) if (i.quote) expect(md).toContain(i.quote.trim().replace(/\s+/g, ' '))
  })
  it('does not let text in the request close its own code fence', () => {
    const text = 'Build a website ``` ## injected heading'
    const a = analyse(text)
    const md = buildMarkdown({ name: 'x', type: a.type, request: text, items: a.items, brief: buildBrief(a.items, a.type, text), checklist: [], ticked: new Set(), questions: buildQuestions(a.items) })
    expect(md).toContain('~~~~')
  })
  it('makes safe file names', () => {
    expect(fileSafe('../../etc/passwd')).toBe('etc-passwd')
    expect(fileSafe('')).toBe('brief')
    expect(fileSafe('Bakery & Café!')).toBe('bakery-caf')
  })
})

describe('client questionnaire', () => {
  const hostile = 'Build a modern <script>alert(1)</script> website "quickly" & fast'
  const a = analyse(hostile)
  const html = buildQuestionnaireHtml('<img src=x onerror=alert(2)>', questionList(a.items), signature(hostile, a.items))
  it('escapes everything that came from the request', () => {
    expect(html).not.toContain('<img src=x')
    expect(html).not.toMatch(/<script>alert/)
    expect(html).toContain('&lt;img src=x')
  })
  it('is self-contained and locked down', () => {
    expect(html).toContain("default-src 'none'")
    expect(html).not.toMatch(/https?:\/\//)
    expect(html).not.toMatch(/<form/)
    expect(html).not.toMatch(/<link|<iframe|<img/)
  })
  it('carries one answer box per question', () => {
    expect((html.match(/<textarea id="a\d+"/g) ?? []).length).toBe(questionList(a.items).length)
  })
  it('has script that is valid JavaScript', () => {
    const js = /<script>([\s\S]*)<\/script>/.exec(html)![1]
    expect(() => new Function(js)).not.toThrow()
  })
})

describe('reading the client reply back', () => {
  const H = `${REPLY_HEADER} 0123abcd`
  const text = 'Build a modern website quickly'
  const a = analyse(text)
  const open = a.items.filter((i) => i.label !== 'confirmed')
  it('parses the block, fills open points and confirms them', () => {
    const block = [H, `#${open[0].id}: Like zomato.com`, `#${open[1].id}:   20 December  `].join('\n')
    const answers = parseReply(block)!.answers
    expect(answers).toHaveLength(2)
    const r = applyReply(a.items, answers)
    expect(r.applied).toBe(2)
    const first = r.items.find((i) => i.id === open[0].id)!
    expect(first.label).toBe('confirmed')
    expect(first.answer).toBe('Like zomato.com')
  })
  it('ignores text without the header, unknown ids, empty answers and already confirmed points', () => {
    expect(parseReply('#p1: hello')).toBeNull()
    expect(parseReply(`${REPLY_HEADER}\n#p1: hello`)).toBeNull()
    expect(parseReply(`${H}\n#p9999: nothing here\n#p1:`)!.answers).toHaveLength(1)
    const confirmed = a.items.find((i) => i.label === 'confirmed')!
    const r = applyReply(a.items, [{ id: confirmed.id, answer: 'changed' }, { id: 'p9999', answer: 'x' }])
    expect(r.applied).toBe(0)
    expect(r.items.find((i) => i.id === confirmed.id)!.answer).toBeUndefined()
  })
  it('caps answer length and keeps markup as plain text', () => {
    const long = 'x'.repeat(2000)
    const [ans] = parseReply(`${H}\n#p1: <b>${long}`)!.answers
    expect(ans.answer.length).toBeLessThanOrEqual(400)
    expect(ans.answer.startsWith('<b>')).toBe(true)
  })
  it('the signature changes with the request or the points, not with answers', () => {
    const sig = signature(text, a.items)
    expect(signature(text, a.items.map((i) => ({ ...i, label: 'confirmed' as const, answer: 'x' })))).toBe(sig)
    expect(signature(`${text} please`, a.items)).not.toBe(sig)
    expect(signature(text, a.items.slice(1))).not.toBe(sig)
  })
  it('the questionnaire script emits the same header the app expects', () => {
    const sig = signature(text, a.items)
    const html = buildQuestionnaireHtml('x', questionList(a.items), sig)
    expect(html).toContain(`${REPLY_HEADER} ${sig}`)
  })
  it('round-trips with the script format', () => {
    const lines = questionList(a.items)
    const sig = signature(text, a.items)
    const block = [`${REPLY_HEADER} ${sig}`, ...lines.flatMap((l) => l.ids.map((id) => `#${id}: answer for ${id}`))].join('\n')
    const parsed = parseReply(block)!
    expect(parsed.sig).toBe(sig)
    const r = applyReply(a.items, parsed.answers)
    expect(r.items.filter((i) => i.label !== 'confirmed')).toHaveLength(0)
  })
})
