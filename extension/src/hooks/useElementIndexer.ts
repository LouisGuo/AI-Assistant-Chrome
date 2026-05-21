import { useRef, useCallback } from 'react'
import type { IndexedElement } from '@/utils/dom-walker'

export function useElementIndexer() {
  const labelsRef = useRef<{ label: HTMLDivElement; element: Element }[]>([])
  const indexedRef = useRef<IndexedElement[]>([])
  const rafRef = useRef<number | null>(null)

  const stopPositionUpdates = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const clearIndexing = useCallback(() => {
    stopPositionUpdates()

    for (const { label } of labelsRef.current) {
      label.remove()
    }
    labelsRef.current = []

    for (const item of indexedRef.current) {
      const targets = item.elements && item.elements.length > 0 ? item.elements : [item.element]
      for (const el of targets) {
        if (el && el.parentElement) {
          el.removeAttribute('data-ai-index')
        }
      }
    }
    indexedRef.current = []
  }, [stopPositionUpdates])

  const startIndexing = useCallback((indexed: IndexedElement[]) => {
    clearIndexing()

    indexedRef.current = indexed

    for (const item of indexed) {
      const targets = item.elements && item.elements.length > 0 ? item.elements : [item.element]
      const isRepeated = item.isRepeated && item.repeatCount

      for (let i = 0; i < targets.length; i++) {
        const el = targets[i]
        if (!el || !el.parentElement) continue
        if (el.id === 'ai-assistant-container' || el.closest('#ai-assistant-container')) continue

        el.setAttribute('data-ai-index', String(item.index))

        const label = document.createElement('div')
        label.className = 'ai-element-index-label'
        if (i === 0 && isRepeated) {
          label.textContent = `${item.index} (×${item.repeatCount})`
        } else {
          label.textContent = String(item.index)
        }
        label.setAttribute('data-ai-index-label', String(item.index))

        const rect = el.getBoundingClientRect()
        label.style.top = (rect.top + window.scrollY - 16) + 'px'
        label.style.left = (rect.left + window.scrollX) + 'px'

        document.body.appendChild(label)
        labelsRef.current.push({ label, element: el })
      }
    }

    function updatePositions() {
      for (const { label, element } of labelsRef.current) {
        if (!element || !element.parentElement) continue
        const rect = element.getBoundingClientRect()
        label.style.top = (rect.top + window.scrollY - 16) + 'px'
        label.style.left = (rect.left + window.scrollX) + 'px'
      }
      rafRef.current = requestAnimationFrame(updatePositions)
    }
    updatePositions()
  }, [clearIndexing])

  const getIndexMap = useCallback((): Map<number, Element> => {
    const map = new Map<number, Element>()
    for (const item of indexedRef.current) {
      map.set(item.index, item.element)
    }
    return map
  }, [])

  return { startIndexing, clearIndexing, getIndexMap }
}
