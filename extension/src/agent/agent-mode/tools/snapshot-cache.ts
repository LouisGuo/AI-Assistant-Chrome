/**
 * Module-local cache mapping `[N]` indices from the most recent
 * page_snapshot back to live Element references (and their selectors).
 *
 * The cache is intentionally weak / short-lived: each new page_snapshot
 * overwrites the previous mapping. Index validity therefore lasts only
 * within a single LLM step — the agent should re-snapshot if the page may
 * have changed.
 */

import type { IndexedElement } from '@/utils/dom-walker'

interface CacheEntry {
  element: Element
  selector: string
  role: string
  name: string
}

let cache: Map<number, CacheEntry> = new Map()

export function storeSnapshot(indexed: IndexedElement[]): void {
  const next = new Map<number, CacheEntry>()
  for (const it of indexed) {
    next.set(it.index, {
      element: it.element,
      selector: it.selector,
      role: it.role,
      name: it.name,
    })
  }
  cache = next
}

export function getByIndex(idx: number): CacheEntry | null {
  return cache.get(idx) || null
}

export function hasIndex(idx: number): boolean {
  return cache.has(idx)
}

export function size(): number {
  return cache.size
}

export function clear(): void {
  cache = new Map()
}
