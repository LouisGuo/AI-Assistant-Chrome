/**
 * HistoryDrawer — a slide-in panel listing previously stored Agent sessions.
 * Renders absolutely positioned over the terminal area.
 */

import { useEffect, useState } from 'react'
import { listSessions, deleteSession, clearAllSessions } from '@/agent/history'
import type { SessionSnapshot } from '@/agent/session'

interface Props {
  open: boolean
  onClose: () => void
  currentSessionId: string | null
  onSelect: (snap: SessionSnapshot) => void
}

function formatTimeAgo(ts: number): string {
  const diff = Math.max(0, Date.now() - ts)
  const m = Math.floor(diff / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return `${d}d ago`
}

export default function HistoryDrawer({ open, onClose, currentSessionId, onSelect }: Props) {
  const [sessions, setSessions] = useState<SessionSnapshot[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setLoading(true)
    listSessions()
      .then(s => setSessions(s))
      .finally(() => setLoading(false))
  }, [open])

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm('Delete this conversation?')) return
    await deleteSession(id)
    setSessions(prev => prev.filter(s => s.id !== id))
  }

  const handleClear = async () => {
    if (!confirm('Delete ALL conversation history?')) return
    await clearAllSessions()
    setSessions([])
  }

  if (!open) return null

  return (
    <div className="agent-history-drawer">
      <div className="agent-history-head">
        <span style={{ flex: 1, color: '#d4d4d8' }}>History · {sessions.length}</span>
        {sessions.length > 0 && (
          <button className="agent-history-clear" onClick={handleClear}>Clear all</button>
        )}
        <button className="agent-header-btn" onClick={onClose} title="Close history">✕</button>
      </div>
      <div className="agent-history-list">
        {loading && <div className="agent-history-empty">Loading…</div>}
        {!loading && sessions.length === 0 && (
          <div className="agent-history-empty">No conversations yet.</div>
        )}
        {!loading && sessions.map(s => {
          const isCurrent = s.id === currentSessionId
          const userTurns = s.messages.filter(m => m.role === 'user').length
          return (
            <div
              key={s.id}
              className={`agent-history-item ${isCurrent ? 'current' : ''}`}
              onClick={() => onSelect(s)}
              title={s.title || '(untitled)'}
            >
              <div className="agent-history-title">
                {s.title || '(untitled)'}
              </div>
              <div className="agent-history-meta">
                <span>{formatTimeAgo(s.updatedAt)}</span>
                <span>· {userTurns} turn{userTurns === 1 ? '' : 's'}</span>
                {s.usage.totalTokens > 0 && <span>· {(s.usage.totalTokens / 1000).toFixed(1)}k</span>}
                <span className="agent-history-del" onClick={e => handleDelete(s.id, e)} title="Delete">🗑</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
