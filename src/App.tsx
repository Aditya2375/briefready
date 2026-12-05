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

export default function App() {
  const [draft, setDraft] = useState('')
  const [request, setRequest] = useState<string | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [type, setType] = useState<ProjectType>('other')
  const [active, setActive] = useState<string | null>(null)
  const [filter, setFilter] = useState<Label | 'all'>('all')
  const [briefEdit, setBriefEdit] = useState<string | null>(null)
  const [questionsEdit, setQuestionsEdit] = useState<string | null>(null)
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [toast, setToast] = useState('')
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
      if (!text.trim()) return
      const a = analyse(text)
      setRequest(text)
      setItems(a.items)
      setType(a.type)
      setActive(null)
      setFilter('all')
      setBriefEdit(null)
      setQuestionsEdit(null)
      setTicked(new Set())
      window.requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' }))
    },
    [],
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

  const updateItem = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id))
    setActive((a) => (a === id ? null : a))
  }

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
      </header>
      <div className="ruler" aria-hidden="true" />

      <main id="main">
        {request === null ? (
          <Landing draft={draft} setDraft={setDraft} onReview={() => review(draft)} onSample={(t) => { setDraft(t); review(t) }} />
        ) : (
          <div ref={resultsRef} className="results">
            <div className="bar">
              <div className="bar-left">
                <p className="eyebrow">Reviewed as</p>
                <p className="bar-type">{TYPE_NAME[type]}</p>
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
              </nav>
              <div className="bar-actions">
                <button className="ghost" onClick={() => { setDraft(request); setRequest(null) }}>
                  Edit request
                </button>
                <button className="ghost" onClick={() => { setDraft(''); setRequest(null) }}>
                  New request
                </button>
              </div>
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
            </section>
          </div>
        )}
      </main>

      <footer className="foot">
        <p>Nothing you paste leaves this page. No account, no server, no tracking.</p>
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
            {SAMPLES.map((s) => (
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
