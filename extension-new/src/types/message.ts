export type MessageType =
  | 'executeInMainWorld'
  | 'injectNetworkMonitor'
  | 'removeNetworkMonitor'
  | 'updateBadge'
  | 'getCookies'
  | 'getPageStorage'

export interface ExecuteInMainWorldRequest {
  type: 'executeInMainWorld'
  code: string
}

export interface ExecuteInMainWorldResponse {
  success: boolean
  error?: string
}

export interface InjectNetworkMonitorRequest {
  type: 'injectNetworkMonitor'
}

export interface InjectNetworkMonitorResponse {
  success: boolean
  error?: string
}

export interface RemoveNetworkMonitorRequest {
  type: 'removeNetworkMonitor'
}

export interface RemoveNetworkMonitorResponse {
  success: boolean
  error?: string
}

export interface UpdateBadgeRequest {
  type: 'updateBadge'
  count: number
}

export interface GetCookiesRequest {
  type: 'getCookies'
}

export interface GetCookiesResponse {
  success: boolean
  cookies: Array<{ name: string; value: string; domain: string; path: string }>
  error?: string
}

export interface GetPageStorageRequest {
  type: 'getPageStorage'
  storageType: 'local' | 'session'
}

export interface GetPageStorageResponse {
  success: boolean
  data: Record<string, string>
  error?: string
}

export type BackgroundMessage =
  | ExecuteInMainWorldRequest
  | InjectNetworkMonitorRequest
  | RemoveNetworkMonitorRequest
  | UpdateBadgeRequest
  | GetCookiesRequest
  | GetPageStorageRequest
