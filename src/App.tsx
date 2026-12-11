import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  MAX_CHARS,
  SAMPLES,
  analyse,
  buildBrief,
  buildChecklist,
  buildQuestions,
  buildSegments,
  sanitize,
} from './engine'
import { explain } from './explain'
import { applyReply, buildMarkdown, buildQuestionnaireHtml, fileSafe, parseReply, questionnaireLines, signature } from './exporter'
import { changeNote, scopeGuard } from './scope'
import type { ScopeFinding } from './scope'
import { CURRENCIES, DEFAULT_SETTINGS, computeEstimate, estimateMarkdown, formatHours, formatMoney } from './estimate'
import type { Currency, EstSettings } from './estimate'
import { THREAD_MAX, analyseThread, threadSummary } from './thread'
import type { ThreadResult } from './thread'
import { clearCurrent, loadCurrent, saveCurrent } from './autosave'
import { HI_SAMPLES, LANG_NAME, detectLang } from './hindi'
import Saved from './Saved'
import { defaultName, loadProjects, persist, removeProject, removeVersion, saveVersion } from './store'
import type { KV, Project, Version } from './store'
import type { Item, Label, ProjectType } from './types'

const LABEL_NAME: Record<Label, string> = { confirmed: 'Confirmed', unclear: 'Unclear', missing: 'Missing' }
const TYPE_NAME: Record<ProjectType, string> = {
  website: 'Website',
  store: 'Online store',
  app: 'App or software',
  design: 'Design work',
  video: 'Video',
  document: 'Document or copy',
  other: 'Project',
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }
}

function storage(): KV | null {
  try {
    const ls = window.localStorage
    ls.getItem('briefready.probe')
    return ls
  } catch {
    return null
  }
}

function download(name: string, mime: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export default function App() {
  // Whatever was on screen last time, restored from this browser before the first render.
  const kv = useMemo(() => storage(), [])
  const restored = useMemo(() => loadCurrent(kv), [kv])
  const [draft, setDraft] = useState('')
  const [request, setRequest] = useState<string | null>(restored?.request ?? null)
  const [items, setItems] = useState<Item[]>(restored?.items ?? [])
  const [type, setType] = useState<ProjectType>(restored?.type ?? 'other')
  const [active, setActive] = useState<string | null>(null)
  const [filter, setFilter] = useState<Label | 'all'>('all')
  const [briefEdit, setBriefEdit] = useState<string | null>(restored?.briefEdit ?? null)
  const [questionsEdit, setQuestionsEdit] = useState<string | null>(restored?.questionsEdit ?? null)
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(restored?.ticked ?? []))
  const [toast, setToast] = useState('')
  const [projects, setProjects] = useState<Project[]>(() => loadProjects(storage()))
  const [projectId, setProjectId] = useState<string | null>(restored?.projectId ?? null)
  const [projectName, setProjectName] = useState(restored?.projectName ?? '')
  const [savedOpen, setSavedOpen] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [laterText, setLaterText] = useState('')
  const [findings, setFindings] = useState<ScopeFinding[] | null>(null)
  const [noteEdit, setNoteEdit] = useState<string | null>(null)
  const [est, setEst] = useState<EstSettings>(restored?.estimate ?? DEFAULT_SETTINGS)
  const [hours, setHours] = useState<Record<string, string>>(restored?.hours ?? {})
  const [threadText, setThreadText] = useState(restored?.threadText ?? '')
  const [thread, setThread] = useState<ThreadResult | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  const resultsRef = useRef<HTMLDivElement>(null)

  const say = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2200)
  }, [])

  const review = useCallback(
    (raw: string) => {
      const text = sanitize(raw)
      if (!text.trim()) {
        say('Paste a request first.')
        return
      }
      const a = analyse(text)
      setRequest(text)
      setItems(a.items)
      setType(a.type)
      setActive(null)
      setFilter('all')
      setBriefEdit(null)
      setQuestionsEdit(null)
      setTicked(new Set())
      setFindings(null)
      setLaterText('')
      setHours({})
      setThread(null)
      setThreadText('')
      if (raw.length > MAX_CHARS) say(`Only the first ${MAX_CHARS.toLocaleString()} characters were reviewed`)
      window.requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' }))
    },
    [say],
  )

  const counts = useMemo(() => {
    const c = { confirmed: 0, unclear: 0, missing: 0 }
    for (const i of items) c[i.label]++
    return c
  }, [items])

  const generatedBrief = useMemo(() => (request ? buildBrief(items, type, request) : ''), [items, type, request])
  const generatedQuestions = useMemo(() => buildQuestions(items), [items])
  const checklist = useMemo(() => buildChecklist(items, type), [items, type])
  const segments = useMemo(() => (request ? buildSegments(request, items) : []), [request, items])
  const lang = useMemo(() => (request ? detectLang(request) : 'en'), [request])
  const estimate = useMemo(() => computeEstimate(checklist, est, hours), [checklist, est, hours])

  // Keep the work in this browser, so a refresh does not lose it. Deliberately short: one timer, no writes per keystroke.
  useEffect(() => {
    const t = window.setTimeout(() => {
      saveCurrent(kv, {
        request,
        type,
        items,
        briefEdit,
        questionsEdit,
        ticked: [...ticked],
        projectId,
        projectName,
        estimate: est,
        hours,
        threadText,
      })
    }, 250)
    return () => window.clearTimeout(t)
  }, [kv, request, type, items, briefEdit, questionsEdit, ticked, projectId, projectName, est, hours, threadText])

  const readThread = () => {
    if (!threadText.trim()) {
      say('Paste the thread first')
      return
    }
    setThread(analyseThread(threadText))
  }
  const setHoursFor = (id: string, v: string) => setHours((prev) => ({ ...prev, [id]: v }))

  const updateItem = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id))
    setActive((a) => (a === id ? null : a))
  }

  const nameNow = projectName.trim() || defaultName(request ?? '')

  const saveNow = () => {
    if (request === null) return
    const r = saveVersion(projects, projectId, nameNow, { request, type, items, briefEdit, questionsEdit })
    if (!persist(kv, r.projects)) {
      say('Could not save here. Use Download instead.')
      return
    }
    setProjects(r.projects)
    setProjectId(r.projectId)
    setProjectName(r.projects.find((p) => p.id === r.projectId)?.name ?? nameNow)
    const n = r.projects.find((p) => p.id === r.projectId)?.versions.length ?? 1
    say(`Saved as version ${n}`)
  }

  const openVersion = (p: Project, v: Version) => {
    setRequest(v.request)
    setItems(v.items)
    setType(v.type)
    setBriefEdit(v.briefEdit)
    setQuestionsEdit(v.questionsEdit)
    setProjectId(p.id)
    setProjectName(p.name)
    setActive(null)
    setFilter('all')
    setTicked(new Set())
    setSavedOpen(false)
    setFindings(null)
    setLaterText('')
    window.requestAnimationFrame(() => window.scrollTo({ top: 0 }))
  }

  const deleteProject = (id: string) => {
    const next = removeProject(projects, id)
    persist(kv, next)
    setProjects(next)
    if (projectId === id) setProjectId(null)
  }
  const deleteVersion = (pid: string, vid: string) => {
    const next = removeVersion(projects, pid, vid)
    persist(kv, next)
    setProjects(next)
    if (!next.some((p) => p.id === pid) && projectId === pid) setProjectId(null)
  }

  const exportInput = () => ({
    name: nameNow, type, request: request ?? '', items, brief: briefText, checklist, ticked, questions: questionsText,
  })
  const downloadMarkdown = () => {
    const tail = `\n${estimateMarkdown(estimate, est)}${thread ? `\n## What changed across the thread\n\n${threadSummary(thread)}` : ''}`
    download(`${fileSafe(nameNow)}-brief.md`, 'text/markdown', buildMarkdown(exportInput()) + tail)
    say('Markdown downloaded')
  }
  const downloadQuestionnaire = () => {
    const lines = questionnaireLines(items)
    if (!lines.length) {
      say('Nothing is open, so there is nothing to ask')
      return
    }
    download(`${fileSafe(nameNow)}-questions.html`, 'text/html', buildQuestionnaireHtml(nameNow, lines, signature(request ?? '', items)))
    say('Questionnaire downloaded. Send the file to your client.')
  }
  const importReply = () => {
    const parsed = parseReply(replyText)
    if (!parsed || !parsed.answers.length) {
      say('No answers found. Paste the whole block, starting with BRIEFREADY REPLY.')
      return
    }
    if (parsed.sig !== signature(request ?? '', items)) {
      say('This reply was written for a different version of the request, so it was not applied.')
      return
    }
    const r = applyReply(items, parsed.answers)
    if (!r.applied) {
      say('Every point in that reply is already confirmed.')
      return
    }
    setItems(r.items)
    setReplyText('')
    say(`${r.applied} point${r.applied === 1 ? '' : 's'} confirmed from the client's reply`)
  }

  const compareLater = () => {
    const t = sanitize(laterText)
    if (!t.trim()) return
    setFindings(scopeGuard(items, t))
    setNoteEdit(null)
  }
  const generatedNote = useMemo(() => (findings ? changeNote(findings) : ''), [findings])
  const noteText = noteEdit ?? generatedNote

  const select = (id: string, from: 'text' | 'card') => {
    setActive(id)
    const sel = from === 'text' ? `[data-card="${id}"]` : `[data-mark~="${id}"]`
    window.requestAnimationFrame(() => {
      const el = document.querySelector(sel)
      el?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    })
  }

  const visible = items.filter((i) => filter === 'all' || i.label === filter)
  const briefText = briefEdit ?? generatedBrief
  const questionsText = questionsEdit ?? generatedQuestions

  return (
    <div className="app">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="brand-name">BriefReady</span>
        </div>
        <p className="top-note">Paste a request. Get a brief. Send the questions.</p>
        <button className="ghost small top-saved" onClick={() => setSavedOpen((o) => !o)} aria-expanded={savedOpen}>
          Saved ({projects.length})
        </button>
      </header>
      <div className="ruler" aria-hidden="true" />

      <main id="main">
        {savedOpen && (
          <Saved projects={projects} currentId={projectId} available={kv !== null} onOpen={openVersion} onDeleteProject={deleteProject} onDeleteVersion={deleteVersion} onClose={() => setSavedOpen(false)} />
        )}
        {request === null ? (
          <Landing draft={draft} setDraft={setDraft} onReview={() => review(draft)} onSample={(t) => { setDraft(t); review(t) }} />
        ) : (
          <div ref={resultsRef} className="results">
            <div className="bar">
              <div className="bar-left">
                <p className="eyebrow">Reviewed as</p>
                <p className="bar-type">
                  {TYPE_NAME[type]}
                  {lang !== 'en' && <span className="lang-chip">{LANG_NAME[lang]} request</span>}
                </p>
              </div>
              <div className="filters" role="group" aria-label="Filter points by label">
                <button className={`chip ${filter === 'all' ? 'on' : ''}`} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
                  All <b>{items.length}</b>
                </button>
                {(['confirmed', 'unclear', 'missing'] as Label[]).map((l) => (
                  <button key={l} className={`chip ${l} ${filter === l ? 'on' : ''}`} aria-pressed={filter === l} onClick={() => setFilter(filter === l ? 'all' : l)}>
                    <span className="dot" aria-hidden="true" />
                    {LABEL_NAME[l]} <b>{counts[l]}</b>
                  </button>
                ))}
              </div>
              <nav className="jump" aria-label="Jump to outputs">
                <a href="#brief">Brief</a>
                <a href="#checklist">Checklist</a>
                <a href="#qs">Questions</a>
                <a href="#estimate">Estimate</a>
                <a href="#thread">Thread</a>
                <a href="#guard">Scope guard</a>
              </nav>
              <div className="bar-actions">
                <button className="primary small" onClick={saveNow}>
                  Save version
                </button>
                <button className="ghost" onClick={() => { setDraft(request); setRequest(null) }}>
                  Edit request
                </button>
                <button className="ghost" onClick={() => { setDraft(''); setRequest(null); setProjectId(null); setProjectName(''); setItems([]); setTicked(new Set()); setBriefEdit(null); setQuestionsEdit(null); setFindings(null); setHours({}); setThread(null); setThreadText(''); clearCurrent(kv) }}>
                  New request
                </button>
              </div>
            </div>

            <div className="namebar">
              <label htmlFor="pname">Project name</label>
              <input id="pname" type="text" maxLength={120} value={projectName} placeholder={defaultName(request)} onChange={(e) => setProjectName(e.target.value)} />
              {projectId && <span className="note">Saving adds a new version to this project.</span>}
            </div>
            <section className="review" aria-labelledby="h-review">
              <h2 id="h-review" className="sr-only">
                Review
              </h2>
              <article className="sheet original" aria-label="Original request">
                <header className="sheet-head">
                  <span className="num">01</span>
                  <h3>The request, word for word</h3>
                </header>
                <p className="hint">Tap a highlight to see why it is marked.</p>
                <div className="original-text" lang="en">
                  {segments.map((s, k) =>
                    s.ids.length ? (
                      <span
                        key={k}
                        role="button"
                        tabIndex={0}
                        data-mark={s.ids.join(' ')}
                        className={`mark ${s.tone} ${s.ids.includes(active ?? '') ? 'active' : ''}`}
                        style={{ ['--d' as string]: `${Math.min(k, 12) * 40}ms` }}
                        onClick={() => {
                          const i = s.ids.indexOf(active ?? '')
                          select(s.ids[(i + 1) % s.ids.length], 'text')
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            const i = s.ids.indexOf(active ?? '')
                            select(s.ids[(i + 1) % s.ids.length], 'text')
                          }
                        }}
                      >
                        {s.text}
                      </span>
                    ) : (
                      <span key={k}>{s.text}</span>
                    ),
                  )}
                </div>
                <footer className="legend" aria-label="Legend">
                  <span className="key confirmed">Confirmed: stated outright</span>
                  <span className="key unclear">Unclear: vague or hedged</span>
                  <span className="key missing">Missing: never mentioned</span>
                </footer>
              </article>

              <div className="findings">
                <header className="sheet-head">
                  <span className="num">02</span>
                  <h3>What the request settles, and what it does not</h3>
                </header>
                {items.length > 0 && items.every((i) => i.label === 'missing') && (
                  <p className="empty strong">
                    Nothing in this text states a deliverable, feature, date or budget. Every point below is a decision the client has not made.
                  </p>
                )}
                {visible.length === 0 ? (
                  <p className="empty">Nothing under this filter.</p>
                ) : (
                  <ul className="cards">
                    {visible.map((it) => (
                      <Card
                        key={it.id}
                        item={it}
                        active={active === it.id}
                        onSelect={() => select(it.id, 'card')}
                        onChange={(patch) => updateItem(it.id, patch)}
                        onRemove={() => removeItem(it.id)}
                      />
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section className="outputs" aria-label="Outputs">
              <article className="sheet out brief">
                <header className="sheet-head">
                  <span className="num">03</span>
                  <h3>Draft brief</h3>
                </header>
                <p className="hint">Built from confirmed points only. Edit anything. Answer a question above and it updates.</p>
                <label className="sr-only" htmlFor="brief">
                  Draft brief, editable
                </label>
                <textarea id="brief" className="paper mono" value={briefText} spellCheck={false} onChange={(e) => setBriefEdit(e.target.value)} rows={Math.min(40, Math.max(14, briefText.split("\n").length + 1))} />
                <div className="row">
                  <button className="primary" onClick={async () => say((await copyText(briefText)) ? 'Brief copied' : 'Copy failed, select the text and copy it')}>
                    Copy brief
                  </button>
                  {briefEdit !== null && (
                    <button className="ghost" onClick={() => setBriefEdit(null)}>
                      Rebuild from points
                    </button>
                  )}
                  {briefEdit !== null && <span className="note">You edited this text. Rebuilding discards your edits.</span>}
                </div>
              </article>

              <article className="sheet out checklist" id="checklist">
                <header className="sheet-head">
                  <span className="num">04</span>
                  <h3>Deliverables checklist</h3>
                </header>
                <p className="hint">Confirmed items only. Dashed lines are still to be confirmed.</p>
                <ul className="checks">
                  {checklist.map((c) => (
                    <li key={c.id} className={c.state}>
                      <label>
                        <input
                          type="checkbox"
                          disabled={c.state === 'tbc'}
                          checked={ticked.has(c.id)}
                          onChange={(e) =>
                            setTicked((prev) => {
                              const n = new Set(prev)
                              if (e.target.checked) n.add(c.id)
                              else n.delete(c.id)
                              return n
                            })
                          }
                        />
                        <span className="box" aria-hidden="true" />
                        <span className="text">{c.text}</span>
                      </label>
                    </li>
                  ))}
                  {checklist.length === 0 && <li className="tbc"><span className="text">Nothing is confirmed yet.</span></li>}
                </ul>
                <div className="row">
                  <button
                    className="ghost"
                    onClick={async () =>
                      say(
                        (await copyText(
                          checklist.map((c) => `${ticked.has(c.id) ? '[x]' : '[ ]'} ${c.text}`).join('\n') + '\n',
                        ))
                          ? 'Checklist copied'
                          : 'Copy failed',
                      )
                    }
                  >
                    Copy checklist
                  </button>
                </div>
              </article>

              <article className="sheet out questions">
                <header className="sheet-head">
                  <span className="num">05</span>
                  <h3>Questions for the client</h3>
                </header>
                <p className="hint">Ordered by what blocks the work first. Edit, then copy and send.</p>
                <label className="sr-only" htmlFor="qs">
                  Questions for the client, editable
                </label>
                <textarea id="qs" className="paper" value={questionsText} onChange={(e) => setQuestionsEdit(e.target.value)} rows={Math.min(40, Math.max(12, questionsText.split("\n").length + 2))} />
                <div className="row">
                  <button className="primary" onClick={async () => say((await copyText(questionsText)) ? 'Questions copied' : 'Copy failed, select the text and copy it')}>
                    Copy questions
                  </button>
                  {questionsEdit !== null && (
                    <button className="ghost" onClick={() => setQuestionsEdit(null)}>
                      Rebuild from points
                    </button>
                  )}
                </div>
              </article>
              <article className="sheet out share" id="share">
                <header className="sheet-head">
                  <span className="num">06</span>
                  <h3>Export and share</h3>
                </header>
                <p className="hint">Everything is made in this page. Nothing is uploaded.</p>
                <div className="share-grid">
                  <div>
                    <h4>Take it with you</h4>
                    <p className="note">One Markdown file with the brief, checklist, questions, every point and the original request. Or print it, and choose Save as PDF.</p>
                    <div className="row">
                      <button className="primary" onClick={downloadMarkdown}>
                        Download Markdown
                      </button>
                      <button className="ghost" onClick={() => window.print()}>
                        Print or save as PDF
                      </button>
                    </div>
                  </div>
                  <div>
                    <h4>Let the client answer</h4>
                    <p className="note">A single page of your open questions, with answer boxes. Send the file. The client types answers and sends you one block of text. It makes no network calls.</p>
                    <div className="row">
                      <button className="primary" onClick={downloadQuestionnaire}>
                        Download questionnaire
                      </button>
                    </div>
                    <label className="reply-label" htmlFor="client-reply">
                      Paste the client's reply
                    </label>
                    <textarea id="client-reply" className="paper mono" rows={4} value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder={'BRIEFREADY REPLY v1 1a2b3c4d\n#p3: Like zomato.com\n#p7: 20 December'} />
                    <div className="row">
                      <button className="ghost" onClick={importReply} disabled={!replyText.trim()}>
                        Apply answers
                      </button>
                    </div>
                  </div>
                </div>
              </article>

              <article className="sheet out guard" id="guard">
                <header className="sheet-head">
                  <span className="num">07</span>
                  <h3>Scope guard</h3>
                </header>
                <p className="hint">The client writes again later. Paste the message and see what it adds or changes compared with the confirmed points.</p>
                <label className="sr-only" htmlFor="later">
                  A later message from the client
                </label>
                <textarea id="later" className="paper mono" rows={4} maxLength={MAX_CHARS} value={laterText} onChange={(e) => { setLaterText(e.target.value); setFindings(null) }} placeholder="Paste the client's later message here" />
                <div className="row">
                  <button className="primary" onClick={compareLater} disabled={!laterText.trim()}>
                    Compare with the brief
                  </button>
                </div>
                {findings !== null && (
                  <div className="guard-out" aria-live="polite">
                    {findings.length === 0 ? (
                      <p className="empty">Nothing new. Everything this message states was already agreed.</p>
                    ) : (
                      <ul className="findings-list">
                        {findings.map((f, k) => (
                          <li key={k} className={`gf ${f.kind}`}>
                            <span className="gf-kind">{f.kind === 'new' ? 'New work' : f.kind === 'stated' ? 'Newly stated' : 'Differs'}</span>
                            <span className="gf-text">
                              {f.kind === 'conflict' ? (
                                <>
                                  Agreed: {f.agreed!.answer ?? f.agreed!.title.replace(/^[^:]+:\s*/, '')}. Now: &ldquo;{f.now.quote!.trim()}&rdquo;
                                </>
                              ) : (
                                <>&ldquo;{f.now.quote!.trim()}&rdquo;</>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <label className="reply-label" htmlFor="note">
                      Reply to send
                    </label>
                    <textarea id="note" className="paper" rows={Math.min(18, Math.max(6, noteText.split('\n').length + 1))} value={noteText} onChange={(e) => setNoteEdit(e.target.value)} />
                    <div className="row">
                      <button className="primary" onClick={async () => say((await copyText(noteText)) ? 'Reply copied' : 'Copy failed, select the text and copy it')}>
                        Copy reply
                      </button>
                      {noteEdit !== null && (
                        <button className="ghost" onClick={() => setNoteEdit(null)}>
                          Rebuild
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </article>

              <article className="sheet out estimate" id="estimate">
                <header className="sheet-head">
                  <span className="num">08</span>
                  <h3>Estimate breakdown</h3>
                </header>
                <p className="hint">
                  Your rate and your hours. BriefReady adds them up and shows the band you set. Nothing is filled in for you: a row with no hours is left out, and a decision that is still to be confirmed is left out of the total.
                </p>
                <div className="est-settings">
                  <label>
                    <span>Your hourly rate</span>
                    <input
                      inputMode="decimal"
                      value={est.rate}
                      placeholder="e.g. 500"
                      onChange={(e) => setEst((s) => ({ ...s, rate: e.target.value }))}
                      aria-invalid={estimate.rateProblem !== null}
                    />
                  </label>
                  <label>
                    <span>Currency</span>
                    <select value={est.currency} onChange={(e) => setEst((s) => ({ ...s, currency: e.target.value as Currency }))}>
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Planning band (%)</span>
                    <input inputMode="decimal" value={est.band} onChange={(e) => setEst((s) => ({ ...s, band: e.target.value }))} aria-invalid={estimate.bandProblem !== null} />
                  </label>
                </div>
                {estimate.rateProblem && (
                  <p className="est-warn" role="alert">
                    {estimate.rateProblem}
                  </p>
                )}
                {estimate.bandProblem && <p className="est-warn">{estimate.bandProblem}</p>}
                {estimate.rows.length === 0 ? (
                  <p className="empty">Nothing is confirmed yet, so there is nothing to estimate. Confirm a point and it appears here.</p>
                ) : (
                  <table className="est-table">
                    <thead>
                      <tr>
                        <th scope="col">Confirmed item</th>
                        <th scope="col">Hours</th>
                        <th scope="col">Low</th>
                        <th scope="col">High</th>
                      </tr>
                    </thead>
                    <tbody>
                      {estimate.rows.map((r) => (
                        <tr key={r.id} className={r.problem ? 'bad' : undefined}>
                          <td>{r.text}</td>
                          <td>
                            <label className="sr-only" htmlFor={`h-${r.id}`}>
                              Hours for {r.text}
                            </label>
                            <input
                              id={`h-${r.id}`}
                              inputMode="decimal"
                              value={r.hours}
                              placeholder="hours"
                              onChange={(e) => setHoursFor(r.id, e.target.value)}
                              aria-invalid={r.problem !== null}
                            />
                            {r.problem && <span className="est-warn">{r.problem}</span>}
                          </td>
                          <td>{r.low === null ? '-' : formatMoney(r.low, est.currency)}</td>
                          <td>{r.high === null ? '-' : formatMoney(r.high, est.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {estimate.priced ? (
                  <p className="est-total">
                    Total: <b>{formatHours(estimate.hoursTotal)}</b> · {formatMoney(estimate.low, est.currency)} to {formatMoney(estimate.high, est.currency)}{' '}
                    <span className="note">estimate to confirm, not a quote</span>
                  </p>
                ) : (
                  <p className="note">Enter your rate and the hours to see a total. Nothing is guessed.</p>
                )}
                {estimate.excluded.length > 0 && (
                  <div className="est-excluded">
                    <h4>Not in the total, because they are still to be confirmed</h4>
                    <ul>
                      {estimate.excluded.map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="row">
                  <button className="ghost" onClick={async () => say((await copyText(estimateMarkdown(estimate, est))) ? 'Estimate copied' : 'Copy failed')}>
                    Copy estimate
                  </button>
                </div>
              </article>

              <article className="sheet out thread" id="thread">
                <header className="sheet-head">
                  <span className="num">09</span>
                  <h3>Thread mode</h3>
                </header>
                <p className="hint">
                  Paste the whole thread: the first mail and every reply. BriefReady shows which message first stated each point and which later message changed it, so a change of scope points at a date and a sentence.
                </p>
                <label className="sr-only" htmlFor="thread-in">
                  The thread
                </label>
                <textarea
                  id="thread-in"
                  className="paper mono"
                  rows={6}
                  maxLength={THREAD_MAX}
                  value={threadText}
                  onChange={(e) => setThreadText(e.target.value)}
                  placeholder={'12/5/26, 10:32 AM - Priya: We need a 5 page website by 20 December.\n12/5/26, 11:04 AM - Priya: Actually make that 8 pages.'}
                />
                <div className="row">
                  <button className="primary" onClick={readThread} disabled={!threadText.trim()}>
                    Read the thread
                  </button>
                  {thread && thread.drift.length > 0 && (
                    <button className="ghost" onClick={async () => say((await copyText(threadSummary(thread))) ? 'What changed copied' : 'Copy failed')}>
                      Copy what changed
                    </button>
                  )}
                </div>
                {thread && (
                  <div className="thread-out" aria-live="polite">
                    <p className="note">{thread.note}</p>
                    <ol className="msg-list">
                      {thread.messages.map((m) => (
                        <li key={m.n}>
                          <span className="msg-n">Message {m.n}</span>
                          {m.who && <span className="msg-who">{m.who}</span>}
                          {m.when && <span className="msg-when">{m.when}</span>}
                          <p className="msg-body">{m.body.length > 240 ? `${m.body.slice(0, 240)}…` : m.body}</p>
                        </li>
                      ))}
                    </ol>
                    {thread.drift.length === 0 ? (
                      <p className="empty">No point changed after it was first stated.</p>
                    ) : (
                      <ul className="drift-list">
                        {thread.drift.map((p) => (
                          <li key={p.key} className="drift">
                            <p className="drift-title">{p.title}</p>
                            <p className="drift-line">
                              <span className="tag">First stated</span> message {p.first}
                              {p.firstWhen ? ` (${p.firstWhen})` : ''}: &ldquo;{p.quote}&rdquo;
                            </p>
                            {p.changes.map((c, k) => (
                              <p key={k} className={`drift-line ${c.kind}`}>
                                <span className="tag">{c.kind === 'dropped' ? 'Dropped' : 'Changed'}</span> message {c.n}
                                {c.when ? ` (${c.when})` : ''}: &ldquo;{c.quote}&rdquo;
                              </p>
                            ))}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </article>
            </section>
          </div>
        )}
      </main>

      {request !== null && (
        <section className="print-doc" aria-hidden="true">
          <h1>{nameNow}</h1>
          <p className="print-meta">
            {TYPE_NAME[type]}. {counts.confirmed} confirmed, {counts.unclear} unclear, {counts.missing} missing.
          </p>
          <h2>Draft brief</h2>
          <pre>{briefText}</pre>
          <h2>Deliverables checklist</h2>
          <ul>
            {checklist.map((c) => (
              <li key={c.id}>
                {ticked.has(c.id) ? '[x]' : '[ ]'} {c.text}
              </li>
            ))}
          </ul>
          <h2>Questions for the client</h2>
          <pre>{questionsText}</pre>
        </section>
      )}

      <footer className="foot">
        <p>Nothing you paste leaves this page. No account, no server, no tracking. Work is stored only if you press Save version, and only in this browser.</p>
        <p>Points come from rules, not guesses: every Confirmed or Unclear point carries the client's own words.</p>
      </footer>
      <div className="toast" role="status" aria-live="polite">
        {toast && <span>{toast}</span>}
      </div>
    </div>
  )
}

function Landing(props: { draft: string; setDraft: (s: string) => void; onReview: () => void; onSample: (t: string) => void }) {
  const { draft, setDraft, onReview, onSample } = props
  const taRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    taRef.current?.focus({ preventScroll: true })
  }, [])
  const empty = !draft.trim()
  return (
    <div className="landing">
      <div className="intro">
        <p className="eyebrow">For freelancers and small teams</p>
        <h1>
          Say what the client <em>actually</em> said.
        </h1>
        <p className="lede">
          Paste a project request. BriefReady marks what is stated, what is vague and what nobody decided, then drafts the brief and the questions to send back. It never fills a gap with a guess.
        </p>
        <ul className="demo-marks" aria-label="How points are marked">
          <li>
            <span className="mark confirmed static">website for my bakery</span>
            <span className="demo-label">Confirmed. Quoted.</span>
          </li>
          <li>
            <span className="mark unclear static">modern</span>
            <span className="demo-label">Unclear. What does it decide?</span>
          </li>
          <li>
            <span className="mark missing static">Deadline</span>
            <span className="demo-label">Missing. Ask the client.</span>
          </li>
        </ul>
      </div>
      <form
        className="sheet input"
        onSubmit={(e) => {
          e.preventDefault()
          onReview()
        }}
      >
        <label className="input-label" htmlFor="req">
          The client's request
        </label>
        <textarea
          id="req"
          ref={taRef}
          className="paper mono"
          value={draft}
          maxLength={MAX_CHARS}
          rows={11}
          placeholder={'Paste it here, for example:\n\nBuild a modern website quickly.'}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') onReview()
          }}
        />
        <div className="row spread">
          <span className="count">
            {draft.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
          </span>
          <button className="primary big" type="submit" disabled={empty}>
            Review request
          </button>
        </div>
        <div className="samples">
          <span className="eyebrow">Or try a sample</span>
          <div className="sample-row">
            {SAMPLES.concat(HI_SAMPLES).map((s) => (
              <button type="button" className="sample" key={s.name} onClick={() => onSample(s.text)}>
                {s.name}
              </button>
            ))}
          </div>
        </div>
      </form>
    </div>
  )
}

function Why({ item }: { item: Item }) {
  const e = useMemo(() => explain(item), [item])
  const [copied, setCopied] = useState<number | null>(null)
  if (!e) return null
  return (
    <details className="explain" onClick={(ev) => ev.stopPropagation()}>
      <summary>Why this is vague, and what to ask for instead</summary>
      <p className="explain-why">{e.why}</p>
      <p className="explain-lead">The client could say:</p>
      <ul className="rewrites">
        {e.rewrites.map((r, k) => (
          <li key={k}>
            <span>{r}</span>
            <button
              className="link"
              onClick={async (ev) => {
                ev.stopPropagation()
                if (await copyText(r)) {
                  setCopied(k)
                  window.setTimeout(() => setCopied(null), 1400)
                }
              }}
            >
              {copied === k ? 'Copied' : 'Copy'}
            </button>
          </li>
        ))}
      </ul>
      <p className="note">Fill the parts in angle brackets with the client before using one.</p>
    </details>
  )
}

function Card(props: {
  item: Item
  active: boolean
  onSelect: () => void
  onChange: (p: Partial<Item>) => void
  onRemove: () => void
}) {
  const { item, active, onSelect, onChange, onRemove } = props
  const [editing, setEditing] = useState(false)
  const [reply, setReply] = useState('')
  const answered = item.answer !== undefined
  const open = item.label !== 'confirmed'
  return (
    <li
      className={`card ${item.label} ${active ? 'active' : ''}`}
      data-card={item.id}
      tabIndex={0}
      aria-label={`${LABEL_NAME[item.label]}: ${item.title}`}
      onClick={onSelect}
      onFocus={() => {
        if (!active) onSelect()
      }}
    >
      <div className="card-top">
        <span className={`badge ${item.label}`}>{LABEL_NAME[item.label]}</span>
        <span className="cat">{item.category}</span>
        <span className="spacer" />
        <label className="sr-only" htmlFor={`sel-${item.id}`}>
          Label for {item.title}
        </label>
        <select
          id={`sel-${item.id}`}
          className="mini-select"
          value={item.label}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onChange({ label: e.target.value as Label, source: item.source === 'request' ? 'request' : 'manual' })}
        >
          <option value="confirmed">Confirmed</option>
          <option value="unclear">Unclear</option>
          <option value="missing">Missing</option>
        </select>
        <button
          className="icon"
          aria-label={`Dismiss ${item.title}`}
          title="Dismiss this point"
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
        >
          ×
        </button>
      </div>
      {editing ? (
        <input
          className="title-input"
          autoFocus
          value={item.title}
          aria-label="Point text"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onChange({ title: e.target.value })}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') setEditing(false)
          }}
        />
      ) : (
        <h4
          className="card-title"
          title="Click to edit the wording"
          onDoubleClick={(e) => {
            e.stopPropagation()
            setEditing(true)
          }}
        >
          {item.title}
          <button
            className="edit"
            aria-label={`Edit wording of ${item.title}`}
            onClick={(e) => {
              e.stopPropagation()
              setEditing(true)
            }}
          >
            edit
          </button>
        </h4>
      )}
      {item.quote !== null && (
        <blockquote className="quote">
          <span aria-hidden="true">&ldquo;</span>
          {item.quote.trim()}
          <span aria-hidden="true">&rdquo;</span>
        </blockquote>
      )}
      <p className="why">{item.note}</p>
      {open && <Why item={item} />}
      {open && item.question && !active && (
        <p className="peek">
          <span>Ask:</span> {item.question}
        </p>
      )}
      {answered && (
        <p className="answer">
          <b>Client answer:</b> {item.answer}{' '}
          <button
            className="link"
            onClick={(e) => {
              e.stopPropagation()
              onChange({ answer: undefined, label: item.source === 'checklist' ? 'missing' : 'unclear' })
            }}
          >
            Reopen
          </button>
        </p>
      )}
      {open && item.question && active && (
        <form
          className="reply"
          onClick={(e) => e.stopPropagation()}
          onSubmit={(e) => {
            e.preventDefault()
            const a = reply.trim()
            if (!a) return
            onChange({ answer: a, label: 'confirmed' })
            setReply('')
          }}
        >
          <p className="ask">
            <span>Ask:</span> {item.question}
          </p>
          <div className="reply-row">
            <label className="sr-only" htmlFor={`rep-${item.id}`}>
              Client's answer to: {item.question}
            </label>
            <input
              id={`rep-${item.id}`}
              type="text"
              maxLength={400}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Type the client's answer to confirm this point"
            />
            <button type="submit" className="ghost small" disabled={!reply.trim()}>
              Confirm
            </button>
          </div>
        </form>
      )}
    </li>
  )
}
