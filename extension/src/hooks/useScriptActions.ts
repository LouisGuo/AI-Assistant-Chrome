import { useCallback } from 'react'
import { callOpenCodeAPI } from '@/services/ai-api'
import { sendExecuteInMainWorld, sendSaveLocalScript, sendOpenOptionsPage } from '@/services/message'
import { extractScriptFromContent, extractScriptName } from '@/utils/script-helpers'
import { invalidateScriptCache } from '@/utils/script-cache'
import { SCRIPT_CREATION_SYSTEM, SCRIPT_MODIFY_SYSTEM, buildCreateUserMessage, buildModifyUserMessage, buildSummarizeUserMessage } from '@/prompts'
import type { RefData, HistoryItem } from '@/types/ref'

interface UseScriptActionsParams {
  inputValue: string
  isFirstGeneration: boolean
  refs: RefData[]
  scriptFileVisible: boolean
  currentScript: string | null
  sessionId: string | null
  historyItems: HistoryItem[]
  isModifyingScript: boolean
  setIsGenerating: (v: boolean) => void
  setOutputVisible: (v: boolean) => void
  setOutputText: (v: string) => void
  setOutputError: (v: boolean) => void
  setHistoryItems: (v: HistoryItem[]) => void
  setCurrentHistoryTabIndex: (v: number) => void
  setCurrentScript: (v: string | null) => void
  setSessionId: (v: string | null) => void
  setScriptFileVisible: (v: boolean) => void
  setIsFirstGeneration: (v: boolean) => void
  setInputValue: (v: string) => void
  setRefs: (v: RefData[]) => void
  setIsModifyingScript: (v: boolean) => void
  isSaving: boolean
  setIsSaving: (v: boolean) => void
  removeRefMarker: (refId: string) => void
  showNotificationMsg: (msg: string) => void
}

export function useScriptActions({
  inputValue, isFirstGeneration, refs, scriptFileVisible, currentScript, sessionId, historyItems, isModifyingScript,
  setIsGenerating, setOutputVisible, setOutputText, setOutputError, setHistoryItems, setCurrentHistoryTabIndex,
  setCurrentScript, setSessionId, setScriptFileVisible, setIsFirstGeneration, setInputValue, setRefs,
  setIsModifyingScript, isSaving, setIsSaving, removeRefMarker, showNotificationMsg,
}: UseScriptActionsParams) {

  const handleGenerate = useCallback(async () => {
    const prompt = inputValue.trim()
    if (!prompt) {
      alert(isFirstGeneration ? '请输入你的需求' : '请输入调整内容')
      return
    }
    const currentRefsData = [...refs]
    const itemText = prompt
    const itemType = isFirstGeneration ? '需求' : '调整'
    const existingScript = scriptFileVisible ? (currentScript || '') : ''
    const isReusingSession = !!(existingScript && existingScript.length > 0 && sessionId)

    setIsGenerating(true)
    setOutputVisible(true)
    setOutputError(false)
    setOutputText('正在连接AI模型...')

    const newHistoryItems = [...historyItems, { type: itemType, text: itemText, refsData: currentRefsData, status: 'loading' as const }]
    setHistoryItems(newHistoryItems)
    const currentHistoryIndex = newHistoryItems.length - 1
    setCurrentHistoryTabIndex(currentHistoryIndex)

    const userMessage = isReusingSession
      ? buildModifyUserMessage({
          prompt,
          pageUrl: window.location.href,
          pageTitle: document.title,
          refs: currentRefsData,
        })
      : buildCreateUserMessage({
          prompt,
          pageUrl: window.location.href,
          pageTitle: document.title,
          refs: currentRefsData,
        })

    const systemPrompt = isReusingSession ? SCRIPT_MODIFY_SYSTEM : SCRIPT_CREATION_SYSTEM

    const totalInputLength = systemPrompt.length + userMessage.length
    if (totalInputLength > 2000000) {
      alert(`输入内容太长（${totalInputLength}字符），超过200万字符限制。请减少引用的DOM元素数量或选择内容更少的元素。`)
      setIsGenerating(false)
      return
    }

    refs.forEach((ref) => { if (ref.refId) removeRefMarker(ref.refId) })
    setRefs([])
    setInputValue('')

    try {
      const result = await callOpenCodeAPI(systemPrompt, userMessage, isReusingSession ? sessionId : null, (text) => { setOutputText(text) })
      const extractedScript = extractScriptFromContent(result.content)
      setCurrentScript(extractedScript)
      setSessionId(result.sessionId)
      if (extractedScript) setScriptFileVisible(true)
      if (isFirstGeneration) setIsFirstGeneration(false)
      const updatedItems = [...newHistoryItems]
      updatedItems[currentHistoryIndex] = { ...updatedItems[currentHistoryIndex], status: 'success' }
      setHistoryItems(updatedItems)
    } catch (error: any) {
      console.error('[Prompt Monkey] API 调用失败:', error)
      setOutputError(true)
      setOutputText('生成失败: ' + error.message)
      const updatedItems = [...newHistoryItems]
      updatedItems[currentHistoryIndex] = { ...updatedItems[currentHistoryIndex], status: 'error' }
      setHistoryItems(updatedItems)
    } finally {
      setIsGenerating(false)
    }
  }, [inputValue, isFirstGeneration, refs, scriptFileVisible, currentScript, sessionId, historyItems, removeRefMarker, setHistoryItems, setCurrentHistoryTabIndex, setIsGenerating, setOutputVisible, setOutputText, setCurrentScript, setSessionId, setScriptFileVisible, setIsFirstGeneration, setInputValue, setRefs])

  const handleRunScript = useCallback(async (code?: string) => {
    const scriptToRun = code || currentScript
    if (!scriptToRun) return
    let codeToRun = scriptToRun
    if (scriptToRun.includes('// ==UserScript==')) {
      const match = scriptToRun.match(/\/\/\s*==\/UserScript==\s*\n([\s\S]*)/)
      if (match) codeToRun = match[1]
    }
    try {
      await sendExecuteInMainWorld(codeToRun)
      showNotificationMsg('脚本已在当前页面运行')
    } catch (e: any) {
      const errMsg = e.message || ''
      if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
        alert('运行脚本功能需要在 Chrome 扩展中使用，请先下载安装 Prompt Monkey 扩展插件后再使用此功能。')
      } else if (errMsg.includes('Extension context invalidated') || errMsg.includes('context invalidated') || !(chrome as any).runtime?.id) {
        alert('扩展上下文已失效，请刷新页面后重试。')
      } else {
        alert('脚本运行出错: ' + errMsg)
      }
    }
  }, [currentScript, showNotificationMsg])

  const handleSaveToServer = useCallback(async () => {
    if (!currentScript) { alert('没有可保存的脚本'); return }
    if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
      alert('保存脚本功能需要在 Chrome 扩展中使用'); return
    }
    if (!(chrome as any).runtime?.id) { alert('扩展上下文已失效，请刷新页面后重试。'); return }
    const scriptName = extractScriptName(currentScript)

    const newHistoryItems = [...historyItems, { type: '保存', text: scriptName, refsData: [] as RefData[], status: 'loading' as const }]
    setHistoryItems(newHistoryItems)
    const currentHistoryIndex = newHistoryItems.length - 1
    setCurrentHistoryTabIndex(currentHistoryIndex)
    setIsSaving(true)

    try {
      const result = await sendSaveLocalScript(scriptName, currentScript)
      if (result.success) {
        invalidateScriptCache()
        showNotificationMsg('脚本已保存到本地目录: ' + scriptName)
        const updatedItems = [...newHistoryItems]
        updatedItems[currentHistoryIndex] = { ...updatedItems[currentHistoryIndex], status: 'success' }
        setHistoryItems(updatedItems)
      } else {
        if (result.error === 'NO_HANDLE' || result.error === 'PERMISSION_DENIED') {
          showNotificationMsg('请先在选项页面配置本地脚本目录')
          sendOpenOptionsPage()
        } else {
          alert('保存失败: ' + (result.error || '未知错误'))
        }
        const updatedItems = [...newHistoryItems]
        updatedItems[currentHistoryIndex] = { ...updatedItems[currentHistoryIndex], status: 'error' }
        setHistoryItems(updatedItems)
      }
    } catch (e: any) {
      alert('保存失败: ' + e.message)
      const updatedItems = [...newHistoryItems]
      updatedItems[currentHistoryIndex] = { ...updatedItems[currentHistoryIndex], status: 'error' }
      setHistoryItems(updatedItems)
    } finally {
      setIsSaving(false)
    }
  }, [currentScript, showNotificationMsg, historyItems, setHistoryItems, setCurrentHistoryTabIndex, setIsSaving])

  const handleDownloadScript = useCallback(() => {
    const script = currentScript
    if (!script) return
    const fileName = extractScriptName(script)
    const blob = new Blob([script], { type: 'text/javascript' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = fileName
    document.body.appendChild(a); a.click(); document.body.removeChild(a)
    URL.revokeObjectURL(url)
    showNotificationMsg(`脚本 "${fileName}" 已下载`)
  }, [currentScript, showNotificationMsg])

  const handleModifyScript = useCallback(async (scriptContent: string, scriptName: string) => {
    const resetFn = () => {
      setHistoryItems([])
      setCurrentHistoryTabIndex(0)
      setCurrentScript(null)
      setSessionId(null)
      setIsFirstGeneration(false)
      setIsGenerating(false)
      setInputValue('')
      setOutputVisible(false)
      setOutputText('')
      setScriptFileVisible(false)
      setRefs([])
    }
    resetFn()
    setCurrentScript(scriptContent)
    setScriptFileVisible(true)
    setIsModifyingScript(true)
    setIsGenerating(true); setOutputVisible(true); setOutputError(false); setOutputText('正在连接AI模型总结脚本功能...')
    const newHistoryItems = [{ type: '需求' as const, text: scriptName, refsData: [] as RefData[], status: 'loading' as const }]
    setHistoryItems(newHistoryItems)
    const idx = 0
    try {
      const result = await callOpenCodeAPI(SCRIPT_CREATION_SYSTEM, buildSummarizeUserMessage(scriptContent), null, (text) => setOutputText(text))
      setSessionId(result.sessionId)
      const updated = [...newHistoryItems]; updated[idx] = { ...updated[idx], status: 'success' }
      setHistoryItems(updated)
      showNotificationMsg('脚本功能已总结，请输入调整内容')
    } catch (error: any) {
      setOutputError(true)
      setOutputText('总结失败: ' + error.message)
      const updated = [...newHistoryItems]; updated[idx] = { ...updated[idx], status: 'error' }
      setHistoryItems(updated)
    } finally { setIsGenerating(false); setIsModifyingScript(false) }
  }, [historyItems, showNotificationMsg, setHistoryItems, setCurrentHistoryTabIndex, setCurrentScript, setSessionId, setIsFirstGeneration, setIsGenerating, setInputValue, setOutputVisible, setOutputText, setScriptFileVisible, setRefs, setIsModifyingScript])

  return { handleGenerate, handleRunScript, handleSaveToServer, handleDownloadScript, handleModifyScript }
}