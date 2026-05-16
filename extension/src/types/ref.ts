export interface RefData {
  desc: string
  content: string
  selector: string
  tab: string
  meta: ElementMeta | null
  refId: string
  fullData?: RefFullData
}

export interface RefFullData {
  desc: string
  content: string
  tab: string
  selector: string
  meta: ElementMeta | null
}

export interface ElementMeta {
  uniqueSelector: string | null
  xpath: string
  simpleSelector: string
  matchCount: number
  isUnique: boolean
  tagName: string
  attrs: Record<string, string>
  parentInfo: ParentInfo | null
  isVisible: boolean
  isInteractive: boolean
  textPreview: string
}

export interface ParentInfo {
  tag: string
  id: string | null
  classes: string[]
  selector: string
}

export interface HistoryItem {
  type: string
  text: string
  refsData: RefData[]
  status: 'loading' | 'success' | 'error'
}
