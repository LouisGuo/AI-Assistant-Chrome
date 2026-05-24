import { useState, useEffect, useRef, useCallback } from 'react'

const TEXT_RENDER_PACE_MS = 24
const TEXT_RENDER_SNAP = /[\s.,!?;:)\]\n]/

function step(size: number) {
  if (size <= 12) return 2
  if (size <= 48) return 4
  if (size <= 96) return 8
  return Math.min(24, Math.ceil(size / 8))
}

function nextRevealIndex(text: string, start: number): number {
  const end = Math.min(text.length, start + step(text.length - start))
  const max = Math.min(text.length, end + 8)
  for (let i = end; i < max; i++) {
    if (TEXT_RENDER_SNAP.test(text[i] ?? '')) return i + 1
  }
  return end
}

export function usePacedValue(text: string, streaming: boolean): string {
  const [shown, setShown] = useState(text)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shownRef = useRef(text)

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const sync = useCallback((value: string) => {
    shownRef.current = value
    setShown(value)
  }, [])

  const run = useCallback(() => {
    timerRef.current = null
    const full = text
    if (!streaming) {
      sync(full)
      return
    }
    if (!full.startsWith(shownRef.current) || full.length <= shownRef.current.length) {
      sync(full)
      return
    }
    const end = nextRevealIndex(full, shownRef.current.length)
    sync(full.slice(0, end))
    if (end < full.length) {
      timerRef.current = setTimeout(run, TEXT_RENDER_PACE_MS)
    }
  }, [text, streaming, sync])

  useEffect(() => {
    if (!streaming) {
      clearTimer()
      sync(text)
      return
    }
    if (!text.startsWith(shownRef.current) || text.length < shownRef.current.length) {
      clearTimer()
      sync(text)
      return
    }
    if (text.length === shownRef.current.length || timerRef.current) return
    timerRef.current = setTimeout(run, TEXT_RENDER_PACE_MS)

    return () => {
      clearTimer()
    }
  }, [text, streaming, sync, run, clearTimer])

  return shown
}
