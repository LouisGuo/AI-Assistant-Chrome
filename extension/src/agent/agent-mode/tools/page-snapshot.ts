/**
 * page_snapshot — produce a compact, LLM-friendly index of all interactive
 * elements on the current page.
 *
 * Read-only, auto-approved. Reuses dom-walker.indexInteractiveElements() to
 * produce the same `[N] role "name" ... (位于: parent)` lines the existing
 * UI uses, so the LLM works against a familiar format. Heavy and pure — call
 * this ONCE at the start of each task and re-call only if the page changed.
 */

import type { Tool } from '@/agent/tools/types'
import { indexInteractiveElements, formatIndexedList } from '@/utils/dom-walker'
import { storeSnapshot } from './snapshot-cache'

interface Args {
  /** When true, also return the raw page title and URL for grounding. Default true. */
  includeMeta?: boolean
  /** Truncate the formatted list at this many characters (defensive cap).
   *  Default 40_000 — large enough for most pages, keeps the prompt sane. */
  maxChars?: number
}

export const pageSnapshotTool: Tool<Args> = {
  name: 'page_snapshot',
  description:
    'Snapshot the current page as a compact list of interactive/structural elements. ' +
    'Each line is "[N] role \\"name\\" extra (located in: parent)" — use [N] when calling ' +
    'query_element / click_element / fill_input. ALWAYS run this first to understand the page.',
  parameters: {
    type: 'object',
    properties: {
      includeMeta: {
        type: 'boolean',
        description: 'Include page URL & title in the result. Default true.',
      },
      maxChars: {
        type: 'integer',
        description: 'Truncate the formatted list to this many characters. Default 40000.',
      },
    },
    additionalProperties: false,
  },
  defaultRequireApproval: false,

  async execute(args, ctx) {
    const includeMeta = args.includeMeta !== false
    const maxChars = typeof args.maxChars === 'number' && args.maxChars > 0 ? args.maxChars : 40_000

    let indexed
    try {
      indexed = indexInteractiveElements()
      storeSnapshot(indexed)
    } catch (e: any) {
      return { ok: false, error: `Failed to walk DOM: ${e?.message || e}` }
    }

    let listed = formatIndexedList(indexed)
    let truncated = false
    if (listed.length > maxChars) {
      listed = listed.slice(0, maxChars) + '\n...[truncated]'
      truncated = true
    }

    const meta = includeMeta
      ? { url: ctx.pageUrl || location.href, title: ctx.pageTitle || document.title }
      : undefined

    return {
      ok: true,
      data: {
        ...(meta ? { page: meta } : {}),
        count: indexed.length,
        truncated,
        elements: listed,
      },
      preview: `Indexed ${indexed.length} elements${truncated ? ' (truncated)' : ''}`,
    }
  },
}
