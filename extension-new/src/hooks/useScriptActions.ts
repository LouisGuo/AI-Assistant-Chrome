import { useCallback } from 'react'
import { callOpenCodeAPI } from '@/services/ai-api'
import { sendExecuteInMainWorld } from '@/services/message'
import { saveScriptToServer } from '@/services/server-api'
import { extractScriptFromContent, extractScriptName } from '@/utils/script-helpers'
import type { RefData, HistoryItem } from '@/types/ref'

const SYSTEM_PROMPT = `你是一个用户脚本生成助手。用户会描述他们想要的功能，你需要生成完整的用户脚本代码。

重要说明：
- 这个脚本将在浏览器用户脚本管理器中运行
- 请使用标准的 JavaScript 和 DOM API，避免使用油猴特有的 GM_* API
- 如果需要跨域请求，请通过注入 script 标签或使用页面原生 fetch 来实现

要求：
1. 生成的脚本必须是完整、可运行的用户脚本，包含完整的 UserScript 元数据块
2. 代码要简洁、高效、兼容性好
3. 使用现代 JavaScript 语法，兼容主流浏览器
4. 添加适当的注释说明
5. 如果用户提到了具体的网站，请在 @match 中添加对应的域名
6. 直接输出代码，不需要额外的解释文字
7. 确保代码中的引号、括号等符号都正确配对
8. 字符串中的特殊字符需要正确转义`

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
  removeRefMarker: (refId: string) => void
  showNotificationMsg: (msg: string) => void
}

export function useScriptActions({
  inputValue, isFirstGeneration, refs, scriptFileVisible, currentScript, sessionId, historyItems, isModifyingScript,
  setIsGenerating, setOutputVisible, setOutputText, setOutputError, setHistoryItems, setCurrentHistoryTabIndex,
  setCurrentScript, setSessionId, setScriptFileVisible, setIsFirstGeneration, setInputValue, setRefs,
  setIsModifyingScript, removeRefMarker, showNotificationMsg,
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

    let contextInfo = ''
    if (currentRefsData.length > 0) {
      contextInfo = '\n\n## 参考信息：\n'
      currentRefsData.forEach((ref, idx) => {
        if (ref.tab === 'network') {
          contextInfo += `\n### 网络请求引用 ${idx + 1}: "${ref.desc}"`
          contextInfo += '\n' + ref.content
          return
        }
        const meta = ref.meta
        contextInfo += `\n### 元素 ${idx + 1}: "${ref.desc}"`
        if (meta) {
          contextInfo += `\n- **推荐选择器**: ${meta.uniqueSelector || meta.simpleSelector}`
          contextInfo += `\n- **XPath**: ${meta.xpath}`
          contextInfo += `\n- **唯一性**: ${meta.isUnique ? '唯一定位' : '有' + meta.matchCount + '个匹配，需要进一步筛选'}`
          contextInfo += `\n- **标签**: ${meta.tagName}`
          contextInfo += `\n- **可见**: ${meta.isVisible ? '是' : '否'}`
          contextInfo += `\n- **可交互**: ${meta.isInteractive ? '是' : '否'}`
          if (meta.textPreview) contextInfo += `\n- **文本预览**: "${meta.textPreview}"`
          if (meta.parentInfo) contextInfo += `\n- **父元素**: ${meta.parentInfo.tag}${meta.parentInfo.id ? '#' + meta.parentInfo.id : ''}`
          if (meta.attrs) {
            const keyAttrs = Object.keys(meta.attrs).filter(a => a.startsWith('data-') || a === 'id' || a === 'name' || a === 'role' || a === 'type' || a === 'href' || a === 'src' || a === 'class').slice(0, 5)
            if (keyAttrs.length > 0) contextInfo += `\n- **关键属性**: ${keyAttrs.map(a => `${a}="${meta.attrs[a].substring(0, 50)}"`).join(', ')}`
          }
        }
        if (ref.tab === 'screenshot' && ref.content.startsWith('data:image')) {
          contextInfo += `\n- **截图**: base64图片，长度: ${ref.content.length}字符`
        } else if (ref.tab === 'locator') {
          contextInfo += `\n- **完整定位信息**: ${ref.content}`
        } else {
          const cleanedContent = (ref.tab === 'outerHTML' || ref.tab === 'innerHTML') ? ref.content.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '') : ref.content
          contextInfo += `\n- **${ref.tab}**: ${cleanedContent}`
        }
      })
    }

    let existingScriptContext = ''
    if (existingScript) {
      existingScriptContext = `\n\n## 当前已有脚本内容：\n以下是当前已生成的脚本内容，请根据用户的新需求对这份脚本进行修改或完善：\n\n\`\`\`javascript\n${existingScript}\n\`\`\`\n\n请根据用户需求，基于当前脚本进行改进，输出一份完整的新脚本。`
    }

    const userMessage = `请帮我生成一个用户脚本，功能需求如下：\n\n${prompt}\n\n## 当前页面信息：\n- URL: ${window.location.href}\n- 标题: ${document.title || '(无标题)'}\n${contextInfo}${existingScriptContext}`

    const totalInputLength = SYSTEM_PROMPT.length + userMessage.length
    if (totalInputLength > 2000000) {
      alert(`输入内容太长（${totalInputLength}字符），超过200万字符限制。请减少引用的DOM元素数量或选择内容更少的元素。`)
      setIsGenerating(false)
      return
    }

    refs.forEach((ref) => { if (ref.refId) removeRefMarker(ref.refId) })
    setRefs([])
    setInputValue('')

    try {
      const result = await callOpenCodeAPI(SYSTEM_PROMPT, userMessage, isReusingSession ? sessionId : null, (text) => { setOutputText(text) })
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
    if (!sessionId) { alert('没有可用的会话，请先生成脚本'); return }
    if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
      alert('保存脚本功能需要在 Chrome 扩展中使用'); return
    }
    if (!(chrome as any).runtime?.id) { alert('扩展上下文已失效，请刷新页面后重试。'); return }
    const scriptName = extractScriptName(currentScript)
    const fileName = scriptName.replace('.user.js', '')
    try {
      await saveScriptToServer(sessionId, fileName)
      showNotificationMsg('保存指令已发送，脚本 "' + scriptName + '" 正在保存到 oword/ 目录')
    } catch (e: any) { alert('保存失败: ' + e.message) }
  }, [currentScript, sessionId, showNotificationMsg])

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
      const result = await callOpenCodeAPI('', '请总结以下用户脚本的功能逻辑，用简洁的中文描述：\n\n```javascript\n' + scriptContent + '\n```', null, (text) => setOutputText(text))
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