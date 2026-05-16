import { getUniqueSelector, getXPath } from '@/utils/selector'
import type { ElementMeta, ParentInfo } from '@/types/ref'

export function getElementMeta(el: Element): ElementMeta {
  const uniqueSelector = getUniqueSelector(el)
  const xpath = getXPath(el)
  const tagName = el.tagName.toLowerCase()
  const id = (el as any).id ? '#' + (el as any).id : ''
  const classes = el.className && typeof el.className === 'string'
    ? '.' + (el.className as string).split(' ').filter(c => c).join('.')
    : ''
  const simpleSelector = tagName + id + classes
  const matchCount = document.querySelectorAll(simpleSelector).length
  const isUnique = matchCount === 1 || (uniqueSelector && document.querySelectorAll(uniqueSelector).length === 1)
  const attrsObj: Record<string, string> = {}
  if (el.attributes) {
    for (let i = 0; i < el.attributes.length; i++) {
      const attr = el.attributes[i]
      attrsObj[attr.name] = attr.value
    }
  }
  const parentInfo: ParentInfo | null = el.parentElement ? {
    tag: el.parentElement.tagName.toLowerCase(),
    id: (el.parentElement as any).id || null,
    classes: el.parentElement.className && typeof el.parentElement.className === 'string'
      ? (el.parentElement.className as string).split(' ').filter(c => c) : [],
    selector: getUniqueSelector(el.parentElement) || el.parentElement.tagName.toLowerCase(),
  } : null
  const isVisible = el.offsetWidth > 0 && el.offsetHeight > 0 &&
    window.getComputedStyle(el).visibility !== 'hidden' &&
    window.getComputedStyle(el).display !== 'none'
  const isInteractive = ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'LABEL'].includes(el.tagName) ||
    el.getAttribute('role') === 'button' ||
    (el as any).onclick ||
    window.getComputedStyle(el).cursor === 'pointer'
  return {
    uniqueSelector, xpath, simpleSelector, matchCount, isUnique,
    tagName: el.tagName.toLowerCase(), attrs: attrsObj, parentInfo,
    isVisible, isInteractive, textPreview: (el.textContent || '').trim().substring(0, 50),
  }
}