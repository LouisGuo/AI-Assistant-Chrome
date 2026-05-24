import { useEffect, useRef, useCallback } from 'react'
import type { TranscriptItem } from './types'
import { UserMessage, AssistantMessage } from './MessageBlock'
import ToolCallCard from './ToolCallCard'
import AskUserCard from './AskUserCard'

interface Props {
  items: TranscriptItem[]
  busy: boolean
  onApprove?: (id: string) => void
  onReject?: (id: string) => void
  onToggleTool?: (id: string) => void
  onAskUserSubmit: (id: string, answer: string) => void
  onOpenScriptManager?: () => void
}

const BOTTOM_THRESHOLD = 60

export default function TerminalView({
  items, busy, onApprove, onReject, onToggleTool, onAskUserSubmit, onOpenScriptManager,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const userScrolledRef = useRef(false)
  const autoScrollRef = useRef<{ top: number; time: number } | null>(null)
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const distanceFromBottom = useCallback((el: HTMLElement) => {
    return el.scrollHeight - el.clientHeight - el.scrollTop
  }, [])

  const canScroll = useCallback((el: HTMLElement) => {
    return el.scrollHeight - el.clientHeight > 1
  }, [])

  const markAuto = useCallback((el: HTMLElement) => {
    autoScrollRef.current = {
      top: Math.max(0, el.scrollHeight - el.clientHeight),
      time: Date.now(),
    }
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current)
    }
    autoTimerRef.current = setTimeout(() => {
      autoScrollRef.current = null
      autoTimerRef.current = null
    }, 1500)
  }, [])

  const isAutoScroll = useCallback((el: HTMLElement) => {
    const a = autoScrollRef.current
    if (!a) return false
    if (Date.now() - a.time > 1500) {
      autoScrollRef.current = null
      return false
    }
    return Math.abs(el.scrollTop - a.top) < 2
  }, [])

  const scrollToBottomNow = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollRef.current
    if (!el) return
    markAuto(el)
    if (behavior === 'smooth') {
      el.scrollTo({ top: el.scrollHeight, behavior })
    } else {
      el.scrollTop = el.scrollHeight
    }
  }, [markAuto])

  const scrollToBottom = useCallback((force: boolean) => {
    if (!force && !busy) return
    if (force && userScrolledRef.current) userScrolledRef.current = false

    const el = scrollRef.current
    if (!el) return
    if (!force && userScrolledRef.current) return

    const distance = distanceFromBottom(el)
    if (distance < 2) {
      markAuto(el)
      return
    }
    scrollToBottomNow('auto')
  }, [busy, distanceFromBottom, markAuto, scrollToBottomNow])

  const stopFollowing = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    if (!canScroll(el)) {
      if (userScrolledRef.current) userScrolledRef.current = false
      return
    }
    if (userScrolledRef.current) return
    userScrolledRef.current = true
  }, [canScroll])

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    if (!canScroll(el)) {
      if (userScrolledRef.current) userScrolledRef.current = false
      return
    }
    if (distanceFromBottom(el) < BOTTOM_THRESHOLD) {
      if (userScrolledRef.current) userScrolledRef.current = false
      return
    }
    if (!userScrolledRef.current && isAutoScroll(el)) {
      scrollToBottom(false)
      return
    }
    stopFollowing()
  }, [canScroll, distanceFromBottom, isAutoScroll, scrollToBottom, stopFollowing])

  const handleWheel = useCallback((e: WheelEvent) => {
    if (e.deltaY >= 0) return
    // If the user is scrolling within a nested scrollable region, ignore.
    const target = e.target instanceof Element ? e.target : undefined
    const nested = target?.closest('[data-scrollable]')
    const el = scrollRef.current
    if (el && nested && nested !== el) return
    stopFollowing()
  }, [stopFollowing])

  const handleSelection = useCallback(() => {
    if (!busy) return
    const selection = window.getSelection()
    if (selection && selection.toString().length > 0) {
      stopFollowing()
    }
  }, [busy, stopFollowing])

  // ResizeObserver: lock bottom while streaming if user hasn't scrolled up.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (!busy) return
        if (userScrolledRef.current) return
        scrollToBottom(false)
      })
      if (contentRef.current) ro.observe(contentRef.current)
    }
    return () => {
      if (ro && contentRef.current) ro.unobserve(contentRef.current)
    }
  }, [busy, scrollToBottom])

  // Auto-stick on new items / busy changes.
  useEffect(() => {
    if (userScrolledRef.current) return
    const el = scrollRef.current
    if (!el) return
    scrollToBottomNow('auto')
  }, [items, busy, scrollToBottomNow])

  // Event listeners
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.addEventListener('scroll', handleScroll, { passive: true })
    el.addEventListener('wheel', handleWheel, { passive: true })
    document.addEventListener('selectionchange', handleSelection)
    return () => {
      el.removeEventListener('scroll', handleScroll)
      el.removeEventListener('wheel', handleWheel)
      document.removeEventListener('selectionchange', handleSelection)
    }
  }, [handleScroll, handleWheel, handleSelection])

  // Cleanup timers
  useEffect(() => {
    return () => {
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current)
    }
  }, [])

  const renderItems = items.map(it => {
    switch (it.kind) {
      case 'user':
        return <UserMessage key={it.id} item={it} />
      case 'assistant':
        return <AssistantMessage key={it.id} item={it} />
      case 'tool':
        return (
          <ToolCallCard
            key={it.id}
            item={it}
            onApprove={onApprove}
            onReject={onReject}
            onToggle={onToggleTool}
          />
        )
      case 'ask':
        return <AskUserCard key={it.id} item={it} onSubmit={onAskUserSubmit} />
      case 'saved':
        return (
          <div className="agent-saved-card" key={it.id}>
            <span className="agent-saved-icon">✓</span>
            <span>Saved to</span>
            <span className="agent-saved-filename">{it.filename}</span>
            {onOpenScriptManager && (
              <button className="agent-saved-link" onClick={onOpenScriptManager}>Open</button>
            )}
          </div>
        )
      case 'finish':
        if (it.reason === 'stop' || it.reason === 'tool_terminal') return null
        return (
          <div key={it.id} className={`agent-finish ${it.reason}`}>
            {it.reason === 'abort' && 'Interrupted by user'}
            {it.reason === 'step_limit' && 'Step limit reached — consider increasing it in settings'}
            {it.reason === 'error' && 'Run ended with an error'}
          </div>
        )
    }
  })

  if (items.length === 0) {
    return (
      <div id="ai-agent-terminal" ref={scrollRef}>
        <div className="agent-empty">
          <div className="agent-empty-logo">opencode·agent</div>
        </div>
      </div>
    )
  }

  return (
    <div id="ai-agent-terminal" ref={scrollRef}>
      <div ref={contentRef}>
        {renderItems}
      </div>
    </div>
  )
}
