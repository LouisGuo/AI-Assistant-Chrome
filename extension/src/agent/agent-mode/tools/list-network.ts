/**
 * list_network_requests — return recent captured requests from the global
 * networkBuffer. Starts the buffer lazily on first call.
 *
 * Read-only, auto-approved.
 *
 * NOTE: capture begins the moment this tool is first called within a task —
 * historic requests made before that point are NOT visible. The model
 * should call list_network_requests once early, then again later (after
 * triggering whatever it wants to observe) to see new entries.
 */

import type { Tool } from '@/agent/tools/types'
import { networkBuffer } from '@/services/network-buffer'

interface Args {
  /** Return at most this many of the most recent entries. Default 30, capped at 200. */
  limit?: number
  /** Substring filter against URL (case-insensitive). Optional. */
  urlContains?: string
  /** Filter by resource type (e.g. "Fetch/XHR", "Doc"). Optional. */
  resourceType?: string
  /** Include request/response bodies (verbose). Default false to save tokens. */
  includeBodies?: boolean
}

export const listNetworkTool: Tool<Args> = {
  name: 'list_network_requests',
  description:
    'List recent network requests captured on the current page (fetch / XHR / static resources). ' +
    'Capture starts on first call. Call once early, perform an action via click/fill/run_script, ' +
    'then call again to see what was triggered. Returns urls, methods, statuses, sizes; ' +
    'pass `includeBodies: true` if you need request/response bodies (token-heavy).',
  parameters: {
    type: 'object',
    properties: {
      limit: { type: 'integer', description: 'Max entries returned (default 30, cap 200).' },
      urlContains: { type: 'string', description: 'Case-insensitive substring filter on URL.' },
      resourceType: { type: 'string', description: 'Filter by resource type label (e.g. "Fetch/XHR").' },
      includeBodies: { type: 'boolean', description: 'Include reqBody / resBody. Default false.' },
    },
    additionalProperties: false,
  },
  defaultRequireApproval: false,

  async execute(args) {
    if (!networkBuffer.isActive) {
      try {
        await networkBuffer.start()
      } catch (e: any) {
        return { ok: false, error: `Failed to start network capture: ${e?.message || e}` }
      }
    }

    const cap = Math.max(1, Math.min(args.limit ?? 30, 200))
    let entries = networkBuffer.recent(cap * 2) // pull a bit extra so filtering still yields enough

    if (args.urlContains) {
      const needle = args.urlContains.toLowerCase()
      entries = entries.filter(r => r.url.toLowerCase().includes(needle))
    }
    if (args.resourceType) {
      const want = args.resourceType
      entries = entries.filter(r => r.resourceType === want)
    }
    entries = entries.slice(-cap)

    const includeBodies = args.includeBodies === true

    const flat = entries.map(r => ({
      method: r.method,
      url: r.url,
      status: r.status,
      resourceType: r.resourceType,
      size: r.size,
      duration: r.duration,
      pending: r.pending,
      ...(includeBodies ? { reqHeaders: r.reqHeaders, reqBody: r.reqBody, resHeaders: r.resHeaders, resBody: r.resBody } : {}),
    }))

    return {
      ok: true,
      data: {
        captureActive: networkBuffer.isActive,
        totalBuffered: networkBuffer.count,
        returned: flat.length,
        entries: flat,
      },
      preview: `${flat.length}/${networkBuffer.count} requests`,
    }
  },
}
