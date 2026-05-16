import { useRef, useCallback } from 'react'
import type { RefData } from '@/types/ref'

export function useRefMarkers() {
  const refMarkersRef = useRef<Map<string, { marker: HTMLDivElement; element: Element }>>(new Map())

  const createRefMarker = useCallback((element: Element, label: string, refId: string) => {
    const marker = document.createElement('div')
    marker.className = 'ai-ref-marker'
    marker.dataset.refId = refId
    marker.textContent = label
    element.setAttribute('data-ai-ref-id', refId)
    ;(element as HTMLElement).style.outline = '2px solid #4caf50'
    ;(element as HTMLElement).style.outlineOffset = '-2px'
    let rafId: number | null = null
    let lastTop = 0, lastLeft = 0
    function updatePosition() {
      const rect = element.getBoundingClientRect()
      const markerTop = rect.top - 20
      const markerLeft = rect.left
      if (Math.abs(markerTop - lastTop) > 0.5 || Math.abs(markerLeft - lastLeft) > 0.5) {
        marker.style.top = markerTop + 'px'
        marker.style.left = markerLeft + 'px'
        lastTop = markerTop
        lastLeft = markerLeft
      }
      rafId = requestAnimationFrame(updatePosition)
    }
    document.body.appendChild(marker)
    updatePosition()
    ;(marker as any)._stopUpdate = () => { if (rafId) cancelAnimationFrame(rafId) }
    refMarkersRef.current.set(refId, { marker, element })
  }, [])

  const removeRefMarker = useCallback((refId: string) => {
    const data = refMarkersRef.current.get(refId)
    if (data) {
      if ((data.marker as any)._stopUpdate) (data.marker as any)._stopUpdate()
      data.marker.remove()
      data.element.removeAttribute('data-ai-ref-id')
      ;(data.element as HTMLElement).style.outline = ''
      refMarkersRef.current.delete(refId)
    }
  }, [])

  return { refMarkersRef, createRefMarker, removeRefMarker }
}