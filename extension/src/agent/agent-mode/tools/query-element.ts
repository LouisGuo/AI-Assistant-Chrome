/**
 * query_element — return detailed metadata for one element identified by
 * either a snapshot index `[N]` or a CSS selector.
 *
 * Read-only, auto-approved.
 *
 * Index-based references depend on the latest page_snapshot. If the agent
 * suspects the page changed, it should re-snapshot before querying.
 */

import type { Tool } from '@/agent/tools/types'
import { getElementMeta } from '@/utils/element-meta'
import { getByIndex, size as cacheSize } from './snapshot-cache'

interface Args {
  index?: number
  selector?: string
  /** Cap text preview length. Default 200. */
  maxTextPreview?: number
}

function resolveElement(args: Args): { element: Element | null; source: 'index' | 'selector' | null; selectorUsed?: string } {
  if (typeof args.index === 'number') {
    const cached = getByIndex(args.index)
    if (cached) return { element: cached.element, source: 'index' }
    return { element: null, source: 'index' }
  }
  if (typeof args.selector === 'string' && args.selector.trim()) {
    try {
      const el = document.querySelector(args.selector)
      return { element: el, source: 'selector', selectorUsed: args.selector }
    } catch {
      return { element: null, source: 'selector', selectorUsed: args.selector }
    }
  }
  return { element: null, source: null }
}

export const queryElementTool: Tool<Args> = {
  name: 'query_element',
  description:
    'Look up detailed metadata for a single element. Identify the element by `index` (from page_snapshot) ' +
    'or `selector` (CSS selector). Returns tag, attributes, parent, visibility, interactivity, ' +
    'a stable selector and xpath, and a short text preview. Use this before clicking/filling.',
  parameters: {
    type: 'object',
    properties: {
      index: { type: 'integer', description: 'Snapshot index [N] from the most recent page_snapshot.' },
      selector: { type: 'string', description: 'CSS selector. Used when `index` is not provided.' },
      maxTextPreview: { type: 'integer', description: 'Truncate textContent preview to this many chars. Default 200.' },
    },
    additionalProperties: false,
  },
  defaultRequireApproval: false,

  async execute(args) {
    const resolved = resolveElement(args)
    if (!resolved.element) {
      if (resolved.source === 'index') {
        return {
          ok: false,
          error:
            cacheSize() === 0
              ? `No snapshot cached yet. Call page_snapshot first, then query_element with the desired [N].`
              : `Index ${args.index} not in the most recent snapshot. Re-run page_snapshot to refresh indices.`,
        }
      }
      if (resolved.source === 'selector') {
        return { ok: false, error: `No element matches selector: ${resolved.selectorUsed}` }
      }
      return { ok: false, error: 'Provide either `index` or `selector`.' }
    }

    const el = resolved.element
    let meta
    try {
      meta = getElementMeta(el)
    } catch (e: any) {
      return { ok: false, error: `getElementMeta failed: ${e?.message || e}` }
    }

    const max = typeof args.maxTextPreview === 'number' && args.maxTextPreview > 0 ? args.maxTextPreview : 200
    const text = (el.textContent || '').trim().slice(0, max)

    return {
      ok: true,
      data: {
        tag: meta.tagName,
        attrs: meta.attrs,
        selector: meta.uniqueSelector,
        simpleSelector: meta.simpleSelector,
        xpath: meta.xpath,
        matchCount: meta.matchCount,
        isUnique: meta.isUnique,
        isVisible: meta.isVisible,
        isInteractive: meta.isInteractive,
        parent: meta.parentInfo,
        textPreview: text,
      },
      preview: `${meta.tagName}${meta.uniqueSelector ? ' · ' + meta.uniqueSelector.slice(0, 60) : ''}`,
    }
  },
}
