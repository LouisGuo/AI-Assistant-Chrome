import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { useDraggable } from '@/hooks/useDraggable'
import { useRefMarkers } from '@/hooks/useRefMarkers'
import { useScriptActions } from '@/hooks/useScriptActions'
import { useAgentSettings } from '@/hooks/useAgentSettings'
import { useNetworkMonitor } from '@/hooks/useNetworkMonitor'
import { useElementPicker } from '@/hooks/useElementPicker'
import { useMessageListener } from '@/services/message-hooks'
import { sendOpenOptionsPage } from '@/services/message'
import { loadScriptCache } from '@/utils/script-cache'
import { shouldRunScript } from '@/utils/match-pattern'
import { escapeHtml } from '@/utils/escape'
import { extractScriptName } from '@/utils/script-helpers'
import { getElementMeta } from '@/utils/element-meta'
import { cleanHtmlForLLM } from '@/utils/html-cleaner'
import { createProvider } from '@/agent/providers'
import { AgentSession } from '@/agent/session'
import { upsertSession } from '@/agent/history'
import { sessionToHistoryItems, getLatestOutputText, getLatestScript, hasSavedScript } from '@/utils/session-history'
import { HTML_INSPIRE_SYSTEM, buildHtmlInspireUserMessage, parseHtmlInspireResult } from '@/prompts/html-inspire'
import type { RefData, HistoryItem, ElementMeta } from '@/types/ref'
import type { NetworkRequest } from '@/types/network'
import type { StorageData } from '@/types/storage'
import ElementDetailPanel from '@/components/ElementPicker/ElementPanel'
import NetworkRequestsDialog from '@/components/NetworkMonitor/NetworkDialog'
import HistoryTabs from '@/components/RefTag/HistoryTabs'
import RefTagsContainer from '@/components/RefTag/RefTagsContainer'
import ScriptLibrary from '@/components/ScriptLibrary'
import RefNameDialog from '@/components/RefTag/RefNameDialog'
import AgentPanel from '@/components/AgentPanel'

import '@/styles/panel.css'

interface AssistantPanelProps {
  initiallyVisible?: boolean
}

export default function AssistantPanel({ initiallyVisible = false }: AssistantPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const outputRef = useRef<HTMLTextAreaElement>(null)
  useDraggable(panelRef, headerRef)

  const [isPanelVisible, setIsPanelVisible] = useState(initiallyVisible)
  const [inputValue, setInputValue] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [isFirstGeneration, setIsFirstGeneration] = useState(true)
  const [currentScript, setCurrentScript] = useState<string | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([])
  const [currentHistoryTabIndex, setCurrentHistoryTabIndex] = useState(0)
  const [refs, setRefs] = useState<RefData[]>([])
  const [scriptFileVisible, setScriptFileVisible] = useState(false)
  const [outputText, setOutputText] = useState('')
  const [outputVisible, setOutputVisible] = useState(false)
  const [outputFullscreen, setOutputFullscreen] = useState(false)
  const [outputError, setOutputError] = useState(false)
  const [viewDomBtnState, setViewDomBtnState] = useState(0)
  const [collectedNetworkRequests, setCollectedNetworkRequests] = useState<NetworkRequest[]>([])
  const [scriptLibraryVisible, setScriptLibraryVisible] = useState(false)
  const [networkMonitorCleanup, setNetworkMonitorCleanup] = useState<(() => NetworkRequest[]) | null>(null)
  const [notification, setNotification] = useState<string | null>(null)
  const [storageData, setStorageData] = useState<StorageData>({ cookies: [], localStorage: [], sessionStorage: [] })
  const [showNetworkDialog, setShowNetworkDialog] = useState(false)
  const [scriptLibraryScripts, setScriptLibraryScripts] = useState<Array<{ name: string; path: string; content: string; isActive: boolean; disabled: boolean }>>([])
  const [scriptLibraryTotalCount, setScriptLibraryTotalCount] = useState(0)
  const [scriptLibraryLoading, setScriptLibraryLoading] = useState(false)
  const [isModifyingScript, setIsModifyingScript] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [showDomRefDialog, setShowDomRefDialog] = useState(false)
  const [pendingDomRef, setPendingDomRef] = useState<{ el: Element; tab: string; content: string; meta: ElementMeta; defaultDesc: string } | null>(null)
  const [isExploring, setIsExploring] = useState(false)
  const [agentPanelVisible, setAgentPanelVisible] = useState(false)

  const { settings, activeApiKey, isUsable, loading: settingsLoading } = useAgentSettings()
  const sessionRef = useRef<AgentSession | null>(null)

  const providerConfig = useMemo(() => {
    if (!isUsable || settingsLoading) return null
    const cfg = settings.agent_providers[settings.agent_provider]
    if (!cfg) return null
    return {
      providerId: settings.agent_provider,
      baseURL: cfg.baseURL || '',
      apiKey: activeApiKey,
      model: cfg.model || '',
      transport: settings.agent_transport,
      temperature: settings.agent_temperature ?? 0.7,
      tokenBudget: settings.agent_token_budget ?? 100000,
    }
  }, [isUsable, settingsLoading, settings, activeApiKey])

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight
    }
  }, [outputText])

  const { refMarkersRef, createRefMarker, removeRefMarker } = useRefMarkers()
  const { elementPickerActive, setElementPickerActive, highlightedElement, highlightedSelector, elementPanelEl, showElementPanel, setShowElementPanel } = useElementPicker(() => { setViewDomBtnState(0) })
  

  useMessageListener('togglePanel', useCallback(() => {
    setIsPanelVisible(prev => !prev)
  }, []))

  const showNotificationMsg = useCallback((msg: string) => {
    setNotification(msg)
    setTimeout(() => setNotification(null), 3000)
  }, [])

  const addRef = useCallback((ref: RefData) => {
    setRefs(prev => [...prev, ref])
  }, [])

  const removeRef = useCallback((refId: string) => {
    removeRefMarker(refId)
    setRefs(prev => prev.filter(r => r.refId !== refId))
  }, [removeRefMarker])

  const { startNetworkMonitoring, addNetworkRefToInput, loadStorageData, networkRequestCount } = useNetworkMonitor(
    setCollectedNetworkRequests, setNetworkMonitorCleanup, addRef, storageData, showNotificationMsg
  )

  const { handleGenerate, handleRunScript, handleSaveScript, handleDownloadScript, handleModifyScript } = useScriptActions({
    inputValue, isFirstGeneration, refs, scriptFileVisible, currentScript, sessionId, historyItems, isModifyingScript,
    setIsGenerating, setOutputVisible, setOutputText, setOutputError, setHistoryItems, setCurrentHistoryTabIndex,
    setCurrentScript, setSessionId, setScriptFileVisible, setIsFirstGeneration, setInputValue, setRefs,
    setIsModifyingScript, removeRefMarker, showNotificationMsg,
    isSaving, setIsSaving,
    providerConfig, providerReady: isUsable && !settingsLoading, sessionRef,
  })

  const addDomRef = useCallback((el: Element, tab: string, content: string, meta: ElementMeta) => {
    const textContent = el.textContent || (el as HTMLElement).innerText || ''
    const match = textContent.match(/\S+/)
    const defaultDesc = match ? match[0] : ''
    setPendingDomRef({ el, tab, content, meta, defaultDesc })
    setShowDomRefDialog(true)
  }, [])

  const handleDomRefConfirm = useCallback((desc: string) => {
    if (!pendingDomRef) return
    const { el, tab, content, meta } = pendingDomRef
    const refId = 'ai_ref_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8)
    el.setAttribute('data-ai-ref-id', refId)
    createRefMarker(el, desc, refId)
    addRef({ desc, content, selector: meta.uniqueSelector || meta.simpleSelector, tab, meta, refId, fullData: { desc, content, tab, selector: meta.uniqueSelector || meta.simpleSelector, meta } })
    setShowDomRefDialog(false)
    setPendingDomRef(null)
    setShowElementPanel(false)
  }, [pendingDomRef, createRefMarker, addRef])

  const handleDomRefCancel = useCallback(() => {
    setShowDomRefDialog(false)
    setPendingDomRef(null)
  }, [])

  const handleInspire = useCallback(async () => {
    const prompt = inputValue.trim()
    if (!prompt) { showNotificationMsg('请先输入功能描述'); return }

    if (!isUsable || !providerConfig) {
      showNotificationMsg('请先在选项页的「AI 模型配置」中配置 API Key')
      return
    }

    setIsExploring(true)
    try {
      const cleanedHtml = cleanHtmlForLLM(document.documentElement)

      const userMessage = buildHtmlInspireUserMessage({
        userPrompt: prompt,
        pageUrl: window.location.href,
        pageTitle: document.title,
        cleanedHtml,
      })

      let llmResponse = ''
      const inspireProvider = createProvider({
        id: providerConfig.providerId as any,
        baseURL: providerConfig.baseURL,
        apiKey: providerConfig.apiKey,
        model: providerConfig.model,
        transport: providerConfig.transport,
      })

      const tempSession = new AgentSession({
        systemPrompt: HTML_INSPIRE_SYSTEM,
        model: providerConfig.model,
        temperature: providerConfig.temperature,
        tokenBudget: providerConfig.tokenBudget,
        mode: 'normal',
      })
      tempSession.pushUserMessage(userMessage)

      const ctrl = new AbortController()
      for await (const chunk of inspireProvider.chat({
        messages: tempSession.messages,
        tools: [],
        model: providerConfig.model,
        temperature: providerConfig.temperature,
        sessionId: tempSession.id,
        stream: true,
        signal: ctrl.signal,
      })) {
        if (chunk.type === 'text') {
          llmResponse += chunk.delta
        } else if (chunk.type === 'done' && chunk.finishReason === 'error' && chunk.error) {
          throw new Error(chunk.error)
        }
      }

      console.log('[AI Inspire] LLM Response:', llmResponse)
      const suggestions = parseHtmlInspireResult(llmResponse)
      console.log('[AI Inspire] Parsed suggestions:', suggestions)
      if (suggestions.length === 0) {
        showNotificationMsg('AI未识别到相关元素，请尝试更具体地描述需求')
        return
      }

      let foundCount = 0
      let skippedCount = 0

      for (const { selector, desc } of suggestions) {
        let el: Element | null = null
        try {
          el = document.querySelector(selector)
        } catch {
          skippedCount++; continue
        }
        if (!el) { skippedCount++; continue }

        const existingRefId = el.getAttribute('data-ai-ref-id')
        if (existingRefId) { skippedCount++; continue }

        const meta = getElementMeta(el)
        const refId = 'ai_ref_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8) + '_' + foundCount
        el.setAttribute('data-ai-ref-id', refId)
        createRefMarker(el, desc, refId)

        const content = (el as HTMLElement).outerHTML?.substring(0, 500) || ''
        addRef({
          desc,
          content,
          selector: meta.uniqueSelector || meta.simpleSelector,
          tab: 'outerHTML',
          meta,
          refId,
          fullData: {
            desc,
            content,
            tab: 'outerHTML',
            selector: meta.uniqueSelector || meta.simpleSelector,
            meta,
          },
        })
        foundCount++
      }

      if (foundCount > 0) {
        const msg = skippedCount > 0
          ? `已标记 ${foundCount} 个元素，${skippedCount} 个无法定位`
          : `已标记 ${foundCount} 个元素`
        showNotificationMsg(msg)
      } else {
        showNotificationMsg('推荐元素均无法定位，请手动选择DOM元素')
      }
    } catch (e: any) {
      showNotificationMsg('探索失败: ' + (e.message || '未知错误'))
    } finally {
      setIsExploring(false)
    }
  }, [inputValue, addRef, createRefMarker, showNotificationMsg, isUsable, providerConfig])

  const restoreRefToInput = useCallback((ref: RefData) => {
    if (!ref.fullData) return
    const fullData = ref.fullData
    if (fullData.tab === 'network') {
      const refId = 'ai_net_ref_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8)
      addRef({ desc: fullData.desc || '网络请求', content: ref.content || '', selector: '', tab: 'network', meta: null, refId, fullData })
      showNotificationMsg('已恢复网络请求引用: ' + (fullData.desc || '网络请求'))
      return
    }
    const newRefId = 'ai_ref_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8)
    if (fullData.selector) {
      const element = document.querySelector(fullData.selector)
      if (element) {
        element.setAttribute('data-ai-ref-id', newRefId)
        createRefMarker(element, fullData.desc, newRefId)
      }
    }
    addRef({ desc: fullData.desc || '引用元素', content: fullData.content || '', selector: fullData.selector || '', tab: fullData.tab || 'outerHTML', meta: fullData.meta || null, refId: newRefId, fullData })
    showNotificationMsg(`已恢复引用: ${fullData.desc}`)
  }, [addRef, createRefMarker, showNotificationMsg])

  const handleViewDomClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation()
    const newState = (viewDomBtnState + 1) % 3
    setViewDomBtnState(newState)
    if (newState === 0) {
      setElementPickerActive(false)
      if (networkMonitorCleanup) {
        const requests = networkMonitorCleanup()
        setNetworkMonitorCleanup(null)
        const completedRequests = requests.filter(r => !r.pending)
        if (completedRequests.length > 0) {
          loadStorageData().then(data => { setStorageData(data); setCollectedNetworkRequests(completedRequests); setShowNetworkDialog(true) })
        } else {
          showNotificationMsg('未捕获到网络请求，请确认操作触发了网络请求')
        }
      } else {
        showNotificationMsg('未捕获到网络请求，请确认操作触发了网络请求')
      }
    } else if (newState === 1) {
      if (networkMonitorCleanup) { networkMonitorCleanup(); setNetworkMonitorCleanup(null) }
      setElementPickerActive(true)
    } else if (newState === 2) {
      setElementPickerActive(false)
      setCollectedNetworkRequests([])
      startNetworkMonitoring()
    }
  }, [viewDomBtnState, networkMonitorCleanup, showNotificationMsg, loadStorageData, startNetworkMonitoring, setNetworkMonitorCleanup, setElementPickerActive, setCollectedNetworkRequests])

  const handleLoadScriptLibrary = useCallback(async () => {
    setScriptLibraryLoading(true)
    try {
      const allScripts = await loadScriptCache()
      const currentUrl = window.location.href
      const scriptData: Array<{ name: string; path: string; content: string; isActive: boolean; disabled: boolean }> = []

      for (const script of allScripts) {
        const isActive = shouldRunScript(script.content, currentUrl)
        if (!isActive) continue
        const disabled = /\/\/\s*@disabled\s+true/i.test(script.content)
        scriptData.push({ name: script.name, path: script.name, content: script.content, isActive, disabled })
      }
      setScriptLibraryScripts(scriptData)
      setScriptLibraryTotalCount(allScripts.length)
    } catch (_e) { /* ignore */ }
    setScriptLibraryLoading(false)
  }, [showNotificationMsg])

  const generateBtnText = isModifyingScript ? '总结中...' : isGenerating ? (isFirstGeneration ? '生成中...' : '调整中...') : (isFirstGeneration ? '一键生成' : '调整一下')
  const inputPlaceholder = isFirstGeneration ? '描述你想要的功能，例如：帮我自动计算页面上的上次交易时间和挂牌时间差多久' : '输入调整内容进行调整，例如：请把显示的时间差改为小时格式'

  const viewDomBtnStateLabel = viewDomBtnState === 1 ? '选择中' : viewDomBtnState === 2 ? '监听中' : ''
  const viewDomBtnStateSuffix = viewDomBtnState === 1 ? highlightedSelector : viewDomBtnState === 2 && networkRequestCount > 0 ? `${networkRequestCount}` : ''

  const closeAgentPanel = useCallback(() => {
    const session = sessionRef.current
    setAgentPanelVisible(false)
    setIsPanelVisible(true)

    if (session) {
      setHistoryItems(prev => {
        const newItems = sessionToHistoryItems(session, prev)
        if (newItems.length > 0) return [...prev, ...newItems]
        return prev
      })
      const lastText = getLatestOutputText(session)
      if (lastText) {
        setOutputText(lastText)
        setOutputVisible(true)
      }
      const script = getLatestScript(session)
      if (script) {
        setCurrentScript(script)
        if (hasSavedScript(session)) {
          setScriptFileVisible(true)
        }
      }
      setIsFirstGeneration(false)
      setSessionId(session.id)
    }
  }, [])

  return (
    <>
      <div id="ai-assistant-container" ref={containerRef}>
        <div id="ai-panel" ref={panelRef} className={isPanelVisible ? 'show' : ''}>
          <div id="ai-header" ref={headerRef} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>提示猴</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              {settings.agent_enabled && (
                <span title="高级模式（Agent）"
                  className="ai-agent-mode-btn"
                  onClick={() => { setAgentPanelVisible(true); setIsPanelVisible(false) }}>
                  高级模式
                </span>
              )}
              <span title="设置"
                style={{ cursor: 'pointer', opacity: 0.4, display: 'flex', alignItems: 'center', padding: '2px', transition: 'opacity 0.15s' }}
                onClick={() => { sendOpenOptionsPage() }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.opacity = '1' }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.opacity = '0.4' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3"/>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                </svg>
              </span>
              <span id="ai-close-btn"
                style={{ cursor: 'pointer', fontSize: '18px', opacity: 0.4, lineHeight: 1, padding: '2px', transition: 'opacity 0.15s' }}
                onClick={() => setIsPanelVisible(false)}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.opacity = '1' }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.opacity = '0.4' }}>✕</span>
            </div>
          </div>
          <div id="ai-content">
            <HistoryTabs historyItems={historyItems} currentHistoryTabIndex={currentHistoryTabIndex} onTabChange={setCurrentHistoryTabIndex} onRestoreRef={restoreRefToInput} />
            <div style={{ position: 'relative' }}>
              <textarea id="ai-input" ref={inputRef} placeholder={inputPlaceholder} value={inputValue} onChange={(e) => setInputValue(e.target.value)} className={isFirstGeneration ? '' : 'adjust-mode'}  />
              <span id="ai-inspire-btn"
                title="激发灵感 - 自动探索页面元素"
                onClick={handleInspire}
                style={{
                  position: 'absolute',
                  right: '6px',
                  bottom: '6px',
                  cursor: isExploring ? 'wait' : 'pointer',
                  opacity: isExploring ? 1 : 0.7,
                  transition: 'opacity 0.15s, background 0.15s',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '24px',
                  height: '24px',
                  borderRadius: '4px',
                  background: isExploring ? '#f0e8ff' : 'transparent',
                  pointerEvents: isExploring ? 'none' : 'auto',
                }}
onMouseEnter={(e) => { if (!isExploring) (e.currentTarget as HTMLElement).style.opacity = '1'; (e.currentTarget as HTMLElement).style.background = '#f0e8ff' }}
onMouseLeave={(e) => { if (!isExploring) (e.currentTarget as HTMLElement).style.opacity = '0.7'; (e.currentTarget as HTMLElement).style.background = 'transparent' }}>
                {isExploring ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#764ba2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon className="ai-inspire-loading" points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                  </svg>
                ) : (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#999" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                  </svg>
                )}
              </span>
            </div>
            <RefTagsContainer refs={refs} onRemove={removeRef} />
            <div id="ai-btn-group">
              <button id="ai-view-dom-btn" title={viewDomBtnState === 1 ? '正在选择DOM元素 (再次点击切换到网络监听)' : viewDomBtnState === 2 ? '正在监听网络请求 (再次点击结束监听)' : '查看DOM元素'}
                className={`${viewDomBtnState === 1 ? 'picking' : ''} ${viewDomBtnState === 2 ? 'monitoring' : ''}`}
                onClick={handleViewDomClick}>
                <svg viewBox="0 0 24 24" width="16" height="16">
                  {viewDomBtnState === 2 ? (
                    <><path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z"/><circle fill="currentColor" cx="12" cy="8" r="1.5"/></>
                  ) : (
                    <path fill="currentColor" d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>
                  )}
                </svg>
                {viewDomBtnStateLabel && (
                  <span className="btn-state-label" style={{ position: 'absolute', bottom: '-16px', left: '50%', transform: 'translateX(-50%)', fontSize: '9px', color: '#666', pointerEvents: 'none', lineHeight: 1.2, whiteSpace: 'nowrap' }}>
                    {viewDomBtnStateLabel}
                    {viewDomBtnStateSuffix && <span style={{ position: 'absolute', left: 'calc(100% + 4px)', top: 0 }}>{viewDomBtnStateSuffix}</span>}
                  </span>
                )}
              </button>
              <button id="ai-generate-btn" disabled={isGenerating} onClick={handleGenerate}>{generateBtnText}</button>
            </div>
            {(outputVisible || outputText) && (
              <div id="ai-output" className="show">
                {outputError ? (
                  <pre style={{ color: 'red', margin: 0, whiteSpace: 'pre', wordWrap: 'normal', fontFamily: 'Monaco,Menlo,Consolas,monospace', fontSize: '13px' }}>{outputText}</pre>
                ) : (
                  <textarea readOnly={isGenerating} value={outputText} ref={outputRef}
                    onDoubleClick={(e) => { e.stopPropagation(); setOutputFullscreen(!outputFullscreen) }}
                    style={outputFullscreen ? {
                      position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: 999999,
                      background: '#fff', fontFamily: 'Monaco,Menlo,Consolas,monospace', fontSize: '14px', lineHeight: 1.6,
                      resize: 'none', boxSizing: 'border-box', overflow: 'auto', whiteSpace: 'pre', wordWrap: 'normal', padding: '20px', border: 'none',
                    } : {
                      width: '100%', minHeight: '150px', maxHeight: '400px', border: 'none',
                      background: isGenerating ? '#f5f5f5' : '#fff',
                      fontFamily: 'Monaco,Menlo,Consolas,monospace', fontSize: '12px', lineHeight: 1.5,
                      resize: 'vertical', boxSizing: 'border-box', overflow: 'auto', whiteSpace: 'pre', wordWrap: 'normal', margin: 0, padding: '12px', borderRadius: '8px',
                    }} />
                )}
              </div>
            )}
            {scriptFileVisible && currentScript && (
              <div id="ai-script-file" style={{ display: 'block', marginTop: '8px', padding: '6px 8px', background: '#f8f9fa', border: '1px solid #e1e4e8', borderRadius: '6px' }}
                data-script={currentScript}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span id="ai-script-status-dot" style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: shouldRunScript(currentScript, window.location.href) ? '#4caf50' : '#ccc', flexShrink: 0 }}
                    title={shouldRunScript(currentScript, window.location.href) ? '当前网站启用' : '当前网站未启用'} />
                  <svg width="14" height="14" viewBox="0 0 14 14" style={{ flexShrink: 0 }}>
                    <rect x="1" y="1" width="12" height="12" rx="2" fill="#f7df1e"/>
                    <text x="7" y="10.5" textAnchor="middle" fontSize="8" fontWeight="700" fontFamily="monospace" fill="#000">JS</text>
                  </svg>
                  <span id="ai-script-name" style={{ fontSize: '12px', color: '#24292e', fontWeight: 500, cursor: 'pointer', flex: 1 }}
                    onClick={handleDownloadScript}>{extractScriptName(currentScript)}</span>
                </div>
              </div>
            )}
            <div id="ai-action-row" style={{ marginTop: '10px', display: 'flex', gap: '8px' }}>
              <button className="ai-action-btn" id="run-script-btn" style={{ visibility: currentScript ? 'visible' : 'hidden', flex: 1, background: '#ff9800', color: 'white' }}
                onClick={() => handleRunScript()}>运行脚本</button>
              <button className="ai-action-btn" id="save-script-btn" disabled={isSaving} style={{ visibility: currentScript ? 'visible' : 'hidden', flex: 0.5, background: '#4caf50', color: 'white', opacity: (!isModifyingScript && !isSaving) ? 1 : 0.5, pointerEvents: (!isModifyingScript && !isSaving) ? 'auto' : 'none' }}
                onClick={handleSaveScript}>{isSaving ? '保存中...' : '保存脚本'}</button>
              <button className="ai-action-btn" id="view-library-btn" style={{ flex: 0.5 }}
                onClick={() => { setScriptLibraryVisible(!scriptLibraryVisible); if (!scriptLibraryVisible) handleLoadScriptLibrary() }}>
                {scriptLibraryVisible ? '关闭脚本库' : '查看脚本库'}
              </button>
            </div>
            {scriptLibraryVisible && (
              <ScriptLibrary
                scripts={scriptLibraryScripts}
                loading={scriptLibraryLoading}
                totalCount={scriptLibraryTotalCount}
                onRun={(content) => handleRunScript(content)}
                onModify={(content, name) => { handleModifyScript(content, name); setScriptLibraryVisible(false) }}
                isGenerating={isGenerating}
                hasExisting={!!(currentScript || historyItems.length > 0)}
                onViewAll={() => { sendOpenOptionsPage() }}
              />
            )}
          </div>
        </div>
      </div>

      {showElementPanel && elementPanelEl && (
        <ElementDetailPanel
          element={elementPanelEl}
          onClose={() => { setShowElementPanel(false); if (!elementPanelEl.hasAttribute('data-ai-ref-id')) { (elementPanelEl as HTMLElement).style.outline = ''; (elementPanelEl as HTMLElement).style.outlineOffset = '' } }}
          onRef={addDomRef}
        />
      )}

      {showNetworkDialog && (
        <NetworkRequestsDialog
          requests={collectedNetworkRequests}
          storageData={storageData}
          onClose={() => setShowNetworkDialog(false)}
          onRef={addNetworkRefToInput}
          onStorageDataChange={setStorageData}
        />
      )}

      {notification && (
        <div style={{ position: 'fixed', top: '80px', right: '20px', background: '#4CAF50', color: 'white', padding: '12px 20px', borderRadius: '8px', zIndex: 999999, boxShadow: '0 2px 10px rgba(0,0,0,0.2)', fontSize: '13px' }}>
          {notification}
        </div>
      )}

      {showDomRefDialog && pendingDomRef && (
        <RefNameDialog
          title="引用DOM元素"
          defaultValue={pendingDomRef.defaultDesc}
          placeholder="输入引用描述"
          onConfirm={handleDomRefConfirm}
          onCancel={handleDomRefCancel}
        />
      )}

      <AgentPanel visible={agentPanelVisible} onClose={closeAgentPanel} initialSession={sessionRef.current} parentSessionRef={sessionRef} />
    </>
  )
}