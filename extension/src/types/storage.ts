export interface StorageCookie {
  name: string
  value: string
  domain: string
  path: string
  _included: boolean
}

export interface StorageEntry {
  key: string
  value: string
  _included: boolean
}

export interface StorageData {
  cookies: StorageCookie[]
  localStorage: StorageEntry[]
  sessionStorage: StorageEntry[]
}
