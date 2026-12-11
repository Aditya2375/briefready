import type { Item, ProjectType } from './types'

/** Where saved work lives: this browser only. Nothing here talks to a network. */
export interface KV {
  getItem(k: string): string | null
  setItem(k: string, v: string): void
  removeItem?(k: string): void
}

export interface Version {
  id: string
  at: number
  request: string
  type: ProjectType
  items: Item[]
  briefEdit: string | null
  questionsEdit: string | null
}

export interface Project {
  id: string
  name: string
  versions: Version[]
}

export const KEY = 'briefready.projects.v1'
export const MAX_PROJECTS = 30
export const MAX_VERSIONS = 25
const LABELS = new Set(['confirmed', 'unclear', 'missing'])
const TYPES = new Set(['website', 'store', 'app', 'design', 'video', 'document', 'other'])

const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max ? v : null)

function cleanItem(v: unknown): Item | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const id = str(o.id, 40)
  const title = str(o.title, 400)
  const note = str(o.note, 800)
  const question = str(o.question, 800)
  if (id === null || title === null || note === null || question === null) return null
  if (typeof o.label !== 'string' || !LABELS.has(o.label)) return null
  if (typeof o.start !== 'number' || typeof o.end !== 'number') return null
  if (o.quote !== null && str(o.quote, 600) === null) return null
  const answer = o.answer === undefined ? undefined : str(o.answer, 400)
  if (answer === null) return null
  const pr = o.priority === 1 || o.priority === 2 || o.priority === 3 ? o.priority : 3
  const source = o.source === 'request' || o.source === 'checklist' || o.source === 'client' || o.source === 'manual' ? o.source : 'manual'
  return {
    id, title, note, question, label: o.label as Item['label'],
    category: (typeof o.category === 'string' ? o.category : 'Decision') as Item['category'],
    field: (typeof o.field === 'string' ? o.field : 'scope') as Item['field'],
    quote: (o.quote as string | null) ?? null, start: o.start, end: o.end, priority: pr, source, answer,
  }
}

/** Validates a list of points from storage. Returns null if any one of them is not usable. */
export function cleanItems(v: unknown): Item[] | null {
  if (!Array.isArray(v)) return null
  const out = v.map(cleanItem)
  if (out.some((i) => i === null)) return null
  return out as Item[]
}

function cleanVersion(v: unknown): Version | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const id = str(o.id, 60)
  const request = str(o.request, 12000)
  if (id === null || request === null || typeof o.at !== 'number' || !Array.isArray(o.items)) return null
  const items = o.items.map(cleanItem)
  if (items.some((i) => i === null)) return null
  const type = typeof o.type === 'string' && TYPES.has(o.type) ? (o.type as ProjectType) : 'other'
  const be = o.briefEdit === null ? null : str(o.briefEdit, 60000)
  const qe = o.questionsEdit === null ? null : str(o.questionsEdit, 60000)
  return { id, at: o.at, request, type, items: items as Item[], briefEdit: be, questionsEdit: qe }
}

/** Reads saved projects. Anything that fails validation is dropped, so a damaged entry can never break the page. */
export function loadProjects(kv: KV | null): Project[] {
  if (!kv) return []
  let raw: string | null = null
  try {
    raw = kv.getItem(KEY)
  } catch {
    return []
  }
  if (!raw) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(data)) return []
  const out: Project[] = []
  for (const p of data) {
    if (!p || typeof p !== 'object') continue
    const o = p as Record<string, unknown>
    const id = str(o.id, 60)
    const name = str(o.name, 120)
    if (id === null || name === null || !Array.isArray(o.versions)) continue
    const versions = o.versions.map(cleanVersion).filter((v): v is Version => v !== null)
    if (versions.length) out.push({ id, name, versions })
  }
  return out
}

export function persist(kv: KV | null, projects: Project[]): boolean {
  if (!kv) return false
  try {
    kv.setItem(KEY, JSON.stringify(projects))
    return true
  } catch {
    return false
  }
}

let counter = 0
export function newId(prefix: string): string {
  counter++
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function defaultName(request: string): string {
  const first = request.trim().split('\n')[0].replace(/\s+/g, ' ')
  if (!first) return 'Untitled request'
  return first.length > 48 ? `${first.slice(0, 47).trimEnd()}…` : first
}

/** Adds a version to a project, or starts one. Oldest versions fall off past the limit. Returns the new list. */
export function saveVersion(projects: Project[], projectId: string | null, name: string, v: Omit<Version, 'id' | 'at'>, now = Date.now()): { projects: Project[]; projectId: string } {
  const version: Version = { ...v, id: newId('v'), at: now }
  const existing = projectId ? projects.find((p) => p.id === projectId) : undefined
  if (existing) {
    const updated: Project = { ...existing, name: name.trim() || existing.name, versions: [...existing.versions, version].slice(-MAX_VERSIONS) }
    return { projects: projects.map((p) => (p.id === existing.id ? updated : p)), projectId: existing.id }
  }
  const p: Project = { id: newId('p'), name: name.trim() || defaultName(v.request), versions: [version] }
  return { projects: [p, ...projects].slice(0, MAX_PROJECTS), projectId: p.id }
}

export function removeProject(projects: Project[], id: string): Project[] {
  return projects.filter((p) => p.id !== id)
}

export function removeVersion(projects: Project[], projectId: string, versionId: string): Project[] {
  return projects.flatMap((p) => {
    if (p.id !== projectId) return [p]
    const versions = p.versions.filter((v) => v.id !== versionId)
    return versions.length ? [{ ...p, versions }] : []
  })
}

/* ---------- change log between two versions ---------- */

export type ChangeKind = 'resolved' | 'reopened' | 'added' | 'removed' | 'relabelled' | 'answered' | 'request'

export interface Change {
  kind: ChangeKind
  text: string
}

const LABEL_WORD = { confirmed: 'Confirmed', unclear: 'Unclear', missing: 'Missing' } as const

/** Two points are the same point when they cover the same words, or the same open decision. */
function identity(i: Item): string {
  return i.quote !== null ? `${i.field}|${i.category}|${i.quote.trim().toLowerCase()}` : `${i.field}|decision|${i.title.toLowerCase()}`
}

export function diffVersions(a: Version, b: Version): Change[] {
  const out: Change[] = []
  if (a.request !== b.request) out.push({ kind: 'request', text: 'The request text changed.' })
  const before = new Map(a.items.map((i) => [identity(i), i]))
  const after = new Map(b.items.map((i) => [identity(i), i]))
  for (const [k, n] of after) {
    const o = before.get(k)
    if (!o) {
      out.push({ kind: 'added', text: `New ${LABEL_WORD[n.label]} point: ${n.title}` })
      continue
    }
    if (o.label !== n.label) {
      const kind: ChangeKind = n.label === 'confirmed' ? 'resolved' : o.label === 'confirmed' ? 'reopened' : 'relabelled'
      out.push({ kind, text: `${n.title}: ${LABEL_WORD[o.label]} to ${LABEL_WORD[n.label]}` })
    } else if ((o.answer ?? '') !== (n.answer ?? '') && n.answer) {
      out.push({ kind: 'answered', text: `${n.title}: client answer now "${n.answer}"` })
    }
  }
  for (const [k, o] of before) if (!after.has(k)) out.push({ kind: 'removed', text: `Point removed: ${o.title}` })
  const order: ChangeKind[] = ['resolved', 'answered', 'reopened', 'relabelled', 'added', 'removed', 'request']
  return out.sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind))
}

export function tally(v: Version): { confirmed: number; unclear: number; missing: number } {
  const c = { confirmed: 0, unclear: 0, missing: 0 }
  for (const i of v.items) c[i.label]++
  return c
}
