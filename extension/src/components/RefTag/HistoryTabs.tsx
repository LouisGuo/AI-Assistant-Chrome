import React, { useRef, useEffect } from 'react'
import { escapeHtml } from '@/utils/escape'
import type { HistoryItem, RefData } from '@/types/ref'

interface HistoryTabsProps {
  historyItems: HistoryItem[]
  currentHistoryTabIndex: number
  onTabChange: (index: number) => void
  onRestoreRef?: (ref: RefData) => void
}

export default function HistoryTabs({ historyItems, currentHistoryTabIndex, onTabChange, onRestoreRef }: HistoryTabsProps) {
  const tabsRef = useRef<HTMLDivElement>(null)
  const prevCountRef = useRef(historyItems.length)

  useEffect(() => {
    if (tabsRef.current && historyItems.length > prevCountRef.current) {
      tabsRef.current.scrollLeft = tabsRef.current.scrollWidth
    }
    prevCountRef.current = historyItems.length
  }, [historyItems.length])

  if (historyItems.length === 0) return null

  let counts: Record<string, number> = {}
  const labels = historyItems.map((item) => {
    counts[item.type] = (counts[item.type] || 0) + 1
    return counts[item.type] === 1 && item.type === '需求' ? '需求' : `${item.type}${counts[item.type]}`
  })

  return (
    <div id="ai-history-container" style={{ display: 'block', marginBottom: '8px' }}>
      <div ref={tabsRef} id="ai-history-tabs" style={{ display: 'flex', gap: '0', background: '#fafafa', borderBottom: '1px solid #e8e8e8', overflowX: 'auto' }}>
        {historyItems.map((item, idx) => (
          <button key={idx} className={`ai-history-tab ${idx === currentHistoryTabIndex ? 'active' : ''}`}
            onClick={() => onTabChange(idx)}>
            <span className={`ai-history-status-dot ${item.status}`} />
            <span>{labels[idx]}</span>
          </button>
        ))}
      </div>
      {historyItems[currentHistoryTabIndex] && (
        <div className="ai-history-row" style={{ padding: '4px 8px', background: '#fafafa', border: '1px solid #e8e8e8', borderTop: 'none', height: '24px', overflowX: 'auto', overflowY: 'hidden', display: 'flex', alignItems: 'center' }}>
          {historyItems[currentHistoryTabIndex].text && (
            <div className="ai-history-text">{escapeHtml(historyItems[currentHistoryTabIndex].text)}</div>
          )}
          {historyItems[currentHistoryTabIndex].refsData.map((ref, refIdx) => (
            <span key={refIdx} className="ai-history-ref-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', padding: '1px 4px', background: '#e8f4fd', color: '#1976d2', borderRadius: '2px', fontSize: '10px', cursor: 'pointer' }}
              onClick={() => { if (onRestoreRef && ref.fullData) onRestoreRef(ref) }}>
              <span className="ai-history-ref-icon">📍</span>
              <span>{escapeHtml(ref.desc)}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
