export function getUniqueSelector(el: Element): string | null {
  if (el.id) {
    const matches = document.querySelectorAll('#' + CSS.escape(el.id))
    if (matches.length === 1) return '#' + CSS.escape(el.id)
  }

  let selector = el.tagName.toLowerCase()
  const classes =
    el.className && typeof el.className === 'string'
      ? (el.className as string)
          .split(' ')
          .filter(
            (c) =>
              c &&
              !c.match(
                /^(active|selected|hover|focus|disabled|current|open|closed|loading|hidden)$/i
              )
          )
      : []
  if (classes.length > 0) {
    selector += '.' + classes.map((c) => CSS.escape(c)).join('.')
  }

  const matches = document.querySelectorAll(selector)
  if (matches.length === 1) return selector

  if (matches.length > 1) {
    const parent = el.parentElement
    if (parent) {
      const parentSelector = getUniqueSelector(parent)
      if (parentSelector) {
        const childSelector = selector
        const fullSelector = parentSelector + ' > ' + childSelector
        const fullMatches = document.querySelectorAll(fullSelector)
        if (fullMatches.length === 1) return fullSelector

        const siblings = Array.from(parent.children).filter((c) => c.tagName === el.tagName)
        const index = siblings.indexOf(el)
        if (index >= 0) {
          const indexedSelector =
            parentSelector + ' > ' + childSelector + ':nth-of-type(' + (index + 1) + ')'
          const indexedMatches = document.querySelectorAll(indexedSelector)
          if (indexedMatches.length === 1) return indexedSelector
        }
      }
    }
  }

  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes[i]
    if (
      attr.name.startsWith('data-') ||
      attr.name === 'name' ||
      attr.name === 'role' ||
      attr.name === 'type'
    ) {
      const attrSelector = selector + '[' + attr.name + '="' + CSS.escape(attr.value) + '"]'
      const attrMatches = document.querySelectorAll(attrSelector)
      if (attrMatches.length === 1) return attrSelector
    }
  }

  return selector
}

export function getXPath(el: Element): string {
  if ((el as any).id) return '//*[@id="' + (el as any).id + '"]'

  const parts: string[] = []
  let current: Element | null = el

  while (current && current.nodeType === Node.ELEMENT_NODE) {
    let part = current.tagName.toLowerCase()

    if ((current as any).id) {
      parts.unshift('//*[@id="' + (current as any).id + '"]')
      break
    }

    const siblings = Array.from(
      current.parentElement ? current.parentElement.children : []
    ).filter((c) => c.tagName === current.tagName)
    if (siblings.length > 1) {
      const index = siblings.indexOf(current) + 1
      part += '[' + index + ']'
    }

    parts.unshift(part)
    current = current.parentElement
  }

  return '/' + parts.join('/')
}
