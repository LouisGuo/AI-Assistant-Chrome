/**
 * click_element — synthesize a click on a snapshot-indexed or selector-matched
 * element.
 *
 * Write tool, REQUIRES user approval by default.
 *
 * Implementation: runs in the content-script isolated world but the click()
 * call dispatches a real bubbling MouseEvent on the shared DOM, which the
 * page's own handlers will react to.
 */

import type { Tool } from '@/agent/tools/types'
import { getByIndex } from './snapshot-cache'
import { getUniqueSelector } from '@/utils/selector'

interface Args {
  index?: number
  selector?: string
  /** Scroll the element into view before clicking. Default true. */
  scrollIntoView?: boolean
}

function resolveElement(args: Args): { element: HTMLElement | null; reason?: string } {
  if (typeof args.index === 'number') {
    const cached = getByIndex(args.index)
    if (!cached) return { element: null, reason: `Index ${args.index} not in latest snapshot.` }
    return { element: cached.element as HTMLElement }
  }
  if (typeof args.selector === 'string' && args.selector.trim()) {
    try {
      const el = document.querySelector(args.selector) as HTMLElement | null
      if (!el) return { element: null, reason: `No element matches selector: ${args.selector}` }
      return { element: el }
    } catch {
      return { element: null, reason: `Invalid selector: ${args.selector}` }
    }
  }
  return { element: null, reason: 'Provide either `index` or `selector`.' }
}

export const clickElementTool: Tool<Args> = {
  name: 'click_element',
  description:
    'Click an element identified by snapshot index or CSS selector. Useful for navigating, ' +
    'opening menus, submitting forms. Requires user approval.',
  parameters: {
    type: 'object',
    properties: {
      index: { type: 'integer' },
      selector: { type: 'string' },
      scrollIntoView: { type: 'boolean', description: 'Default true.' },
    },
    additionalProperties: false,
  },
  defaultRequireApproval: true,

  async execute(args) {
    const { element, reason } = resolveElement(args)
    if (!element) return { ok: false, error: reason }

    try {
      if (args.scrollIntoView !== false) {
        try { element.scrollIntoView({ block: 'center', inline: 'center' }) } catch {}
      }
      element.click()
    } catch (e: any) {
      return { ok: false, error: `Click failed: ${e?.message || e}` }
    }

    const sel = getUniqueSelector(element) || element.tagName.toLowerCase()
    return {
      ok: true,
      data: { clicked: sel, tag: element.tagName.toLowerCase() },
      preview: `Clicked ${sel.slice(0, 60)}`,
    }
  },
}
