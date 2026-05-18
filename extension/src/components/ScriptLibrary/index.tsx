import React, { useState, useEffect } from 'react'
import { escapeHtml } from '@/utils/escape'

interface ScriptLibraryProps {
  scripts: Array<{ name: string; path: string; content: string; isActive: boolean; disabled: boolean }>
  loading: boolean
  onRun: (content: string) => void
  onModify: (content: string, name: string) => void
  isGenerating: boolean
  hasExisting: boolean
  onViewAll: () => void
  totalCount: number
}

function ScriptViewPanel({ filePath, content, onClose }: { filePath: string; content: string; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '80%', maxWidth: '900px', height: '80%', background: 'white', borderRadius: '12px', boxShadow: '0 4px 30px rgba(0,0,0,0.3)', zIndex: 999998, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      onClick={(e) => e.stopPropagation()}>
      <div style={{ background: 'linear-gradient(135deg,#667eea,#764ba2)', color: 'white', padding: '12px 16px', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
        <span>{escapeHtml(filePath)}</span>
        <span style={{ cursor: 'pointer', fontSize: '20px', lineHeight: 1 }} onClick={onClose}>✕</span>
      </div>
      <textarea readOnly value={content}
        style={{ flex: 1, width: '100%', padding: '12px', border: 'none', fontSize: '12px', fontFamily: 'Monaco,Menlo,Consolas,monospace', resize: 'none', boxSizing: 'border-box', lineHeight: 1.5 }} />
    </div>
  )
}

export default function ScriptLibrary({ scripts, loading, onRun, onModify, isGenerating, hasExisting, onViewAll, totalCount }: ScriptLibraryProps) {
  const [viewScript, setViewScript] = useState<{ path: string; content: string } | null>(null)

  return (
    <>
      <div id="script-library" className="show" style={{ marginTop: '15px', maxHeight: '140px', overflowY: 'auto' }}>
        {loading ? (
          <div style={{ padding: '10px', textAlign: 'center', color: '#999' }}>加载中...</div>
        ) : scripts.length === 0 ? (
          <div style={{ padding: '8px', textAlign: 'center', color: '#999', fontSize: '12px' }}>当前页面无匹配脚本</div>
        ) : (
          scripts.map((script, idx) => (
            <div key={idx} className="script-item" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
              onClick={(e) => { if ((e.target as HTMLElement).closest('.script-item-btn')) return; setViewScript({ path: script.path, content: script.content }) }}>
              <div className="script-item-name" style={{ display: 'flex', alignItems: 'center', minWidth: 0, flex: 1 }}>
                <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: script.disabled ? '#ccc' : '#4caf50', marginRight: '4px', flexShrink: 0 }}
                  title={script.disabled ? '已禁用' : '已启用'} />
                <svg width="14" height="14" viewBox="0 0 14 14" style={{ flexShrink: 0, marginRight: '4px' }}>
                  <rect x="1" y="1" width="12" height="12" rx="2" fill="#f7df1e"/>
                  <text x="7" y="10.5" textAnchor="middle" fontSize="8" fontWeight="700" fontFamily="monospace" fill="#000">JS</text>
                </svg>
                <span style={{ fontSize: '12px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{escapeHtml(script.name)}</span>
              </div>
              <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                <button className="script-item-btn" style={{ background: '#ff9800', color: 'white', padding: '4px 8px', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}
                  onClick={async (e) => { e.stopPropagation(); await onRun(script.content) }}>运行</button>
                <button className="script-item-btn" style={{ background: '#9c27b0', color: 'white', padding: '4px 8px', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}
                  onClick={(e) => {
                    e.stopPropagation()
                    if (isGenerating) { alert('AI 正在生成内容，请稍后再试'); return }
                    if (hasExisting) { if (!confirm('修改此脚本将清空当前正在生成的内容和历史记录，是否继续？')) return }
                    onModify(script.content, script.name.replace('.user.js', ''))
                  }}>修改</button>
              </div>
            </div>
          ))
        )}
        <div onClick={onViewAll}
          style={{ padding: '6px 8px', textAlign: 'center', color: '#667eea', fontSize: '12px', cursor: 'pointer', fontWeight: 500 }}>
          查看全部 ({totalCount}) →
        </div>
      </div>
      {viewScript && <ScriptViewPanel filePath={viewScript.path} content={viewScript.content} onClose={() => setViewScript(null)} />}
    </>
  )
}
