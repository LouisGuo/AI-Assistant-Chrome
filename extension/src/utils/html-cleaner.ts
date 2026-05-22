const REMOVE_TAGS = new Set([
  'script', 'noscript', 'style',
  'head', 'meta', 'link',
  'template',
])

const WRAP_ONLY_TAGS = new Set([
  'svg', 'canvas', 'video', 'audio', 'iframe',
])

const KEEP_ATTRS = new Set([
  'id', 'class', 'name', 'type', 'role',
  'placeholder', 'value', 'title', 'alt',
  'for', 'action', 'method', 'target',
])

const MAX_TEXT_LENGTH = 200
const TRUNCATE_SUFFIX = '…[已截断]'

function isKeepAttr(attrName: string): boolean {
  if (KEEP_ATTRS.has(attrName)) return true
  if (attrName.startsWith('aria-')) return true
  if (attrName.startsWith('data-ai-')) return true
  return false
}

function cleanNode(node: Node): boolean {
  if (node.nodeType === Node.COMMENT_NODE) return false

  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as Element
    const tag = el.tagName.toLowerCase()

    if (REMOVE_TAGS.has(tag)) return false

    if (WRAP_ONLY_TAGS.has(tag)) {
      el.replaceChildren()
    }

    for (let i = el.attributes.length - 1; i >= 0; i--) {
      const attr = el.attributes[i]
      if (!isKeepAttr(attr.name)) {
        el.removeAttributeNode(attr)
      }
    }

    let child = el.firstChild
    while (child) {
      const next = child.nextSibling
      if (!cleanNode(child)) {
        el.removeChild(child)
      }
      child = next
    }

    return true
  }

  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent || ''
    if (text.length > MAX_TEXT_LENGTH) {
      (node as Text).textContent = text.substring(0, MAX_TEXT_LENGTH) + TRUNCATE_SUFFIX
    }
    return true
  }

  return true
}

export function cleanHtmlForLLM(root: Element): string {
  const clone = root.cloneNode(true) as Element
  cleanNode(clone)
  return clone.outerHTML
}