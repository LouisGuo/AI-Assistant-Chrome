/**
 * grep_in_page — search the live DOM by text and/or attributes, returning a
 * list of matches. Each match is assigned a `[N]` snapshot index (it OVERWRITES
 * the snapshot-cache, same as page_snapshot) so the agent can immediately
 * follow up with query_element / click_element / fill_input by index.
 *
 * Read-only, auto-approved. This is the DOM equivalent of grep: use it when
 * page_snapshot is too large, or when you want to jump straight to elements
 * containing a known piece of text / a known attribute value.
 */

import type { Tool } from '@/agent/tools/types'
import type { IndexedElement } from '@/utils/dom-walker'
import { getElementMeta } from '@/utils/element-meta'
import { storeSnapshot } from './snapshot-cache'

type SearchIn = 'text' | 'attr' | 'both'

interface Args {
  /** The search term. Treated as a literal substring unless isRegex=true. */
  pattern: string
  /** Interpret pattern as a JavaScript regular expression. Default false. */
  isRegex?: boolean
  /** Case-insensitive matching. Default true. */
  ignoreCase?: boolean
  /** Where to look: visible text, key attributes, or both. Default 'text'. */
  searchIn?: SearchIn
  /** Optional CSS selector to restrict the search to a subtree. */
  scope?: string
  /** Max matches to return. Default 20, capped at 50. */
  limit?: number
  /** How many characters of surrounding context to include around each hit. Default 60. */
  contextChars?: number
}

// Mirror dom-walker's skip set so we don't index noise.
const SKIP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'META', 'LINK', 'NOSCRIPT', 'TEMPLATE',
  'SVG', 'PATH', 'CIRCLE', 'RECT', 'USE', 'DEFS', 'CLIPPATH', 'FILTER',
  'G', 'LINEARGRADIENT', 'RADIALGRADIENT', 'STOP', 'MASK', 'PATTERN',
  'BR', 'HR', 'WBR',
])

// Attributes worth grepping when searchIn includes 'attr'.
const SEARCHABLE_ATTRS = ['aria-label', 'title', 'placeholder', 'alt', 'href', 'value', 'name', 'id', 'class']

function isVisible(el: Element): boolean {
  const style = window.getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false
  const rect = el.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return false
  return true
}

/** Text that belongs directly to this element (not inherited from children),
 *  so a parent doesn't spuriously match every descendant's text. */
function getDirectText(el: Element): string {
  let text = ''
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) text += node.textContent || ''
  }
  return text.trim()
}

function deriveRole(el: Element): string {
  const role = el.getAttribute('role')
  if (role) return role.toLowerCase()
  const tag = el.tagName
  if (tag === 'A') return 'link'
  if (tag === 'BUTTON') return 'button'
  if (tag === 'INPUT') return ((el as HTMLInputElement).type || 'text').toLowerCase()
  if (tag === 'SELECT') return 'combobox'
  if (tag === 'TEXTAREA') return 'textbox'
  return tag.toLowerCase()
}

/** Build a snippet of `value` centered on the first match of `matcher`. */
function buildSnippet(value: string, matcher: (s: string) => number, ctx: number): string {
  const at = matcher(value)
  if (at < 0) return value.slice(0, ctx * 2)
  const start = Math.max(0, at - ctx)
  const end = Math.min(value.length, at + ctx)
  let snip = value.slice(start, end).replace(/\s+/g, ' ').trim()
  if (start > 0) snip = '…' + snip
  if (end < value.length) snip = snip + '…'
  return snip
}

export const grepInPageTool: Tool<Args> = {
  name: 'grep_in_page',
  description:
    'Grep the current page DOM by text and/or attribute value. Returns matching elements, each ' +
    'assigned a [N] index (this REFRESHES the snapshot indices, like page_snapshot). Use the returned ' +
    '[N] with query_element / click_element / fill_input. Prefer this over a fresh page_snapshot when ' +
    'you already know a keyword, label, or attribute value to look for.',
  parameters: {
    type: 'object',
    properties: {
      pattern: { type: 'string', description: 'Search term. Literal substring unless isRegex=true.' },
      isRegex: { type: 'boolean', description: 'Treat pattern as a regular expression. Default false.' },
      ignoreCase: { type: 'boolean', description: 'Case-insensitive matching. Default true.' },
      searchIn: { type: 'string', enum: ['text', 'attr', 'both'], description: "Where to search. Default 'text'." },
      scope: { type: 'string', description: 'Optional CSS selector to restrict the search subtree.' },
      limit: { type: 'integer', description: 'Max matches. Default 20, capped at 50.' },
      contextChars: { type: 'integer', description: 'Context chars around each hit. Default 60.' },
    },
    required: ['pattern'],
    additionalProperties: false,
  },
  defaultRequireApproval: false,

  async execute(args) {
    const pattern = typeof args.pattern === 'string' ? args.pattern : ''
    if (!pattern.trim()) return { ok: false, error: 'Provide a non-empty `pattern`.' }

    const ignoreCase = args.ignoreCase !== false
    const searchIn: SearchIn = args.searchIn === 'attr' || args.searchIn === 'both' ? args.searchIn : 'text'
    const limit = Math.max(1, Math.min(typeof args.limit === 'number' ? args.limit : 20, 50))
    const ctx = typeof args.contextChars === 'number' && args.contextChars > 0 ? args.contextChars : 60

    // Resolve search root.
    let root: Element | null = document.body
    if (typeof args.scope === 'string' && args.scope.trim()) {
      try {
        root = document.querySelector(args.scope)
      } catch {
        return { ok: false, error: `Invalid scope selector: ${args.scope}` }
      }
      if (!root) return { ok: false, error: `No element matches scope selector: ${args.scope}` }
    }
    if (!root) return { ok: false, error: 'No search root available.' }

    // Build the matcher. Returns index of first match, or -1.
    let indexOf: (s: string) => number
    if (args.isRegex) {
      let re: RegExp
      try {
        re = new RegExp(pattern, ignoreCase ? 'i' : '')
      } catch (e: any) {
        return { ok: false, error: `Invalid regex: ${e?.message || e}` }
      }
      indexOf = (s: string) => {
        const m = re.exec(s)
        return m ? m.index : -1
      }
    } else {
      const needle = ignoreCase ? pattern.toLowerCase() : pattern
      indexOf = (s: string) => (ignoreCase ? s.toLowerCase() : s).indexOf(needle)
    }

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT)
    const indexed: IndexedElement[] = []
    const matches: Array<{
      index: number
      matchedIn: 'text' | 'attr'
      attr?: string
      snippet: string
      selector: string
      xpath: string
      role: string
      isInteractive: boolean
      isVisible: boolean
    }> = []

    let idx = 0
    let node = walker.currentNode === root ? walker.nextNode() : walker.currentNode

    while (node && matches.length < limit) {
      const el = node as Element
      node = walker.nextNode()

      if (SKIP_TAGS.has(el.tagName)) continue
      if (el.id === 'ai-assistant-container' || el.closest('#ai-assistant-container')) continue
      if (el.hasAttribute('data-ai-ref-id')) continue
      if (!isVisible(el)) continue

      let hitText: string | null = null
      let hitAttr: string | null = null
      let snippetSource = ''
      let matchedIn: 'text' | 'attr' = 'text'

      if (searchIn === 'text' || searchIn === 'both') {
        const direct = getDirectText(el)
        if (direct && indexOf(direct) >= 0) {
          hitText = direct
          snippetSource = direct
          matchedIn = 'text'
        }
      }

      if (!hitText && (searchIn === 'attr' || searchIn === 'both')) {
        for (const name of SEARCHABLE_ATTRS) {
          const val = el.getAttribute(name)
          if (val && indexOf(val) >= 0) {
            hitAttr = name
            snippetSource = `${name}="${val}"`
            matchedIn = 'attr'
            break
          }
        }
      }

      if (!hitText && !hitAttr) continue

      let meta
      try {
        meta = getElementMeta(el)
      } catch {
        continue
      }

      idx++
      indexed.push({
        index: idx,
        element: el,
        role: deriveRole(el),
        name: meta.textPreview || '',
        selector: meta.uniqueSelector || meta.simpleSelector,
      })
      matches.push({
        index: idx,
        matchedIn,
        ...(hitAttr ? { attr: hitAttr } : {}),
        snippet: buildSnippet(snippetSource, indexOf, ctx),
        selector: meta.uniqueSelector || meta.simpleSelector,
        xpath: meta.xpath,
        role: deriveRole(el),
        isInteractive: meta.isInteractive,
        isVisible: meta.isVisible,
      })
    }

    // Overwrite snapshot-cache so [N] resolves for downstream tools.
    storeSnapshot(indexed)

    const truncated = !!node && matches.length >= limit

    return {
      ok: true,
      data: {
        pattern,
        searchIn,
        count: matches.length,
        truncated,
        matches,
      },
      preview: `grep "${pattern.length > 40 ? pattern.slice(0, 37) + '...' : pattern}" → ${matches.length} match(es)${truncated ? ' (capped)' : ''}`,
    }
  },
}
