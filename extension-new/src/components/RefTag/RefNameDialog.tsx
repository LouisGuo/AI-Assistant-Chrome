import { useState, useEffect, useRef } from 'react'

interface RefNameDialogProps {
  title: string
  defaultValue: string
  placeholder: string
  onConfirm: (name: string) => void
  onCancel: () => void
}

export default function RefNameDialog({ title, defaultValue, placeholder, onConfirm, onCancel }: RefNameDialogProps) {
  const [name, setName] = useState(defaultValue)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setTimeout(() => { if (inputRef.current) { inputRef.current.focus(); inputRef.current.select() } }, 50)
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onCancel])

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', zIndex: 1000001, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}>
      <div style={{ width: '400px', background: 'white', borderRadius: '12px', boxShadow: '0 10px 40px rgba(0,0,0,0.3)', padding: '24px', fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif' }}>
        <div style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', color: '#333' }}>{title}</div>
        <input ref={inputRef} type="text" value={name} placeholder={placeholder}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') onConfirm(name.trim() || defaultValue) }}
          style={{ width: '100%', padding: '10px 12px', border: '1px solid #e0e0e0', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginBottom: '16px' }} />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button onClick={onCancel} style={{ padding: '8px 20px', border: '1px solid #e0e0e0', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', color: '#666', background: 'white' }}>取消</button>
          <button onClick={() => onConfirm(name.trim() || defaultValue)} style={{ padding: '8px 20px', background: 'linear-gradient(135deg,#667eea,#764ba2)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>确认引用</button>
        </div>
      </div>
    </div>
  )
}