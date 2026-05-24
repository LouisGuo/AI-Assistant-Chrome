/**
 * fill_input — set the value of an input, textarea, or contenteditable element
 * and dispatch input/change events so frameworks (React/Vue) react properly.
 *
 * Write tool, REQUIRES user approval by default.
 *
 * For React: setting `.value` directly does NOT trigger React's synthetic
 * event. We dispatch a native InputEvent which most controlled-component
 * libraries observe via the standard listener path.
 */

import type { Tool } from '@/agent/tools/types'
import { getByIndex } from './snapshot-cache'
import { getUniqueSelector } from '@/utils/selector'

interface Args {
  index?: number
  selector?: string
  value: string
  /** Trigger change event after input (useful for selects/checkboxes). Default true. */
  emitChange?: boolean
}

function resolveElement(args: Args): { element: Element | null; reason?: string } {
  if (typeof args.index === 'number') {
    const cached = getByIndex(args.index)
    if (!cached) return { element: null, reason: `Index ${args.index} not in latest snapshot.` }
    return { element: cached.element }
  }
  if (typeof args.selector === 'string' && args.selector.trim()) {
    try {
      const el = document.querySelector(args.selector)
      if (!el) return { element: null, reason: `No element matches selector: ${args.selector}` }
      return { element: el }
    } catch {
      return { element: null, reason: `Invalid selector: ${args.selector}` }
    }
  }
  return { element: null, reason: 'Provide either `index` or `selector`.' }
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  // Bypass React's value setter cache so onChange fires.
  const proto = Object.getPrototypeOf(el)
  const desc = Object.getOwnPropertyDescriptor(proto, 'value')
  if (desc && typeof desc.set === 'function') {
    desc.set.call(el, value)
  } else {
    el.value = value
  }
}

export const fillInputTool: Tool<Args> = {
  name: 'fill_input',
  description:
    'Set the value of an input/textarea/contenteditable element and dispatch input+change events. ' +
    'Works with framework-controlled inputs (React, Vue). Requires user approval.',
  parameters: {
    type: 'object',
    properties: {
      index: { type: 'integer' },
      selector: { type: 'string' },
      value: { type: 'string' },
      emitChange: { type: 'boolean', description: 'Dispatch a change event after input. Default true.' },
    },
    required: ['value'],
    additionalProperties: false,
  },
  defaultRequireApproval: true,

  async execute(args) {
    const { element, reason } = resolveElement(args)
    if (!element) return { ok: false, error: reason }

    const tag = element.tagName
    try {
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        const el = element as HTMLInputElement | HTMLTextAreaElement
        el.focus()
        setNativeValue(el, args.value)
        el.dispatchEvent(new Event('input', { bubbles: true }))
        if (args.emitChange !== false) el.dispatchEvent(new Event('change', { bubbles: true }))
      } else if ((element as HTMLElement).isContentEditable) {
        const el = element as HTMLElement
        el.focus()
        el.textContent = args.value
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: args.value, inputType: 'insertText' }))
      } else if (tag === 'SELECT') {
        const sel = element as HTMLSelectElement
        sel.focus()
        sel.value = args.value
        sel.dispatchEvent(new Event('input', { bubbles: true }))
        sel.dispatchEvent(new Event('change', { bubbles: true }))
      } else {
        return { ok: false, error: `Element <${tag.toLowerCase()}> is not fillable. Use click_element or run_script instead.` }
      }
    } catch (e: any) {
      return { ok: false, error: `Fill failed: ${e?.message || e}` }
    }

    const sel = getUniqueSelector(element) || tag.toLowerCase()
    const preview = args.value.length > 40 ? args.value.slice(0, 37) + '…' : args.value
    return {
      ok: true,
      data: { filled: sel, value: args.value },
      preview: `${sel.slice(0, 40)} ← "${preview}"`,
    }
  },
}
