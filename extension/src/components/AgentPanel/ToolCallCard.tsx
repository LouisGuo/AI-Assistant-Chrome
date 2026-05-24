import { useState } from 'react'
import type { ToolCallItem } from './types'

interface Props {
  item: ToolCallItem
  onApprove?: (toolCallId: string) => void
  onReject?: (toolCallId: string) => void
  onToggle?: (toolCallId: string) => void
}

function shortenArgs(argsBuf: string, max: number = 60): string {
  const s = (argsBuf || '').replace(/\s+/g, ' ').trim()
  if (!s || s === '{}') return ''
  if (s.length <= max) return s
  return s.slice(0, max - 1) + '…'
}

function prettyJson(buf: string): string {
  try {
    return JSON.stringify(JSON.parse(buf || '{}'), null, 2)
  } catch {
    return buf || '{}'
  }
}

function statusLabel(s: ToolCallItem['status']): string {
  switch (s) {
    case 'streaming': return '…'
    case 'await_approval': return 'awaiting approval'
    case 'running': return 'running'
    case 'done': return 'done'
    case 'rejected': return 'rejected'
  }
}

export default function ToolCallCard({ item, onApprove, onReject, onToggle }: Props) {
  const [localExpanded, setLocalExpanded] = useState<boolean>(item.expanded)
  const expanded = onToggle ? item.expanded : localExpanded
  const toggle = () => {
    if (onToggle) onToggle(item.id)
    else setLocalExpanded(v => !v)
  }

  const preview = item.result?.preview || ''
  const error = item.result?.error || ''

  return (
    <div className="agent-tool-card">
      <div className="agent-tool-head" onClick={toggle}>
        <span className="agent-tool-marker">*</span>
        <span className="agent-tool-name">{item.name || '(pending)'}</span>
        <span className="agent-tool-args">{shortenArgs(item.argsBuf)}</span>
        <span className={`agent-tool-status ${item.status === 'done' && item.result?.ok === false ? 'err' : item.status}`}>
          {statusLabel(item.status)}
        </span>
      </div>

      {expanded && (
        <div className="agent-tool-body">
          <div style={{ opacity: 0.7, marginBottom: 2 }}>args:</div>
          <pre>{prettyJson(item.argsBuf)}</pre>

          {item.result && (
            <>
              <div style={{ opacity: 0.7, marginTop: 8, marginBottom: 2 }}>result:</div>
              <pre>{item.result.data !== undefined ? prettyJson(JSON.stringify(item.result.data)) : '(no data)'}</pre>
            </>
          )}

          {preview && <div className="agent-tool-preview">{preview}</div>}
          {error && <div className="agent-tool-err">{error}</div>}
        </div>
      )}

      {item.status === 'await_approval' && (
        <div className="agent-tool-body" style={{ paddingTop: 0 }}>
          <div className="agent-approval">
            <span className="agent-approval-label">Approve this tool call?</span>
            <button className="agent-approval-btn approve" onClick={() => onApprove?.(item.id)}>
              Approve
            </button>
            <button className="agent-approval-btn reject" onClick={() => onReject?.(item.id)}>
              Reject
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
