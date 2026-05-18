import { useEffect, useState, useRef } from 'react'

export function useElementPicker(onStop?: () => void) {
  const [elementPickerActive, setElementPickerActive] = useState(false)
  const [highlightedElement, setHighlightedElement] = useState<Element | null>(null)
  const [highlightedSelector, setHighlightedSelector] = useState('')
  const [elementPanelEl, setElementPanelEl] = useState<Element | null>(null)
  const [showElementPanel, setShowElementPanel] = useState(false)
  const currentHighlightedRef = useRef<Element | null>(null)
  const onStopRef = useRef(onStop)
  onStopRef.current = onStop

  useEffect(() => {
    if (!elementPickerActive) return

    document.body.style.cursor = 'crosshair'

    const overlay = document.createElement('div')
    overlay.id = 'ai-element-picker-overlay'
    overlay.className = 'ai-element-picker-overlay'
    document.body.appendChild(overlay)

    const tooltip = document.createElement('div')
    tooltip.id = 'ai-element-picker-tooltip'
    tooltip.className = 'ai-element-picker-tooltip'
    document.body.appendChild(tooltip)

    const handleClick = (e: MouseEvent) => {
      const composedPath = e.composedPath()
      const isInAssistant = composedPath.some((target) => target instanceof Element && target.id === 'ai-assistant-container')
      if (isInAssistant) return
      e.preventDefault(); e.stopPropagation()
      const el = document.elementFromPoint(e.clientX, e.clientY) as Element
      if (!el || el.id === 'ai-element-picker-overlay' || el.id === 'ai-element-picker-tooltip') return
      setElementPickerActive(false)
      setElementPanelEl(el)
      setShowElementPanel(true)
      if (currentHighlightedRef.current && !currentHighlightedRef.current.hasAttribute('data-ai-ref-id')) {
        (currentHighlightedRef.current as HTMLElement).style.outline = ''
        ;(currentHighlightedRef.current as HTMLElement).style.outlineOffset = ''
      }
      onStopRef.current?.()
    }

    const handleMouseMove = (e: MouseEvent) => {
      const composedPath = e.composedPath()
      const isInAssistant = composedPath.some((target) => target instanceof Element && target.id === 'ai-assistant-container')
      e.stopPropagation()
      const el = document.elementFromPoint(e.clientX, e.clientY) as Element
      if (!el || el.id === 'ai-element-picker-overlay' || el.id === 'ai-element-picker-tooltip' || isInAssistant) {
if (currentHighlightedRef.current && !currentHighlightedRef.current.hasAttribute('data-ai-ref-id')) {
        (currentHighlightedRef.current as HTMLElement).style.outline = ''
        ;(currentHighlightedRef.current as HTMLElement).style.outlineOffset = ''
      }
      currentHighlightedRef.current = null
        setHighlightedElement(null)
        setHighlightedSelector('')
        tooltip.style.display = 'none'
        return
      }
      if (currentHighlightedRef.current && currentHighlightedRef.current !== el && !currentHighlightedRef.current.hasAttribute('data-ai-ref-id')) {
        (currentHighlightedRef.current as HTMLElement).style.outline = ''
        ;(currentHighlightedRef.current as HTMLElement).style.outlineOffset = ''
      }
      if (!el.hasAttribute('data-ai-ref-id')) {
        (el as HTMLElement).style.outline = '2px solid #667eea'
        ;(el as HTMLElement).style.outlineOffset = '-2px'
      }
      currentHighlightedRef.current = el
      setHighlightedElement(el)

      const tagName = el.tagName.toLowerCase()
      const id = (el as any).id ? '#' + (el as any).id : ''
      const classes = el.className && typeof el.className === 'string' ? '.' + (el.className as string).split(' ').filter((c: string) => c).join('.') : ''
      const selector = tagName + id + classes
      setHighlightedSelector(selector)
      tooltip.textContent = selector
      tooltip.style.display = 'block'
      tooltip.style.left = (e.clientX + 15) + 'px'
      tooltip.style.top = (e.clientY + 15) + 'px'
      const rect = tooltip.getBoundingClientRect()
      if (rect.right > window.innerWidth) {
        tooltip.style.left = (e.clientX - rect.width - 15) + 'px'
      }
      if (rect.bottom > window.innerHeight) {
        tooltip.style.top = (e.clientY - rect.height - 15) + 'px'
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setElementPickerActive(false)
        onStopRef.current?.()
      }
    }

    document.addEventListener('mousemove', handleMouseMove, true)
    document.addEventListener('click', handleClick, true)
    document.addEventListener('keydown', handleKeyDown, true)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove, true)
      document.removeEventListener('click', handleClick, true)
      document.removeEventListener('keydown', handleKeyDown, true)
      overlay.remove()
      tooltip.remove()
      document.body.style.cursor = ''
      if (currentHighlightedRef.current && !currentHighlightedRef.current.hasAttribute('data-ai-ref-id')) {
        (currentHighlightedRef.current as HTMLElement).style.outline = ''
        ;(currentHighlightedRef.current as HTMLElement).style.outlineOffset = ''
      }
    }
  }, [elementPickerActive])

  return {
    elementPickerActive, setElementPickerActive,
    highlightedElement, highlightedSelector,
    elementPanelEl,
    showElementPanel, setShowElementPanel,
  }
}