import { loadSavedHandle, requestPermission } from './script-fs'

const CACHE_TTL = 30_000

interface CacheEntry {
  handle: FileSystemDirectoryHandle | null
  granted: boolean
  timestamp: number
}

let cache: CacheEntry | null = null

function isCacheFresh(): boolean {
  return !!cache && (Date.now() - cache.timestamp) < CACHE_TTL
}

export async function getFsContext(): Promise<{
  handle: FileSystemDirectoryHandle | null
  granted: boolean
}> {
  if (isCacheFresh()) {
    return { handle: cache!.handle, granted: cache!.granted }
  }

  try {
    const handle = await loadSavedHandle()
    if (!handle) {
      cache = { handle: null, granted: false, timestamp: Date.now() }
      return { handle: null, granted: false }
    }
    const granted = await requestPermission(handle, 'readwrite')
    cache = { handle, granted, timestamp: Date.now() }
    return { handle, granted }
  } catch {
    cache = { handle: null, granted: false, timestamp: Date.now() }
    return { handle: null, granted: false }
  }
}

export function invalidateFsCache(): void {
  cache = null
}
