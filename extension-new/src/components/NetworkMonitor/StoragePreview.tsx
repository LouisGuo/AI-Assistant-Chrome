import React, { useState, useEffect } from 'react'
import type { StorageData, StorageCookie, StorageEntry } from '@/types/storage'

interface StoragePreviewDialogProps {
  storageData: StorageData
  onClose: () => void
}

export default function StoragePreviewDialog({ storageData, onClose }: StoragePreviewDialogProps) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div className="ai-net-dialog-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="ai-storage-popup" onClick={(e) => e.stopPropagation()}>
        <div className="ai-storage-popup-header">
          <span>页面存储数据</span>
          <span style={{ cursor: 'pointer', fontSize: '20px', lineHeight: 1 }} onClick={onClose}>✕</span>
        </div>
        <div className="ai-storage-popup-body">
          <CookieSection items={storageData.cookies} />
          <StorageEntrySection title="LocalStorage" entries={storageData.localStorage} />
          <StorageEntrySection title="SessionStorage" entries={storageData.sessionStorage} />
        </div>
      </div>
    </div>
  )
}

function CookieSection({ items }: { items: StorageCookie[] }) {
  const [data, setData] = useState(() => items.map(c => ({ ...c })))
  const [collapsed, setCollapsed] = useState(false)

  const toggleIncluded = (idx: number) => {
    setData(prev => { const next = [...prev]; next[idx] = { ...next[idx], _included: !next[idx]._included }; return next })
  }

  const includedCount = data.filter(c => c._included).length

  return (
    <div className="ai-storage-section">
      <div className={`ai-storage-section-header ${collapsed ? 'collapsed' : ''}`} onClick={(e) => { if ((e.target as HTMLElement).tagName !== 'INPUT') setCollapsed(!collapsed) }}>
        <span>Cookie ({includedCount}/{data.length})</span><span className="arrow">▼</span>
      </div>
      <div className={`ai-storage-section-body ${collapsed ? 'collapsed' : ''}`}>
        {data.length > 0 ? (
          <table className="ai-storage-table"><thead><tr><th></th><th>Name</th><th>Value</th><th>Domain</th><th>Path</th></tr></thead><tbody>
            {data.map((c, i) => (
              <tr key={i}>
                <td><input type="checkbox" checked={c._included} style={{ width: '14px', height: '14px', cursor: 'pointer' }} onChange={() => toggleIncluded(i)} /></td>
                <td title={c.name}>{c.name}</td>
                <ValueCell value={c.value} />
                <td>{c.domain}</td>
                <td>{c.path}</td>
              </tr>
            ))}
          </tbody></table>
        ) : <div className="ai-storage-empty">无 Cookie 数据</div>}
      </div>
    </div>
  )
}

function StorageEntrySection({ title, entries }: { title: string; entries: StorageEntry[] }) {
  const [data, setData] = useState(() => (entries || []).map(e => ({ ...e })))
  const [collapsed, setCollapsed] = useState(false)

  const toggleIncluded = (idx: number) => {
    setData(prev => { const next = [...prev]; next[idx] = { ...next[idx], _included: !next[idx]._included }; return next })
  }

  const includedCount = data.filter(e => e._included).length

  return (
    <div className="ai-storage-section">
      <div className={`ai-storage-section-header ${collapsed ? 'collapsed' : ''}`} onClick={(e) => { if ((e.target as HTMLElement).tagName !== 'INPUT') setCollapsed(!collapsed) }}>
        <span>{title} ({includedCount}/{data.length})</span><span className="arrow">▼</span>
      </div>
      <div className={`ai-storage-section-body ${collapsed ? 'collapsed' : ''}`}>
        {data.length > 0 ? (
          <table className="ai-storage-table"><thead><tr><th></th><th>Key</th><th>Value</th></tr></thead><tbody>
            {data.map((e, i) => (
              <tr key={i}>
                <td><input type="checkbox" checked={e._included} style={{ width: '14px', height: '14px', cursor: 'pointer' }} onChange={() => toggleIncluded(i)} /></td>
                <td title={e.key}>{e.key}</td>
                <ValueCell value={e.value} />
              </tr>
            ))}
          </tbody></table>
        ) : <div className="ai-storage-empty">无数据</div>}
      </div>
    </div>
  )
}

function ValueCell({ value }: { value: string }) {
  const [expanded, setExpanded] = useState(false)
  const isLong = value && value.length > 100
  return (
    <td className={`value-cell ${expanded ? 'expanded' : ''}`}
      onClick={() => { if (isLong) setExpanded(!expanded) }}
      title={value || ''}>
      {isLong && !expanded ? value.substring(0, 100) + '...' : value}
    </td>
  )
}
