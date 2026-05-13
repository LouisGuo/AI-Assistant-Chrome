import { useState, useEffect } from 'react'
import { sendExecuteInMainWorld } from '@/services/message'
import { getElementMeta } from '@/utils/element-meta'
import type { ElementMeta } from '@/types/ref'

import '@/styles/element-picker.css'

interface ElementDetailPanelProps {
  element: Element
  onClose: () => void
  onRef: (el: Element, tab: string, content: string, meta: ElementMeta) => void
}

export default function ElementDetailPanel({ element, onClose, onRef }: ElementDetailPanelProps) {
  const [currentEl, setCurrentEl] = useState(element)
  const [activeTab, setActiveTab] = useState('outerHTML')
  const [screenshotGenerated, setScreenshotGenerated] = useState(false)
  const [screenshotUrl, setScreenshotUrl] = useState('')
  const [copyLabel, setCopyLabel] = useState('复制内容')
  const [meta] = useState(() => getElementMeta(currentEl))

  const tabs = [
    { name: 'outerHTML', label: 'outerHTML' },
    { name: 'innerHTML', label: 'innerHTML' },
    { name: 'text', label: '文本内容' },
    { name: 'attrs', label: '属性' },
    { name: 'locator', label: '定位信息' },
    { name: 'screenshot', label: '截图' },
  ]

  const getContent = (tab: string): string => {
    switch (tab) {
      case 'outerHTML': return (currentEl as HTMLElement).outerHTML || ''
      case 'innerHTML': return (currentEl as HTMLElement).innerHTML || ''
      case 'text': return currentEl.textContent || (currentEl as HTMLElement).innerText || ''
      case 'attrs': {
        const attrs: string[] = []
        if (currentEl.attributes) { for (let i = 0; i < currentEl.attributes.length; i++) { const attr = currentEl.attributes[i]; attrs.push(attr.name + '="' + attr.value + '"') } }
        return attrs.length > 0 ? attrs.join('\n') : '(无属性)'
      }
      case 'locator': return JSON.stringify(getElementMeta(currentEl), null, 2)
      default: return ''
    }
  }

  const handleParent = () => {
    if (!currentEl.parentElement || currentEl.parentElement.tagName === 'HTML') return
    if (!currentEl.hasAttribute('data-ai-ref-id')) { (currentEl as HTMLElement).style.outline = ''; (currentEl as HTMLElement).style.outlineOffset = '' }
    const parent = currentEl.parentElement
    setCurrentEl(parent)
    if (!parent.hasAttribute('data-ai-ref-id')) { (parent as HTMLElement).style.outline = '2px solid #667eea'; (parent as HTMLElement).style.outlineOffset = '-2px' }
  }

  const handleRef = () => {
    if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') { alert('引用功能需要在 Chrome 扩展中使用'); return }
    if (!(chrome as any).runtime?.id) { alert('扩展上下文已失效，请刷新页面后重试。'); return }
    const content = activeTab === 'screenshot' ? screenshotUrl : getContent(activeTab)
    if (activeTab === 'screenshot' && (!screenshotUrl || !screenshotUrl.startsWith('data:'))) { alert('请先等待截图生成完成'); return }
    if (content.length > 1000000) { alert(`内容太长（${content.length}字符），超过100万字符限制。`); return }
    onRef(currentEl, activeTab, content, getElementMeta(currentEl))
    onClose()
  }

  const handleCopy = () => {
    const text = activeTab === 'screenshot' ? screenshotUrl : getContent(activeTab)
    navigator.clipboard.writeText(text).then(() => {
      setCopyLabel('已复制!')
      setTimeout(() => setCopyLabel('复制内容'), 1500)
    }).catch(() => {
      setCopyLabel('已复制!')
      setTimeout(() => setCopyLabel('复制内容'), 1500)
    })
  }

  const generateScreenshot = async () => {
    setScreenshotGenerated(false)
    setScreenshotUrl('')
    const tempId = 'ai_screenshot_el_' + Date.now()
    currentEl.setAttribute('data-ai-screenshot-id', tempId)
    try {
      const eventName = 'html2canvas_result_' + Date.now()
      const scriptCode = `(function(){var e='${eventName}',t='${tempId}',n=0,a=80,s=false;function f(){n++;if(window.html2canvas){d();return}if(n>a){document.dispatchEvent(new CustomEvent(e,{detail:{error:s?'html2canvas初始化超时':'脚本可能被CSP阻止加载'}}));return}setTimeout(f,100)}function d(){var l=document.querySelector('[data-ai-screenshot-id="'+t+'"]');if(!l){document.dispatchEvent(new CustomEvent(e,{detail:{error:'元素未找到'}}));return}window.html2canvas(l,{useCORS:true,allowTaint:true,backgroundColor:null,scale:1,logging:false}).then(function(c){document.dispatchEvent(new CustomEvent(e,{detail:{data:c.toDataURL('image/png')}}))}).catch(function(err){document.dispatchEvent(new CustomEvent(e,{detail:{error:err.message||String(err)}}))})}var sc=document.createElement('script');sc.src='https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';sc.onload=function(){s=true;setTimeout(f,200)};sc.onerror=function(){document.dispatchEvent(new CustomEvent(e,{detail:{error:'被CSP阻止或网络错误，无法加载html2canvas'}}))};(document.head||document.body).appendChild(sc);f()})()`
      await sendExecuteInMainWorld(scriptCode)
      const result = await new Promise<any>((resolve, reject) => {
        const handler = (e: any) => { document.removeEventListener(eventName, handler); clearTimeout(timeout); resolve(e.detail) }
        document.addEventListener(eventName, handler as any)
        const timeout = setTimeout(() => { document.removeEventListener(eventName, handler as any); reject(new Error('操作超时(20秒)')) }, 20000)
      })
      currentEl.removeAttribute('data-ai-screenshot-id')
      if (result.error) throw new Error(result.error)
      setScreenshotUrl(result.data)
      setScreenshotGenerated(true)
    } catch (_err: any) {
      currentEl.removeAttribute('data-ai-screenshot-id')
    }
  }

  useEffect(() => {
    return () => {
      if (!currentEl.hasAttribute('data-ai-ref-id')) {
        ;(currentEl as HTMLElement).style.outline = ''
        ;(currentEl as HTMLElement).style.outlineOffset = ''
      }
    }
  }, [currentEl])

  useEffect(() => {
    if (activeTab === 'screenshot' && !screenshotGenerated) generateScreenshot()
  }, [activeTab])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  const isParentDisabled = !currentEl.parentElement || currentEl.parentElement.tagName === 'HTML'

  const selector = (() => {
    const tagName = currentEl.tagName.toLowerCase()
    const id = (currentEl as any).id ? '#' + (currentEl as any).id : ''
    const classes = currentEl.className && typeof currentEl.className === 'string' ? '.' + (currentEl.className as string).split(' ').filter(c => c).join('.') : ''
    return tagName + id + classes
  })()

  return (
    <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '80%', maxWidth: '900px', height: '80%', background: 'white', borderRadius: '12px', boxShadow: '0 4px 30px rgba(0,0,0,0.3)', zIndex: 999998, display: 'flex', flexDirection: 'column', overflow: 'hidden', fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif' }}>
      <div style={{ background: 'linear-gradient(135deg,#667eea,#764ba2)', color: 'white', padding: '12px 16px', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0, gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px' }}>
          <button onClick={handleParent} disabled={isParentDisabled}
            style={{ padding: '4px 8px', background: 'rgba(255,255,255,0.2)', color: 'white', border: 'none', borderRadius: '4px', cursor: isParentDisabled ? 'not-allowed' : 'pointer', fontSize: '12px', fontWeight: 500, transition: 'background 0.2s', opacity: isParentDisabled ? 0.5 : 1 }}
            onMouseEnter={(e) => { if (!isParentDisabled) (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.3)' }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.2)' }}>↑ Parent</button>
          <span>元素: {selector}</span>
        </div>
        <span style={{ cursor: 'pointer', fontSize: '20px', lineHeight: 1 }} onClick={onClose}>✕</span>
      </div>
      <div style={{ display: 'flex', background: '#f5f5f5', borderBottom: '1px solid #e0e0e0', flexShrink: 0 }}>
        {tabs.map(tab => (
          <button key={tab.name} onClick={() => setActiveTab(tab.name)}
            style={{ padding: '10px 16px', border: 'none', background: activeTab === tab.name ? 'white' : 'transparent', cursor: 'pointer', fontSize: '13px', color: activeTab === tab.name ? '#667eea' : '#666', borderBottom: activeTab === tab.name ? '2px solid #667eea' : '2px solid transparent', transition: 'all 0.2s' }}>
            {tab.label}
          </button>
        ))}
      </div>
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '8px', background: '#fafafa', borderBottom: '1px solid #e0e0e0', display: 'flex', gap: '8px', flexShrink: 0 }}>
          <button style={{ padding: '6px 12px', background: '#667eea', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}
            onClick={handleCopy}>{copyLabel}</button>
          <button style={{ padding: '6px 12px', background: '#4caf50', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }} onClick={handleRef}>引用</button>
        </div>
        {activeTab === 'screenshot' ? (
          <div style={{ flex: 1, overflow: 'auto', padding: '12px', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: '#f5f5f5' }}>
            {screenshotGenerated && screenshotUrl ? <img style={{ maxWidth: '100%', border: '1px solid #ddd', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }} src={screenshotUrl} /> : <div style={{ color: '#666', fontSize: '13px' }}>正在生成截图...</div>}
          </div>
        ) : (
          <textarea readOnly value={getContent(activeTab)}
            style={{ flex: 1, width: '100%', padding: '12px', border: 'none', fontSize: '12px', fontFamily: 'Monaco,Menlo,Consolas,monospace', resize: 'none', boxSizing: 'border-box', lineHeight: 1.5 }} />
        )}
      </div>
    </div>
  )
}
