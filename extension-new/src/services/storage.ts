import { Storage } from "@plasmohq/storage"
import { STORAGE_KEY } from '@/constants/config'

const storage = new Storage()

export async function getScriptLibrary(): Promise<any[]> {
  try {
    const raw = await storage.get(STORAGE_KEY)
    return JSON.parse(raw || '[]')
  } catch {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      return JSON.parse(raw || '[]')
    } catch {
      return []
    }
  }
}

export async function saveScriptLibrary(scripts: any[]): Promise<void> {
  try {
    await storage.set(STORAGE_KEY, JSON.stringify(scripts))
  } catch {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(scripts))
    } catch { /* ignore */ }
  }
}
