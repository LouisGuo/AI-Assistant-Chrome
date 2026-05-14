import React, { useState, useEffect } from 'react'
import { escapeHtml } from '@/utils/escape'
import type { RefData } from '@/types/ref'

interface RefTagsContainerProps {
  refs: RefData[]
  onRemove: (refId: string) => void
}

function RefContentDialog({ refData, onClose }: { refData: RefData; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  const isNetwork = refData.tab === 'network'
  const headerBg = isNetwork ? 'linear-gradient(135deg,#ff9800,#f57c00)' : 'linear-gradient(135deg,#667eea,#764ba2)'
  const title = isNetwork ? escapeHtml(refData.desc) : (refData.selector || '引用内容') + ' (' + refData.tab + ')'

  return (
    <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '70%', maxWidth: '700px', height: '60%', background: 'white', borderRadius: '12px', boxShadow: '0 4px 30px rgba(0,0,0,0.3)', zIndex: 999998, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      onClick={(e) => e.stopPropagation()}>
      <div style={{ background: headerBg, color: 'white', padding: '12px 16px', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
        <span>{title}</span>
        <span style={{ cursor: 'pointer', fontSize: '20px', lineHeight: 1 }} onClick={onClose}>✕</span>
      </div>
      {refData.tab === 'screenshot' && refData.content.startsWith('data:image') ? (
        <div style={{ flex: 1, overflow: 'auto', padding: '12px', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: '#f5f5f5' }}>
          <img style={{ maxWidth: '100%', border: '1px solid #ddd', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }} src={refData.content} />
        </div>
      ) : (
        <textarea readOnly value={refData.content}
          style={{ flex: 1, width: '100%', padding: '12px', border: 'none', fontSize: '12px', fontFamily: 'Monaco,Menlo,Consolas,monospace', resize: 'none', boxSizing: 'border-box', lineHeight: 1.5 }} />
      )}
    </div>
  )
}

export default function RefTagsContainer({ refs, onRemove }: RefTagsContainerProps) {
  const [viewRefData, setViewRefData] = useState<RefData | null>(null)

  if (refs.length === 0) return null

  return (
    <>
      <div id="ai-refs-container" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
        {refs.map((refItem) => (
          <span key={refItem.refId} style={{
            display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px',
            background: refItem.tab === 'network' ? '#fff3e0' : '#e3f2fd', color: refItem.tab === 'network' ? '#e65100' : '#1976d2',
            borderRadius: '4px', fontSize: '12px', cursor: 'pointer',
          }} onClick={() => setViewRefData(refItem)}>
            {refItem.meta && (
              <span style={{ fontSize: '10px', padding: '1px 4px', borderRadius: '3px',
                background: refItem.meta.isUnique ? '#4caf50' : '#ff9800', color: 'white' }}>
                {refItem.meta.isUnique ? '唯一' : (refItem.meta.matchCount + '个')}
              </span>
            )}
            {refItem.tab === 'network' && <span style={{ fontSize: '10px', padding: '1px 4px', borderRadius: '3px', background: '#4caf50', color: 'white' }}>NET</span>}
            {escapeHtml(refItem.desc)}
            <span style={{ cursor: 'pointer', marginLeft: '2px', padding: '2px 4px', fontSize: '14px', lineHeight: '1', borderRadius: '3px' }}
              onClick={(e) => { e.stopPropagation(); onRemove(refItem.refId) }}>×</span>
          </span>
        ))}
      </div>
      {viewRefData && <RefContentDialog refData={viewRefData} onClose={() => setViewRefData(null)} />}
    </>
  )
}