/**
 * Persistent history of Agent Mode sessions.
 *
 * Sessions are stored in chrome.storage.local under a single keyed object so
 * we can list them cheaply without iterating the full namespace. Each entry
 * is the full SessionSnapshot — small enough for short tasks, and we cap the
 * total at MAX_SESSIONS to bound storage.
 *
 * Storage layout (single key):
 *   pm_agent_history = { sessions: SessionSnapshot[], updatedAt: number }
 *
 * Sessions are ordered most-recently-updated first.
 */

import type { SessionSnapshot } from './session'

const STORAGE_KEY = 'pm_agent_history'
const MAX_SESSIONS = 50
const MAX_BYTES = 1_500_000 // ~1.5 MB ceiling; chrome.storage.local cap is 5MB

interface HistoryBag {
  sessions: SessionSnapshot[]
  updatedAt: number
}

async function readBag(): Promise<HistoryBag> {
  return new Promise(resolve => {
    try {
      chrome.storage.local.get([STORAGE_KEY], result => {
        const raw = result?.[STORAGE_KEY]
        if (raw && typeof raw === 'object' && Array.isArray(raw.sessions)) {
          resolve(raw as HistoryBag)
        } else {
          resolve({ sessions: [], updatedAt: 0 })
        }
      })
    } catch {
      resolve({ sessions: [], updatedAt: 0 })
    }
  })
}

async function writeBag(bag: HistoryBag): Promise<void> {
  return new Promise(resolve => {
    try {
      chrome.storage.local.set({ [STORAGE_KEY]: bag }, () => resolve())
    } catch {
      resolve()
    }
  })
}

/** Insert or update a session, then enforce MAX_SESSIONS and MAX_BYTES caps. */
export async function upsertSession(snap: SessionSnapshot): Promise<void> {
  const bag = await readBag()
  const idx = bag.sessions.findIndex(s => s.id === snap.id)
  if (idx >= 0) bag.sessions.splice(idx, 1)
  bag.sessions.unshift(snap)
  bag.updatedAt = Date.now()

  // Enforce count cap.
  if (bag.sessions.length > MAX_SESSIONS) {
    bag.sessions = bag.sessions.slice(0, MAX_SESSIONS)
  }

  // Enforce byte cap (rough) — drop oldest until under threshold.
  let serialized = ''
  try { serialized = JSON.stringify(bag) } catch {}
  while (serialized.length > MAX_BYTES && bag.sessions.length > 1) {
    bag.sessions.pop()
    try { serialized = JSON.stringify(bag) } catch { break }
  }

  await writeBag(bag)
}

export async function listSessions(): Promise<SessionSnapshot[]> {
  const bag = await readBag()
  return bag.sessions
}

export async function getSession(id: string): Promise<SessionSnapshot | null> {
  const bag = await readBag()
  return bag.sessions.find(s => s.id === id) || null
}

export async function deleteSession(id: string): Promise<void> {
  const bag = await readBag()
  const next = bag.sessions.filter(s => s.id !== id)
  if (next.length === bag.sessions.length) return
  bag.sessions = next
  bag.updatedAt = Date.now()
  await writeBag(bag)
}

export async function clearAllSessions(): Promise<void> {
  await writeBag({ sessions: [], updatedAt: Date.now() })
}
