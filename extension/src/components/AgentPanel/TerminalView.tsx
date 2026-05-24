import { useEffect, useRef } from 'react'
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

export default function TerminalView({
  items, busy, onApprove, onReject, onToggleTool, onAskUserSubmit, onOpenScriptManager,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickToBottomRef = useRef(true)

  // Track whether the user has scrolled up — if so, stop auto-sticking.
  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const distance = el.scrollHeight - (el.scrollTop + el.clientHeight)
    stickToBottomRef.current = distance < 60
  }

  useEffect(() => {
    if (!stickToBottomRef.current) return
    const el = scrollRef.current
    if (!el) return
    // Defer one frame so newly inserted DOM is measured.
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight
    })
  }, [items, busy])

  if (items.length === 0) {
    return (
      <div id="ai-agent-terminal" ref={scrollRef} onScroll={onScroll}>
        <div className="agent-empty">
          <div className="agent-empty-logo">opencode·agent</div>
          <div>Describe a goal — the agent will explore the page, gather evidence with tools, and write a UserScript.</div>
          <div className="agent-empty-hint">
            <code>page_snapshot</code> &nbsp; <code>query_element</code> &nbsp; <code>read_text</code> &nbsp;
            <code>list_network_requests</code> &nbsp; <code>get_storage</code> &nbsp;
            <code>click_element</code> &nbsp; <code>fill_input</code> &nbsp; <code>run_script</code> &nbsp;
            <code>ask_user</code> &nbsp; <code>save_userscript</code>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div id="ai-agent-terminal" ref={scrollRef} onScroll={onScroll}>
      {items.map(it => {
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
      })}
    </div>
  )
}
