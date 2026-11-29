import { useEffect, useRef } from 'react'

interface Props {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  onAbort: () => void
  busy: boolean
  escConfirm?: boolean
  /** Disabled when configuration is missing (no apiKey, etc). */
  disabledReason?: string
  providerLabel: { model: string; vendor: string }
  totalTokens: number
}

export default function InputBar({
  value, onChange, onSend, onAbort, busy, escConfirm, disabledReason, providerLabel, totalTokens,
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

  return (
    <div id="ai-agent-inputbar">
      <div className="agent-input-box">
        <textarea
          ref={ref}
          className="agent-input-textarea"
          value={value}
          placeholder={disabledReason
            ? disabledReason
            : (busy
                ? (escConfirm ? 'Press Esc again to stop' : 'Working… Press Esc to stop')
                : '描述你想让 Agent 完成的任务，例如：统计当前页面有多少个输入框')}
          onChange={e => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={busy || !!disabledReason}
          rows={1}
        />
        <div className="agent-input-box-meta">
          <span className="agent-provider-label">
            <span className="lbl-prefix">Build</span>
            <span className="lbl-sep">·</span>
            <span className="lbl-model">{providerLabel.model || '(no model)'}</span>
            <span className="lbl-vendor">{providerLabel.vendor}</span>
          </span>
        </div>
      </div>

      <div className={`agent-input-row${busy ? ' busy' : ''}`}>
        <span className="agent-input-hint-left">
          {busy && (
            <>
              <span className="agent-busy-dots">
                <span /><span /><span /><span /><span />
              </span>
              <span className={escConfirm ? 'agent-esc-confirm' : ''}>
                {escConfirm ? 'Press Esc again to stop' : 'esc interrupt'}
              </span>
            </>
          )}
        </span>
        <span className="agent-input-hint-right">
          <span>{(totalTokens / 1000).toFixed(1)}k tokens · </span>
          <span>Shift+Enter newline</span>
        </span>
      </div>
    </div>
  )
}
