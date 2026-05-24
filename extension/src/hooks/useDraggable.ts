import { useEffect, useRef, useCallback } from 'react'

/**
 * Make `elementRef` draggable by dragging on `handleRef`.
 *
 * `enabled` (default true) controls whether the listener should currently
 * be attached. Setting it from false → true re-runs the attachment effect,
 * which is what lets the hook work for elements that mount lazily (e.g.
 * AgentPanel — its handle DOM only exists once visible === true).
 *
 * `enabled` must be wired by callers that conditionally render the panel;
 * existing callers that always render their panel can omit it.
 */
export function useDraggable(
  elementRef: React.RefObject<HTMLElement | null>,
  handleRef: React.RefObject<HTMLElement | null>,
  enabled: boolean = true,
) {
  const dragState = useRef({
    started: false,
    startX: 0,
    startY: 0,
    initialLeft: 0,
    initialTop: 0,
  })

  const handleMouseDown = useCallback((e: MouseEvent) => {
    if (!elementRef.current || !handleRef.current) return
    const tag = (e.target as HTMLElement).tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return
    // Don't capture drags initiated on header action buttons (they may be
    // <span> wrappers around svgs); check for explicit cursor:pointer hints.
    const target = e.target as HTMLElement
    if (target.closest('button')) return

    dragState.current.started = false
    dragState.current.startX = e.clientX
    dragState.current.startY = e.clientY

    const rect = elementRef.current.getBoundingClientRect()
    dragState.current.initialLeft = rect.left
    dragState.current.initialTop = rect.top

    const onMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - dragState.current.startX
      const deltaY = moveEvent.clientY - dragState.current.startY

      if (!dragState.current.started && (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5)) {
        dragState.current.started = true
        if (elementRef.current) {
          elementRef.current.style.right = 'auto'
          elementRef.current.style.bottom = 'auto'
        }
      }

      if (dragState.current.started && elementRef.current) {
        let newLeft = Math.max(0, Math.min(dragState.current.initialLeft + deltaX, window.innerWidth - elementRef.current.offsetWidth))
        let newTop = Math.max(0, Math.min(dragState.current.initialTop + deltaY, window.innerHeight - elementRef.current.offsetHeight))
        elementRef.current.style.left = newLeft + 'px'
        elementRef.current.style.top = newTop + 'px'
      }
    }

    const onUp = () => {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }

    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }, [elementRef, handleRef])

  useEffect(() => {
    if (!enabled) return
    const handle = handleRef.current
    if (!handle) return
    handle.addEventListener('mousedown', handleMouseDown as any)
    return () => {
      handle.removeEventListener('mousedown', handleMouseDown as any)
    }
  }, [handleRef, handleMouseDown, enabled])
}
