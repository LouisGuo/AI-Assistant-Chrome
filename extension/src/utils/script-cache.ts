import { sendGetLocalScripts } from '@/services/message'

interface ScriptEntry {
  name: string
  content: string
}

let allScriptsCache: ScriptEntry[] | null = null
let cacheTimestamp = 0
const CACHE_TTL = 15_000

export function getCachedScripts(): ScriptEntry[] | null {
  if (allScriptsCache && (Date.now() - cacheTimestamp) < CACHE_TTL) {
    return allScriptsCache
  }
  return null
}

export function setCachedScripts(scripts: ScriptEntry[]) {
  allScriptsCache = scripts
  cacheTimestamp = Date.now()
}

export function invalidateScriptCache(): void {
  allScriptsCache = null
  cacheTimestamp = 0
}

export async function loadScriptCache(): Promise<ScriptEntry[]> {
  const cached = getCachedScripts()
  if (cached) return cached

  const result = await sendGetLocalScripts()
  const scripts = (result.scripts || []).map(s => ({ name: s.name, content: s.content }))
  setCachedScripts(scripts)
  return scripts
}
