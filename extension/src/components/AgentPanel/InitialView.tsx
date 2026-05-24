import { useEffect, useRef } from 'react'

function shortHostPath(url: string): string {
  try {
    const u = new URL(url)
    let p = u.hostname + u.pathname.replace(/\/$/, '')
    if (p.length > 60) p = p.slice(0, 57) + '…'
    return '~/' + p
  } catch {
    return url || '~/unknown'
  }
}

interface Props {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  busy: boolean
  disabledReason?: string
  providerLabel: { model: string; vendor: string }
  url: string
}

export default function InitialView({
  value, onChange, onSend, busy, disabledReason, providerLabel, url,
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 200) + 'px'
  }, [value])

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (busy) return
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (value.trim() && !disabledReason) onSend()
    }
  }

  const canSend = !busy && !disabledReason && value.trim().length > 0

  return (
    <div className="agent-initial">
      <div className="agent-initial-body">
        <div className="agent-initial-logo">Prompt Monkey</div>

        <div className="agent-initial-input-box">
          <textarea
            ref={ref}
            className="agent-initial-textarea"
            value={value}
            placeholder={disabledReason || '描述你想要的功能，例如：帮我自动计算页面上的上次交易时间和挂牌时间差多久'}
            onChange={e => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            disabled={busy || !!disabledReason}
            rows={1}
          />
          <div className="agent-initial-input-meta">
            <span className="agent-provider-label">
              <span className="lbl-prefix">Build</span>
              <span className="lbl-sep">·</span>
              <span className="lbl-model">{providerLabel.model || '(no model)'}</span>
              <span className="lbl-vendor">{providerLabel.vendor}</span>
            </span>
          </div>
        </div>

        <div className="agent-initial-hints">
          <span>Shift+Enter newline</span>
        </div>
      </div>

      <div className="agent-initial-statusbar">
        <span className="agent-initial-status-path" title={url}>{shortHostPath(url)}</span>
        <span className="agent-initial-status-version">v1.0 alpha</span>
      </div>
    </div>
  )
}
