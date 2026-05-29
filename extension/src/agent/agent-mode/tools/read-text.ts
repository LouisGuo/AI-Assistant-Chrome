/**
 * read_text — read text or HTML from one (or many) elements matching a
 * snapshot index or a CSS selector.
 *
 * Read-only, auto-approved.
 */

import type { Tool } from '@/agent/tools/types'
import { getByIndex } from './snapshot-cache'

type Mode = 'text' | 'html'

interface Args {
  index?: number
  selector?: string
  /** 'text' (default) → innerText; 'html' → outerHTML. */
  mode?: Mode
  /** When using a selector, how many matches to return at most. Default 1. */
  limit?: number
  /** Truncate each result. Default 4000. */
  maxChars?: number
  /** Start reading each result at this character offset. Default 0. Use with
   *  maxChars + the returned `nextOffset` to page through long content. */
  offset?: number
}

function resolveElements(args: Args): { elements: Element[]; source: 'index' | 'selector' | null } {
  if (typeof args.index === 'number') {
    const cached = getByIndex(args.index)
    return { elements: cached ? [cached.element] : [], source: 'index' }
  }
  if (typeof args.selector === 'string' && args.selector.trim()) {
    try {
      const all = document.querySelectorAll(args.selector)
      const cap = Math.max(1, Math.min(args.limit ?? 1, 50))
      return { elements: Array.from(all).slice(0, cap), source: 'selector' }
    } catch {
      return { elements: [], source: 'selector' }
    }
  }
  return { elements: [], source: null }
}

export const readTextTool: Tool<Args> = {
  name: 'read_text',
  description:
    'Read innerText or outerHTML from one or more elements. Identify by `index` (one element) or ' +
    '`selector` (up to `limit` elements). Use `mode: "html"` only when structure matters; ' +
    'otherwise prefer `text` to save tokens.',
  parameters: {
    type: 'object',
    properties: {
      index: { type: 'integer' },
      selector: { type: 'string' },
      mode: { type: 'string', enum: ['text', 'html'], description: 'Default "text".' },
      limit: { type: 'integer', description: 'Max matches when using selector. Default 1, capped at 50.' },
      maxChars: { type: 'integer', description: 'Truncate each result. Default 4000.' },
      offset: { type: 'integer', description: 'Start reading at this char offset. Default 0. Page long content with nextOffset.' },
    },
    additionalProperties: false,
  },
  defaultRequireApproval: false,

  async execute(args) {
    const mode: Mode = args.mode === 'html' ? 'html' : 'text'
    const maxChars = typeof args.maxChars === 'number' && args.maxChars > 0 ? args.maxChars : 4000
    const offset = typeof args.offset === 'number' && args.offset > 0 ? Math.floor(args.offset) : 0
    const { elements, source } = resolveElements(args)

    if (elements.length === 0) {
      if (source === 'index') return { ok: false, error: `Index not found in latest snapshot.` }
      if (source === 'selector') return { ok: false, error: `No elements match selector: ${args.selector}` }
      return { ok: false, error: 'Provide either `index` or `selector`.' }
    }

    const results = elements.map(el => {
      const raw = mode === 'html' ? el.outerHTML : ((el as HTMLElement).innerText ?? el.textContent ?? '')
      const total = raw.length
      const sliceStart = Math.min(offset, total)
      const window = raw.slice(sliceStart, sliceStart + maxChars)
      const sliceEnd = sliceStart + window.length
      const hasMore = sliceEnd < total
      const value = hasMore ? window + '\n...[truncated]' : window
      return {
        length: total,
        offset: sliceStart,
        hasMore,
        ...(hasMore ? { nextOffset: sliceEnd } : {}),
        value,
      }
    })

    const totalChars = results.reduce((a, b) => a + b.value.length, 0)
    const anyMore = results.some(r => r.hasMore)

    return {
      ok: true,
      data: { mode, count: results.length, results },
      preview: `Read ${results.length} ${mode} block(s), ${totalChars} chars${anyMore ? ' (more available)' : ''}`,
    }
  },
}
