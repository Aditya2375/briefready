import { cleanItems } from './store'
import type { KV } from './store'
import type { EstSettings, Currency } from './estimate'
import { DEFAULT_SETTINGS, CURRENCIES } from './estimate'
import type { Item, ProjectType } from './types'

/**
 * The work in progress, kept in this browser so a refresh does not throw it away.
 *
 * A saved version is a deliberate snapshot the freelancer names. This is the scratch copy behind it:
 * the request, the points, edits, the estimate and the thread. Every field is validated on the way in,
 * so a damaged or hand-edited entry restores nothing rather than a broken page.
 */

export const CURRENT_KEY = 'briefready.current.v1'
const TYPES = new Set(['website', 'store', 'app', 'design', 'video', 'document', 'other'])

export interface Current {
  request: string | null
  type: ProjectType
  items: Item[]
  briefEdit: string | null
  questionsEdit: string | null
  ticked: string[]
  projectId: string | null
  projectName: string
  estimate: EstSettings
  hours: Record<string, string>
  threadText: string
}

const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max ? v : null)

function cleanSettings(v: unknown): EstSettings {
  if (!v || typeof v !== 'object') return { ...DEFAULT_SETTINGS }
  const o = v as Record<string, unknown>
  const rate = str(o.rate, 20) ?? ''
  const band = str(o.band, 10) ?? DEFAULT_SETTINGS.band
  const currency = CURRENCIES.includes(o.currency as Currency) ? (o.currency as Currency) : DEFAULT_SETTINGS.currency
  return { rate, band, currency }
}

function cleanHours(v: unknown): Record<string, string> {
  if (!v || typeof v !== 'object') return {}
  const out: Record<string, string> = {}
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (typeof k === 'string' && k.length <= 60 && typeof val === 'string' && val.length <= 20) out[k] = val
  }
  return out
}

export function saveCurrent(kv: KV | null, c: Current): boolean {
  if (!kv) return false
  try {
    kv.setItem(CURRENT_KEY, JSON.stringify(c))
    return true
  } catch {
    return false
  }
}

export function loadCurrent(kv: KV | null): Current | null {
  if (!kv) return null
  let raw: string | null = null
  try {
    raw = kv.getItem(CURRENT_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!data || typeof data !== 'object') return null
  const o = data as Record<string, unknown>
  const request = o.request === null ? null : str(o.request, 12000)
  if (request === null && o.request !== null) return null
  const items = o.items === undefined ? [] : cleanItems(o.items)
  if (items === null) return null
  const type = typeof o.type === 'string' && TYPES.has(o.type) ? (o.type as ProjectType) : 'other'
  const briefEdit = o.briefEdit === null || o.briefEdit === undefined ? null : str(o.briefEdit, 60000)
  const questionsEdit = o.questionsEdit === null || o.questionsEdit === undefined ? null : str(o.questionsEdit, 60000)
  if (briefEdit === null && o.briefEdit !== null && o.briefEdit !== undefined) return null
  if (questionsEdit === null && o.questionsEdit !== null && o.questionsEdit !== undefined) return null
  const ticked = Array.isArray(o.ticked) ? o.ticked.filter((t): t is string => typeof t === 'string' && t.length <= 60) : []
  const projectId = o.projectId === null || o.projectId === undefined ? null : str(o.projectId, 60)
  const projectName = str(o.projectName, 120) ?? ''
  const threadText = str(o.threadText, 24000) ?? ''
  return {
    request,
    type,
    items,
    briefEdit,
    questionsEdit,
    ticked,
    projectId,
    projectName,
    estimate: cleanSettings(o.estimate),
    hours: cleanHours(o.hours),
    threadText,
  }
}

export function clearCurrent(kv: KV | null): void {
  if (!kv) return
  try {
    kv.removeItem?.(CURRENT_KEY)
  } catch {
    /* a storage that refuses the delete is no worse than one that refuses the write */
  }
}
