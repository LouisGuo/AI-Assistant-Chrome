export interface IndexedElement {
  index: number
  element: Element
  elements?: Element[]
  role: string
  name: string
  selector: string
  url?: string
  inputType?: string
  isRepeated?: boolean
  repeatCount?: number
  parentContext?: string
}

const SKIP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'META', 'LINK', 'NOSCRIPT', 'TEMPLATE',
  'SVG', 'PATH', 'CIRCLE', 'RECT', 'USE', 'DEFS', 'CLIPPATH', 'FILTER',
  'G', 'LINEARGRADIENT', 'RADIALGRADIENT', 'STOP', 'MASK', 'PATTERN',
  'BR', 'HR', 'WBR',
])
const INTERACTIVE_TAGS = new Set(['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'LABEL', 'OPTION', 'DETAILS', 'SUMMARY', 'VIDEO', 'AUDIO'])
const INTERACTIVE_ROLES = new Set(['button', 'link', 'searchbox', 'textbox', 'combobox', 'checkbox', 'radio', 'switch', 'slider', 'menuitem', 'option', 'tab', 'listbox', 'spinbutton', 'treeitem', 'dialog', 'alertdialog'])
const LANDMARK_ROLES = new Set(['banner', 'navigation', 'main', 'contentinfo', 'search', 'form', 'region', 'complementary'])
const HEADING_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6'])

function isVisible(el: Element): boolean {
  const style = window.getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false
  const rect = el.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return false
  return true
}

function getElementRole(el: Element): string {
  const role = el.getAttribute('role')
  if (role) return role.toLowerCase()
  const tag = el.tagName
  const type = (el as HTMLInputElement).type?.toLowerCase()
  if (tag === 'INPUT') {
    if (type === 'search') return 'searchbox'
    if (type === 'checkbox') return 'checkbox'
    if (type === 'radio') return 'radio'
    if (type === 'submit' || type === 'button' || type === 'reset') return 'button'
    if (type === 'range') return 'slider'
    if (type === 'number') return 'spinbutton'
    if (type === 'file') return 'button'
    return 'textbox'
  }
  if (tag === 'A') return 'link'
  if (tag === 'BUTTON') return 'button'
  if (tag === 'SELECT') return 'combobox'
  if (tag === 'TEXTAREA') return 'textbox'
  if (tag === 'IMG') return 'image'
  if (tag === 'LI') return 'listitem'
  if (tag === 'UL' || tag === 'OL') return 'list'
  if (tag === 'TABLE') return 'table'
  if (tag === 'TR') return 'row'
  if (tag === 'TD' || tag === 'TH') return 'cell'
  if (HEADING_TAGS.has(tag)) return 'heading'
  if (tag === 'NAV') return 'navigation'
  if (tag === 'MAIN') return 'main'
  if (tag === 'HEADER') return 'banner'
  if (tag === 'FOOTER') return 'contentinfo'
  if (tag === 'FORM') return 'form'
  if (tag === 'SECTION' || tag === 'ARTICLE') return 'region'
  if (tag === 'ASIDE') return 'complementary'
  if (tag === 'DIALOG') return 'dialog'
  if (tag === 'SPAN' || tag === 'DIV') return 'generic'
  if (tag === 'P') return 'text'
  if (tag === 'STRONG' || tag === 'EM' || tag === 'B' || tag === 'I') return 'text'
  if (tag === 'FIGURE') return 'figure'
  if (tag === 'DETAILS') return 'group'
  if (tag === 'SUMMARY') return 'button'
  return 'generic'
}

function getDirectText(el: Element): string {
  let text = ''
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent || ''
    }
  }
  return text.trim()
}

function getElementName(el: Element): string {
  const ariaLabel = el.getAttribute('aria-label')
  if (ariaLabel) return ariaLabel.trim().substring(0, 80)

  const title = el.getAttribute('title')
  if (title) return title.trim().substring(0, 80)

  const placeholder = el.getAttribute('placeholder')
  if (placeholder) return placeholder.trim().substring(0, 80)

  const alt = el.getAttribute('alt')
  if (alt) return alt.trim().substring(0, 80)

  if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') {
    const label = el.id ? document.querySelector(`label[for="${el.id}"]`) : null
    if (label) return (label.textContent || '').trim().substring(0, 80)
    const ariaLabelledBy = el.getAttribute('aria-labelledby')
    if (ariaLabelledBy) {
      const labelEl = document.getElementById(ariaLabelledBy)
      if (labelEl) return (labelEl.textContent || '').trim().substring(0, 80)
    }
  }

  const directText = getDirectText(el)
  if (directText) return directText.substring(0, 80)

  if (HEADING_TAGS.has(el.tagName) || INTERACTIVE_TAGS.has(el.tagName)) {
    const fullText = el.textContent?.trim()
    if (fullText) return fullText.substring(0, 80)
  }

  return ''
}

function buildShortSelector(el: Element): string {
  const tag = el.tagName.toLowerCase()
  const id = (el as HTMLElement).id
  if (id) return tag + '#' + id
  const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).find(c => c && !c.startsWith('__')) : null
  if (cls) return tag + '.' + cls
  return tag
}

function computeParentContext(el: Element): string {
  let parent = el.parentElement
  while (parent) {
    if (parent.tagName === 'BODY' || parent.tagName === 'HTML') break
    const pRole = getElementRole(parent)
    const pName = getElementName(parent)
    if (pRole !== 'generic' || pName) {
      const ctx = pName ? `${pRole} "${pName}"` : pRole
      return ctx.length > 30 ? ctx.substring(0, 27) + '...' : ctx
    }
    parent = parent.parentElement
  }
  return ''
}

function isListItemContainer(el: Element): boolean {
  const tag = el.tagName
  if (tag === 'LI' || tag === 'TR') return true
  if ((tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE') && el.children.length > 0) {
    const visibleChildren = Array.from(el.children).filter(c => !SKIP_TAGS.has(c.tagName) && isVisible(c))
    return visibleChildren.length >= 1 && visibleChildren.length <= 12
  }
  return false
}

function getVisibleItemChildren(el: Element): Element[] {
  return Array.from(el.children).filter(c => !SKIP_TAGS.has(c.tagName) && isVisible(c))
}

export function indexInteractiveElements(): IndexedElement[] {
  const indexed: IndexedElement[] = []
  const visited = new Set<Element>()
  let idx = 0

  function isMatchableItem(el: Element): boolean {
    if (visited.has(el)) return false
    if (SKIP_TAGS.has(el.tagName)) return false
    if (!isVisible(el)) return false
    if (el.id === 'ai-assistant-container' || el.closest('#ai-assistant-container')) return false
    if (el.hasAttribute('data-ai-ref-id')) return false
    if (el.tagName === 'IMG') {
      const src = el.getAttribute('src')
      if (src && src.length > 0) return true
    }
    const role = getElementRole(el)
    const isInteractive = INTERACTIVE_TAGS.has(el.tagName) || INTERACTIVE_ROLES.has(role) || el.getAttribute('contenteditable') === 'true'
    const isHeading = HEADING_TAGS.has(el.tagName) || role === 'heading'
    const isLandmark = LANDMARK_ROLES.has(role)
    const name = getElementName(el)
    if (role === 'generic') {
      const hasIdentity = el.id || (typeof el.className === 'string' && el.className.trim().length > 0)
      return (isInteractive || isHeading || isLandmark || name.length > 0) && (name.length > 0 || hasIdentity)
    }
    return isInteractive || isHeading || isLandmark || name.length > 0
  }

  function getGroupKey(el: Element): string {
    const role = getElementRole(el)
    const tag = el.tagName
    const name = getElementName(el)
    const isInteractive = INTERACTIVE_TAGS.has(tag) || INTERACTIVE_ROLES.has(role) || el.getAttribute('contenteditable') === 'true'
    if (isInteractive) {
      return tag + '|' + role + '|' + name
    }
    return tag + '|' + role
  }

  function tryFoldListItems(items: Element[]): boolean {
    if (items.length < 3) return false

    const itemMatchables = items.map(item =>
      getVisibleItemChildren(item).filter(c => isMatchableItem(c))
    )

    const maxLen = Math.max(...itemMatchables.map(c => c.length))
    if (maxLen === 0) return false

    let foldedAny = false
    const listContainer = items[0].parentElement

    for (let pos = 0; pos < maxLen; pos++) {
      const posElements: Element[] = []
      let firstTag = ''
      let firstRole = ''

      for (let i = 0; i < items.length; i++) {
        const matchables = itemMatchables[i]
        if (pos < matchables.length) {
          const el = matchables[pos]
          const tag = el.tagName
          const role = getElementRole(el)
          if (posElements.length === 0) {
            firstTag = tag
            firstRole = role
          }
          if (tag === firstTag && role === firstRole) {
            posElements.push(el)
          }
        }
      }

      if (posElements.length < 3 || posElements.length / items.length < 0.6) continue

      const firstEl = posElements[0]
      const role = getElementRole(firstEl)
      const listCtx = listContainer ? computeParentContext(listContainer) : ''

      idx++
      indexed.push({
        index: idx,
        element: firstEl,
        elements: posElements,
        role,
        name: getElementName(firstEl),
        selector: buildShortSelector(firstEl),
        url: role === 'link' ? (firstEl.getAttribute('href') || undefined) : undefined,
        inputType: firstEl.tagName === 'INPUT' ? (firstEl as HTMLInputElement).type || undefined : undefined,
        isRepeated: true,
        repeatCount: posElements.length,
        parentContext: listCtx || computeParentContext(firstEl),
      })

      for (const el of posElements) visited.add(el)
      foldedAny = true
    }

    if (foldedAny) {
      for (const item of items) visited.add(item)
      for (const matchables of itemMatchables) {
        for (const el of matchables) {
          if (!visited.has(el)) visited.add(el)
        }
      }
    }

    return foldedAny
  }

  function isRegionMember(el: Element): boolean {
    if (SKIP_TAGS.has(el.tagName)) return false
    if (!isVisible(el)) return false
    if (el.id === 'ai-assistant-container' || el.closest('#ai-assistant-container')) return false
    if (el.tagName === 'IMG') {
      const src = el.getAttribute('src')
      if (src && src.length > 0) return true
    }
    const role = getElementRole(el)
    const hasIdentity = el.id || (typeof el.className === 'string' && el.className.trim().length > 0) || el.getAttribute('role')
    const isInteractive = INTERACTIVE_TAGS.has(el.tagName) || INTERACTIVE_ROLES.has(role) || el.getAttribute('contenteditable') === 'true'
    const isHeading = HEADING_TAGS.has(el.tagName) || role === 'heading'
    const isLandmark = LANDMARK_ROLES.has(role)
    const name = getElementName(el)
    const hasText = name.length > 0
    if (role === 'generic' && !hasIdentity && !isInteractive && !isHeading && !isLandmark && !hasText) {
      return false
    }
    return hasText || isInteractive || isHeading || isLandmark || hasIdentity
  }

  function collectFlatMatchables(container: Element, maxDepth: number, depth: number = 0): Element[] {
    if (depth > maxDepth) return []
    const result: Element[] = []
    for (const child of Array.from(container.children)) {
      if (SKIP_TAGS.has(child.tagName)) continue
      if (!isVisible(child)) continue
      if (isRegionMember(child)) {
        result.push(child)
      }
      result.push(...collectFlatMatchables(child, maxDepth, depth + 1))
    }
    return result
  }

  function detectRegionType(elements: Element[], clsStr: string, idStr: string, parentRole: string, parent: Element): { role: string; name: string } | null {
    const parentName = getElementName(parent)

    if (clsStr.includes('breadcrumb') || idStr.includes('breadcrumb')) {
      return { role: 'navigation', name: parentName || 'Breadcrumb' }
    }
    if (clsStr.includes('search') || idStr.includes('search') || parentRole === 'search') {
      return { role: 'search', name: parentName || 'Search Bar' }
    }
    if (clsStr.includes('filter') || idStr.includes('filter')) {
      return { role: 'form', name: parentName || 'Filter' }
    }
    if (clsStr.includes('tab') || idStr.includes('tab') || parentRole === 'tablist') {
      return { role: 'tablist', name: parentName || 'Tabs' }
    }
    if (clsStr.includes('detail') || clsStr.includes('info') || idStr.includes('detail') || idStr.includes('info')) {
      return { role: 'region', name: parentName || 'Info Panel' }
    }
    if (clsStr.includes('panel') || idStr.includes('panel')) {
      return { role: 'region', name: parentName || 'Info Panel' }
    }
    if (clsStr.includes('card') || idStr.includes('card')) {
      return { role: 'region', name: parentName || 'Card' }
    }
    if (clsStr.includes('nav') || idStr.includes('nav') || parentRole === 'navigation') {
      return { role: 'navigation', name: parentName || 'Navigation' }
    }

    const roles = elements.map(el => getElementRole(el))
    const tags = elements.map(el => el.tagName)
    const hasInput = tags.some(t => t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT')
    const hasButton = tags.some(t => t === 'BUTTON')

    if (hasInput && hasButton && elements.length <= 6) {
      return { role: 'search', name: parentName || 'Search Bar' }
    }

    if (roles.every(r => r === 'link' || r === 'text') && elements.length >= 3 && elements.length <= 15) {
      const avgTextLen = elements.reduce((sum, el) => sum + (getElementName(el).length || 0), 0) / elements.length
      if (avgTextLen <= 20) {
        return { role: 'navigation', name: parentName || 'Navigation' }
      }
    }

    const namedCount = elements.filter(el => {
      const name = getElementName(el)
      return name.length > 0 && name.length <= 30
    }).length
    if (namedCount >= 3 && elements.length >= 5 && elements.length <= 30) {
      return { role: 'region', name: parentName || 'Info Panel' }
    }

    const inputCount = tags.filter(t => t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT').length
    if (inputCount >= 2 && elements.length >= 3 && elements.length <= 20) {
      return { role: 'form', name: parentName || 'Form' }
    }

    const textCount = roles.filter(r => r === 'text' || r === 'generic').length
    if (textCount >= 4 && elements.length >= 5 && elements.length <= 30) {
      return { role: 'region', name: parentName || 'Info Panel' }
    }

    return null
  }

  function tryFoldRegion(parent: Element): boolean {
    if (parent.tagName === 'BODY' || parent.tagName === 'HTML') return false

    const parentRole = getElementRole(parent)
    const largeRoles = new Set(['main', 'banner', 'contentinfo', 'complementary'])
    if (largeRoles.has(parentRole)) return false

    const cls = (parent as HTMLElement).className
    const id = (parent as HTMLElement).id
    const clsStr = typeof cls === 'string' ? cls.toLowerCase() : ''
    const idStr = id ? id.toLowerCase() : ''

    const regionElements = collectFlatMatchables(parent, 4)
    if (regionElements.length < 3 || regionElements.length > 30) return false

    const rects = regionElements.map(el => {
      try { return el.getBoundingClientRect() } catch { return { width: 0, height: 0, top: 0, left: 0 } }
    }).filter(r => r.width > 0)
    if (rects.length < 3) return false
    const topYs = rects.map(r => r.top)
    const leftXs = rects.map(r => r.left)
    const spreadY = Math.max(...topYs) - Math.min(...topYs)
    const spreadX = Math.max(...leftXs) - Math.min(...leftXs)
    if (spreadY > window.innerHeight * 0.7 || spreadX > window.innerWidth * 0.9) return false

    const regionType = detectRegionType(regionElements, clsStr, idStr, parentRole, parent)
    if (!regionType) return false

    idx++
    indexed.push({
      index: idx,
      element: regionElements[0],
      elements: regionElements,
      role: regionType.role,
      name: regionType.name,
      selector: buildShortSelector(regionElements[0]),
      isRepeated: true,
      repeatCount: regionElements.length,
      parentContext: computeParentContext(parent),
    })

    for (const el of regionElements) visited.add(el)
    return true
  }

  function processChildren(parent: Element) {
    if (visited.has(parent)) return

    if (tryFoldRegion(parent)) return

    const children = Array.from(parent.children).filter(c => !SKIP_TAGS.has(c.tagName) && isVisible(c))

    if (children.length >= 3) {
      const listItems = children.filter(c => isListItemContainer(c))
      if (listItems.length >= 3 && listItems.length / children.length > 0.5) {
        const folded = tryFoldListItems(listItems)
        if (folded) {
          const nonListItems = children.filter(c => !isListItemContainer(c))
          for (const child of nonListItems) {
            if (!isMatchableItem(child) && !visited.has(child)) {
              processChildren(child)
            }
          }
          return
        }
      }
    }

    const groups: { key: string; items: Element[] }[] = []
    let curKey = ''
    let curGroup: Element[] = []

    for (const child of children) {
      if (!isMatchableItem(child)) continue
      const key = getGroupKey(child)
      if (key === curKey && curGroup.length > 0) {
        curGroup.push(child)
      } else {
        if (curGroup.length > 0) groups.push({ key: curKey, items: curGroup })
        curKey = key
        curGroup = [child]
      }
    }
    if (curGroup.length > 0) groups.push({ key: curKey, items: curGroup })

    for (const group of groups) {
      if (group.items.length >= 4) {
        const first = group.items[0]
        if (!visited.has(first)) {
          visited.add(first)
          idx++
          const role = getElementRole(first)
          indexed.push({
            index: idx,
            element: first,
            role,
            name: getElementName(first),
            selector: buildShortSelector(first),
            url: role === 'link' ? (first.getAttribute('href') || undefined) : undefined,
            inputType: first.tagName === 'INPUT' ? (first as HTMLInputElement).type || undefined : undefined,
            isRepeated: true,
            repeatCount: group.items.length,
            parentContext: computeParentContext(first),
          })
        }
        for (const item of group.items) {
          visited.add(item)
          processChildren(item)
        }
      } else {
        for (const item of group.items) {
          if (!isMatchableItem(item)) continue
          if (visited.has(item)) continue
          visited.add(item)
          idx++
          const role = getElementRole(item)
          indexed.push({
            index: idx,
            element: item,
            role,
            name: getElementName(item),
            selector: buildShortSelector(item),
            url: role === 'link' ? (item.getAttribute('href') || undefined) : undefined,
            inputType: item.tagName === 'INPUT' ? (item as HTMLInputElement).type || undefined : undefined,
            parentContext: computeParentContext(item),
          })
          processChildren(item)
        }
      }
    }

    for (const child of children) {
      if (!isMatchableItem(child) && !visited.has(child)) {
        processChildren(child)
      }
    }
  }

  processChildren(document.body)
  return indexed
}

export function formatIndexedList(indexed: IndexedElement[]): string {
  let result = ''
  for (const item of indexed) {
    const name = item.name ? ` "${item.name}"` : ''
    const interactive = (INTERACTIVE_TAGS.has(item.element.tagName) || INTERACTIVE_ROLES.has(item.role) || item.element.getAttribute('contenteditable') === 'true') ? ' *' : ''
    let extra = ''
    if (item.url) {
      extra = ' →' + (item.url.length > 60 ? item.url.substring(0, 57) + '...' : item.url)
    }
    if (item.inputType && item.inputType !== 'text') {
      extra += ` [type=${item.inputType}]`
    }
    if (item.isRepeated && item.repeatCount) {
      extra += ` ...×${item.repeatCount}`
    }

    if (item.elements && item.elements.length > 1) {
      const childRoles = item.elements.map(el => getElementRole(el))
      const uniqueRoles = [...new Set(childRoles)]
      if (uniqueRoles.length > 1 || item.role === 'search' || item.role === 'navigation' || item.role === 'region' || item.role === 'form') {
        const summary = uniqueRoles.slice(0, 4).join(', ')
        extra += ` {${summary}${uniqueRoles.length > 4 ? ', ...' : ''}}`
      }
    }

    const el = item.element
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      const val = (el as HTMLInputElement).value
      if (val) extra += ` [value="${val.substring(0, 30)}"]`
    }
    if ((el as HTMLInputElement).disabled || el.getAttribute('aria-disabled') === 'true') {
      extra += ' [disabled]'
    }
    if (el.tagName === 'INPUT') {
      const inputType = (el as HTMLInputElement).type
      if ((inputType === 'checkbox' || inputType === 'radio') && (el as HTMLInputElement).checked) {
        extra += ' [checked]'
      }
    }
    const ariaChecked = el.getAttribute('aria-checked')
    if (ariaChecked === 'true') {
      extra += ' [checked]'
    }

    const context = item.parentContext ? ` (位于: ${item.parentContext})` : ''
    result += `[${item.index}] ${item.role}${name}${extra}${interactive}${context}\n`
  }
  return result
}
