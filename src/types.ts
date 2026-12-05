export type Label = 'confirmed' | 'unclear' | 'missing'

export type Field =
  | 'project'
  | 'audience'
  | 'scope'
  | 'features'
  | 'style'
  | 'tech'
  | 'content'
  | 'timeline'
  | 'budget'
  | 'revisions'
  | 'hosting'
  | 'done'
  | 'approver'
  | 'payments'
  | 'formats'
  | 'support'

export type Category =
  | 'Deliverable'
  | 'Feature'
  | 'Constraint'
  | 'Timeline'
  | 'Budget'
  | 'Responsibility'
  | 'Wording'
  | 'Decision'

export type Source = 'request' | 'checklist' | 'client' | 'manual'

export interface Item {
  id: string
  label: Label
  category: Category
  field: Field
  title: string
  /** Exact words from the request. Null for decisions the request never mentions. */
  quote: string | null
  start: number
  end: number
  note: string
  /** 1 blocks the work, 2 needed before quoting, 3 can wait. */
  priority: 1 | 2 | 3
  question: string
  source: Source
  /** The client's answer, typed in by the user. */
  answer?: string
}

export type ProjectType = 'website' | 'store' | 'app' | 'design' | 'video' | 'document' | 'other'
