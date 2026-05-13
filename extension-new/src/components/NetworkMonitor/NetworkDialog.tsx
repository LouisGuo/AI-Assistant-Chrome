import { useState, useEffect, useRef, useCallback } from 'react'
import { formatSize, formatDuration } from '@/utils/format'
import { RESOURCE_TYPE_COLORS } from '@/types/network'
import type { NetworkRequest } from '@/types/network'
import type { StorageData } from '@/types/storage'
import StoragePreviewDialog from './StoragePreview'

import '@/styles/network.css'

interface NetworkRequestsDialogProps {
  requests: NetworkRequest[]
  storageData: StorageData
  onClose: () => void
  onRef: (name: string, selectedReqs: NetworkRequest[]) => void
  onStorageDataChange: (data: StorageData) => void
}

function RefNameDialog({ count, onConfirm, onCancel }: { count: number; onConfirm: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('网络请求')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setTimeout(() => { if (inputRef.current) inputRef.current.focus() }, 50)
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onCancel])

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 1000001, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}>
      <div style={{ width: '400px', background: 'white', borderRadius: '12px', boxShadow: '0 10px 40px rgba(0,0,0,0.3)', padding: '24px', fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif' }}>
        <div style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', color: '#333' }}>引用网络请求 ({count}个)</div>
        <input ref={inputRef} type="text" value={name} placeholder="输入引用名称，例如：订单接口"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') onConfirm(name.trim() || '网络请求') }}
          style={{ width: '100%', padding: '10px 12px', border: '1px solid #e0e0e0', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginBottom: '16px' }} />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button onClick={onCancel} style={{ padding: '8px 20px', border: '1px solid #e0e0e0', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', color: '#666', background: 'white' }}>取消</button>
          <button onClick={() => onConfirm(name.trim() || '网络请求')} style={{ padding: '8px 20px', background: 'linear-gradient(135deg,#667eea,#764ba2)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>确认引用</button>
        </div>
      </div>
    </div>
  )
}

export default function NetworkRequestsDialog({ requests, storageData, onClose, onRef, onStorageDataChange }: NetworkRequestsDialogProps) {
  const completedRequests = requests.filter(r => !r.pending)
  const [activeTab, setActiveTab] = useState('Fetch/XHR')
  const [selectedIdx, setSelectedIdx] = useState(-1)
  const [checkedSet, setCheckedSet] = useState<Set<number>>(new Set())
  const [detailOpen, setDetailOpen] = useState(false)
  const [showStorage, setShowStorage] = useState(false)
  const [showRefNameDialog, setShowRefNameDialog] = useState(false)
  const [detailWidth, setDetailWidth] = useState(45)
  const [copyLabel, setCopyLabel] = useState('复制内容')
  const bodyRef = useRef<HTMLDivElement>(null)
  const listPaneRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map())

  const tabDefs = [
    { key: 'All', label: '全部' }, { key: 'Fetch/XHR', label: 'Fetch/XHR' }, { key: 'Doc', label: 'Doc' },
    { key: 'CSS', label: 'CSS' }, { key: 'JS', label: 'JS' }, { key: 'Font', label: 'Font' },
    { key: 'Img', label: 'Img' }, { key: 'Media', label: 'Media' }, { key: 'Manifest', label: 'Manifest' },
    { key: 'Socket', label: 'Socket' }, { key: 'Wasm', label: 'Wasm' }, { key: 'Other', label: 'Other' },
  ]

  const counts: Record<string, number> = { All: completedRequests.length }
  completedRequests.forEach(req => { const rt = req.resourceType || 'Fetch/XHR'; counts[rt] = (counts[rt] || 0) + 1 })

  const filtered = activeTab === 'All' ? completedRequests : completedRequests.filter(r => (r.resourceType || 'Fetch/XHR') === activeTab)

  const handleCopy = () => {
    const selectedReqs = Array.from(checkedSet).map(idx => completedRequests[idx])
    if (selectedReqs.length === 0) { alert('请至少选择一个请求'); return }
    const text = selectedReqs.map((req, idx) => {
      let info = `### 请求 ${idx + 1}: ${req.method} ${req.url}`
      info += `\n- Method: ${req.method}\n- URL: ${req.url}\n- Status: ${req.status || 'pending'}`
      if (req.resHeaders && req.resHeaders['content-type']) info += `\n- Content-Type: ${req.resHeaders['content-type']}`
      if (req.reqBody) info += `\n- Request Body: ${req.reqBody}`
      if (req.resBody) info += `\n- Response Body: ${req.resBody}`
      return info
    }).join('\n\n')
    navigator.clipboard.writeText(text).then(() => { setCopyLabel('已复制'); setTimeout(() => setCopyLabel('复制内容'), 1500) }).catch(() => {})
  }

  const handleRef = () => {
    const selectedReqs = Array.from(checkedSet).map(idx => completedRequests[idx])
    if (selectedReqs.length === 0) { alert('请至少选择一个网络请求'); return }
    setShowRefNameDialog(true)
  }

  const handleRefConfirm = (name: string) => {
    const selectedReqs = Array.from(checkedSet).map(idx => completedRequests[idx])
    onRef(name, selectedReqs)
    onClose()
  }

  const renderDetailSection = (title: string, content: string) => (
    <div className="ai-net-detail-section">
      <div className="ai-net-detail-section-title">{title}</div>
      <pre>{content}</pre>
    </div>
  )

  const formatDetail = (req: NetworkRequest) => {
    const sections: JSX.Element[] = []
    sections.push(renderDetailSection('General', `Method: ${req.method}\nURL: ${req.url}\nStatus: ${req.status || 'pending'}\nType: ${req.type || 'unknown'}\nSize: ${formatSize(req.size || 0)}\nDuration: ${formatDuration(req.duration || 0)}`))
    if (req.reqHeaders && Object.keys(req.reqHeaders).length > 0) sections.push(renderDetailSection('Request Headers', JSON.stringify(req.reqHeaders, null, 2)))
    if (req.reqBody) { let body = req.reqBody; try { body = JSON.stringify(JSON.parse(body), null, 2) } catch (_e) { /* ignore */ } sections.push(renderDetailSection('Request Body', body)) }
    if (req.resHeaders && Object.keys(req.resHeaders).length > 0) sections.push(renderDetailSection('Response Headers', JSON.stringify(req.resHeaders, null, 2)))
    if (req.resBody) { let res = req.resBody; try { res = JSON.stringify(JSON.parse(res), null, 2) } catch (_e) { /* ignore */ } sections.push(renderDetailSection('Response Body', res)) }
    return sections
  }

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return }
      if (!detailOpen) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const currentFilteredIdx = filtered.findIndex(r => completedRequests.indexOf(r) === selectedIdx)
        let newFilteredIdx: number
        if (e.key === 'ArrowDown') {
          newFilteredIdx = currentFilteredIdx < filtered.length - 1 ? currentFilteredIdx + 1 : currentFilteredIdx
        } else {
          newFilteredIdx = currentFilteredIdx > 0 ? currentFilteredIdx - 1 : currentFilteredIdx
        }
        const newGlobalIdx = completedRequests.indexOf(filtered[newFilteredIdx])
        if (newGlobalIdx !== selectedIdx) {
          setSelectedIdx(newGlobalIdx)
          const itemEl = itemRefs.current.get(newGlobalIdx)
          if (itemEl) itemEl.scrollIntoView({ block: 'nearest' })
        }
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose, detailOpen, selectedIdx, filtered, completedRequests])

  const handleResizerMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    const startX = e.clientX
    const startWidth = detailWidth
    const bodyEl = bodyRef.current
    if (!bodyEl) return
    const bodyRect = bodyEl.getBoundingClientRect()

    const onMouseMove = (e2: MouseEvent) => {
      const dx = startX - e2.clientX
      let newWidth = startWidth + (dx / bodyRect.width) * 100
      const minW = (200 / bodyRect.width) * 100
      const maxW = ((bodyRect.width - 200) / bodyRect.width) * 100
      if (newWidth < minW) newWidth = minW
      if (newWidth > maxW) newWidth = maxW
      setDetailWidth(newWidth)
    }
    const onMouseUp = () => {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
    }
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
  }, [detailWidth])

  return (
    <div className="ai-net-dialog-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="ai-net-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="ai-net-dialog-header">
          <span>捕获的网络请求</span>
          <span style={{ cursor: 'pointer', fontSize: '20px', lineHeight: 1 }} onClick={onClose}>✕</span>
        </div>
        <div className="ai-net-tabs">
          {tabDefs.map(tab => (
            <button key={tab.key} className={`ai-net-tab ${activeTab === tab.key ? 'active' : ''}`}
              style={(counts[tab.key] || 0) === 0 ? { opacity: 0.5 } : {}}
              onClick={() => { setActiveTab(tab.key); setSelectedIdx(-1); setDetailOpen(false) }}>
              {tab.label}<span className="ai-net-tab-count">{counts[tab.key] || 0}</span>
            </button>
          ))}
        </div>
        <div className="ai-net-toolbar">
          <input type="checkbox" style={{ width: '14px', height: '14px', cursor: 'pointer' }}
            checked={checkedSet.size === filtered.length && filtered.length > 0}
            onChange={(e) => {
              if (e.target.checked) setCheckedSet(new Set(filtered.map((_, i) => completedRequests.indexOf(_))))
              else setCheckedSet(new Set())
            }} />
          <span style={{ fontSize: '12px', color: '#666' }}>全选 ({filtered.length})</span>
          <button style={{ padding: '6px 12px', background: '#667eea', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }} onClick={handleCopy}>{copyLabel}</button>
          <button style={{ padding: '6px 12px', background: '#4caf50', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }} onClick={handleRef}>引用</button>
          <span className="ai-info-icon" title="引用网络请求时，会默认附带 localStorage、sessionStorage、Cookie 等数据" onClick={() => setShowStorage(!showStorage)}>?</span>
        </div>
        <div className="ai-net-dialog-body" ref={bodyRef}>
          <div className="ai-net-list-pane" ref={listPaneRef}>
            {filtered.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#999', fontSize: '14px' }}>无匹配请求</div>
            ) : filtered.map((req, i) => {
              const globalIdx = completedRequests.indexOf(req)
              const rt = req.resourceType || 'Fetch/XHR'
              const rtColors = RESOURCE_TYPE_COLORS[rt] || RESOURCE_TYPE_COLORS['Other']
              return (
                <div key={i} ref={(el) => { if (el) itemRefs.current.set(globalIdx, el) }}
                  className={`ai-net-item ${selectedIdx === globalIdx ? 'active' : ''} ${checkedSet.has(globalIdx) ? 'selected' : ''}`}
                  onClick={(e) => { if ((e.target as HTMLElement).tagName === 'INPUT') return; setSelectedIdx(globalIdx); setDetailOpen(true) }}>
                  <input type="checkbox" checked={checkedSet.has(globalIdx)} style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                    onChange={(e) => { const newSet = new Set(checkedSet); if (e.target.checked) newSet.add(globalIdx); else newSet.delete(globalIdx); setCheckedSet(newSet) }}
                    data-index={globalIdx} />
                  <span className={`ai-net-method ${req.method}`}>{req.method}</span>
                  <span className="ai-net-resourcetype" style={{ background: rtColors.bg, color: rtColors.color }}>{rt}</span>
                  <span className="ai-net-url" title={req.url}>{req.url}</span>
                  <span className="ai-net-size">{formatSize(req.size || 0)}</span>
                  <span className="ai-net-duration">{formatDuration(req.duration || 0)}</span>
                  <span className={`ai-net-status ${req.status >= 200 && req.status < 300 ? 's2xx' : req.status >= 300 && req.status < 400 ? 's3xx' : req.status >= 400 && req.status < 500 ? 's4xx' : req.status >= 500 ? 's5xx' : 'spending'}`}>{req.status || '---'}</span>
                </div>
              )
            })}
          </div>
          <div className="ai-net-resizer" onMouseDown={handleResizerMouseDown} />
          {detailOpen && selectedIdx >= 0 && selectedIdx < completedRequests.length && (
            <div className="ai-net-detail-pane open" style={{ width: detailWidth + '%' }}>
              <div className="ai-net-detail-pane-header">
                <span style={{ cursor: 'pointer', fontSize: '16px', lineHeight: 1, color: '#999', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget as HTMLElement).style.background = 'rgba(0,0,0,0.08)'}
                  onMouseLeave={(e) => (e.currentTarget as HTMLElement).style.background = 'none'}
                  onClick={() => { setDetailOpen(false); setSelectedIdx(-1) }}>✕</span>
              </div>
              <div className="ai-net-detail-pane-body">
                {formatDetail(completedRequests[selectedIdx])}
              </div>
            </div>
          )}
        </div>
      </div>
      {showStorage && <StoragePreviewDialog storageData={storageData} onClose={() => setShowStorage(false)} onStorageDataChange={onStorageDataChange} />}
      {showRefNameDialog && <RefNameDialog count={Array.from(checkedSet).length} onConfirm={handleRefConfirm} onCancel={() => setShowRefNameDialog(false)} />}
    </div>
  )
}
