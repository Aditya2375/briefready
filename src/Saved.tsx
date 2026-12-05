import { useMemo, useState } from 'react'
import { diffVersions, tally } from './store'
import type { Change, Project, Version } from './store'

const when = (t: number) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function ChangeLog({ changes, empty }: { changes: Change[]; empty: string }) {
  if (!changes.length) return <p className="note">{empty}</p>
  return (
    <ul className="changes">
      {changes.map((c, k) => (
        <li key={k} className={`ch ${c.kind}`}>
          <span className="ch-kind">{c.kind === 'resolved' ? 'Settled' : c.kind === 'answered' ? 'Answered' : c.kind === 'reopened' ? 'Reopened' : c.kind === 'added' ? 'New' : c.kind === 'removed' ? 'Gone' : c.kind === 'request' ? 'Request' : 'Relabelled'}</span>
          {c.text}
        </li>
      ))}
    </ul>
  )
}

function ProjectCard(props: {
  project: Project
  current: boolean
  onOpen: (p: Project, v: Version) => void
  onDeleteProject: (id: string) => void
  onDeleteVersion: (pid: string, vid: string) => void
}) {
  const { project, current, onOpen, onDeleteProject, onDeleteVersion } = props
  const vs = project.versions
  const [from, setFrom] = useState(vs[Math.max(0, vs.length - 2)].id)
  const [to, setTo] = useState(vs[vs.length - 1].id)
  const a = vs.find((v) => v.id === from) ?? vs[0]
  const b = vs.find((v) => v.id === to) ?? vs[vs.length - 1]
  const changes = useMemo(() => (a.id === b.id ? [] : diffVersions(a, b)), [a, b])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const last = vs[vs.length - 1]
  const t = tally(last)
  return (
    <li className={`proj ${current ? 'current' : ''}`}>
      <div className="proj-head">
        <h4>{project.name}</h4>
        <p className="note">
          {vs.length} version{vs.length === 1 ? '' : 's'}. Latest {when(last.at)}: {t.confirmed} confirmed, {t.unclear} unclear, {t.missing} missing.
        </p>
      </div>
      <ol className="versions">
        {[...vs].reverse().map((v, k) => {
          const n = vs.length - k
          const c = tally(v)
          return (
            <li key={v.id}>
              <span className="vno">v{n}</span>
              <span className="vwhen">{when(v.at)}</span>
              <span className="vtally">
                {c.confirmed} / {c.unclear} / {c.missing}
              </span>
              <button className="ghost small" onClick={() => onOpen(project, v)}>
                Open
              </button>
              <button className="link" aria-label={`Delete version ${n} of ${project.name}`} onClick={() => onDeleteVersion(project.id, v.id)}>
                Delete
              </button>
            </li>
          )
        })}
      </ol>
      {vs.length > 1 && (
        <details className="compare">
          <summary>What changed between versions</summary>
          <div className="compare-pick">
            <label>
              From
              <select value={a.id} onChange={(e) => setFrom(e.target.value)}>
                {vs.map((v, k) => (
                  <option key={v.id} value={v.id}>
                    v{k + 1}, {when(v.at)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              To
              <select value={b.id} onChange={(e) => setTo(e.target.value)}>
                {vs.map((v, k) => (
                  <option key={v.id} value={v.id}>
                    v{k + 1}, {when(v.at)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ChangeLog changes={changes} empty={a.id === b.id ? 'Pick two different versions.' : 'No differences between these two versions.'} />
        </details>
      )}
      <div className="row">
        {confirmDelete ? (
          <>
            <button className="ghost small danger" onClick={() => onDeleteProject(project.id)}>
              Delete the whole project
            </button>
            <button className="link" onClick={() => setConfirmDelete(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button className="link" onClick={() => setConfirmDelete(true)}>
            Delete project
          </button>
        )}
      </div>
    </li>
  )
}

export default function Saved(props: {
  projects: Project[]
  currentId: string | null
  available: boolean
  onOpen: (p: Project, v: Version) => void
  onDeleteProject: (id: string) => void
  onDeleteVersion: (pid: string, vid: string) => void
  onClose: () => void
}) {
  const { projects, currentId, available, onOpen, onDeleteProject, onDeleteVersion, onClose } = props
  return (
    <aside className="sheet saved" aria-label="Saved projects">
      <header className="sheet-head">
        <span className="num">S</span>
        <h3>Saved on this device</h3>
        <span className="spacer" />
        <button className="ghost small" onClick={onClose}>
          Close
        </button>
      </header>
      <p className="hint">Saved projects live in this browser only. There is no account and nothing is uploaded. Clearing site data removes them.</p>
      {!available && <p className="empty strong">This browser is blocking storage, so nothing can be saved here. Use Download instead.</p>}
      {available && projects.length === 0 && <p className="empty">Nothing saved yet. Review a request, then press Save version.</p>}
      <ul className="projects">
        {projects.map((p) => (
          <ProjectCard key={p.id} project={p} current={p.id === currentId} onOpen={onOpen} onDeleteProject={onDeleteProject} onDeleteVersion={onDeleteVersion} />
        ))}
      </ul>
    </aside>
  )
}
