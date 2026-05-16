export interface NetworkRequest {
  id: string
  type?: string
  method: string
  url: string
  reqHeaders: Record<string, string>
  reqBody: string | null
  status: number | null
  resHeaders: Record<string, string>
  resBody: string | null
  pending: boolean
  timestamp: number
  resourceType: string
  size: number
  duration: number
  startTime?: number
}

export type ResourceType =
  | 'Doc'
  | 'CSS'
  | 'JS'
  | 'Font'
  | 'Img'
  | 'Media'
  | 'Wasm'
  | 'Manifest'
  | 'Fetch/XHR'
  | 'Socket'
  | 'Other'

export const RESOURCE_TYPE_COLORS: Record<string, { bg: string; color: string }> = {
  Doc: { bg: '#e3f2fd', color: '#1565c0' },
  CSS: { bg: '#fce4ec', color: '#c2185b' },
  JS: { bg: '#fffde7', color: '#f57f17' },
  'Fetch/XHR': { bg: '#e8eaf6', color: '#3949ab' },
  Font: { bg: '#f3e5f5', color: '#7b1fa2' },
  Img: { bg: '#e8f5e9', color: '#2e7d32' },
  Media: { bg: '#fff3e0', color: '#e65100' },
  Manifest: { bg: '#efebe9', color: '#4e342e' },
  Socket: { bg: '#e0f2f1', color: '#00695c' },
  Wasm: { bg: '#f1f8e9', color: '#558b2f' },
  Other: { bg: '#fafafa', color: '#666' },
}
