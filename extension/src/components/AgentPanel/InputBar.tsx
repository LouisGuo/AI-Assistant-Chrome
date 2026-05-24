import { useEffect, useRef } from 'react'

interface Props {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  onAbort: () => void
  busy: boolean
  /** Disabled when configuration is missing (no apiKey, etc). */
  disabledReason?: string
  providerLabel: { model: string; vendor: string }
}

export default function InputBar({
  value, onChange, onSend, onAbort, busy, disabledReason, providerLabel,
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)

  // Auto-resize on content change.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
  }, [value])

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (busy) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onAbort()
      }
      return
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (value.trim() && !disabledReason) onSend()
    }
  }

  const canSend = !busy && !disabledReason && value.trim().length > 0

  return (
    <div id="ai-agent-inputbar">
      <textarea
        ref={ref}
        className="agent-input-textarea"
        value={value}
        placeholder={disabledReason
          ? disabledReason
          : (busy ? 'Working… press Esc to interrupt' : 'Ask the agent to build a UserScript (Enter to send, Shift+Enter for newline)')}
        onChange={e => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        disabled={busy || !!disabledReason}
        rows={1}
      />
      <div className="agent-input-meta">
        <span className="agent-provider-label">
          <span className="lbl-prefix">Build</span>
          <span className="lbl-model">{providerLabel.model || '(no model)'}</span>
          <span className="lbl-vendor">· {providerLabel.vendor}</span>
        </span>
        <span className="agent-input-spacer" />
        {busy ? (
          <>
            <span className="agent-input-hint">esc interrupt</span>
            <button className="agent-input-abort" onClick={onAbort}>Stop</button>
          </>
        ) : (
          <>
            <span className="agent-input-hint">Enter send · Shift+Enter newline</span>
            <button className="agent-input-send" disabled={!canSend} onClick={onSend}>Send</button>
          </>
        )}
      </div>
    </div>
  )
}
