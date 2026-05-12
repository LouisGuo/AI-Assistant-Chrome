import { create } from 'zustand'
import type { RefData, HistoryItem } from '@/types/ref'
import { callOpenCodeAPI } from '@/services/ai-api'
import { sendExecuteInMainWorld, sendUpdateBadge } from '@/services/message'
import { saveScriptToServer } from '@/services/server-api'
import { extractScriptFromContent, extractScriptName } from '@/utils/script-helpers'
import { shouldRunScript } from '@/utils/match-pattern'

interface AssistantState {
  isGenerating: boolean
  currentScript: string | null
  rawContent: string | null
  sessionId: string | null
  historyItems: HistoryItem[]
  currentHistoryTabIndex: number
  refs: RefData[]
  isFirstGeneration: boolean
  isPanelVisible: boolean
  scriptFileVisible: boolean
  scriptFileName: string

  togglePanel: () => void
  hidePanel: () => void
  generateScript: (prompt: string, existingScript: string | null) => Promise<void>
  summarizeScript: (scriptContent: string, scriptName: string) => Promise<void>
  runScript: (code: string) => Promise<void>
  saveScript: () => Promise<void>
  addRef: (ref: RefData) => void
  removeRef: (refId: string) => void
  clearRefsAndInput: () => void
  addHistoryItem: (type: string, text: string, refsData: RefData[]) => void
  updateHistoryStatus: (index: number, status: 'loading' | 'success' | 'error') => void
  setCurrentHistoryTabIndex: (index: number) => void
  resetGeneration: () => void
  setScriptFile: (script: string) => void
  setIsFirstGeneration: (value: boolean) => void
}

export const useAssistantStore = create<AssistantState>((set, get) => ({
  isGenerating: false,
  currentScript: null,
  rawContent: null,
  sessionId: null,
  historyItems: [],
  currentHistoryTabIndex: 0,
  refs: [],
  isFirstGeneration: true,
  isPanelVisible: true,
  scriptFileVisible: false,
  scriptFileName: 'script.user.js',

  togglePanel: () => set((s) => ({ isPanelVisible: !s.isPanelVisible })),
  hidePanel: () => set({ isPanelVisible: false }),

  generateScript: async (prompt: string, existingScript: string | null) => {
    const state = get()
    if (state.isGenerating) return

    const currentRefsData = state.refs
    const isReusingSession = !!(existingScript && existingScript.length > 0 && state.sessionId)

    set({ isGenerating: true })

    const itemType = state.isFirstGeneration ? '需求' : '调整'
    get().addHistoryItem(itemType, prompt, currentRefsData)
    const currentHistoryIndex = get().historyItems.length - 1

    const refsContainer = currentRefsData
    let contextInfo = ''
    if (refsContainer && refsContainer.length > 0) {
      contextInfo = '\n\n## 参考信息：\n'
      refsContainer.forEach((ref, idx) => {
        const content = ref.content || ''
        const selector = ref.selector || ''
        const tab = ref.tab || ''
        const metaStr = ref.meta ? JSON.stringify(ref.meta) : ''

        if (tab === 'network') {
          contextInfo += `\n### 网络请求引用 ${idx + 1}: "${ref.desc}"`
          contextInfo += '\n' + content
          return
        }

        let meta: any = null
        try { meta = JSON.parse(metaStr) } catch (_e) { /* ignore */ }

        contextInfo += `\n### 元素 ${idx + 1}: "${ref.desc}"`

        if (meta) {
          contextInfo += `\n- **推荐选择器**: ${meta.uniqueSelector || meta.simpleSelector}`
          contextInfo += `\n- **XPath**: ${meta.xpath}`
          contextInfo += `\n- **唯一性**: ${meta.isUnique ? '唯一定位' : '有' + meta.matchCount + '个匹配，需要进一步筛选'}`
          contextInfo += `\n- **标签**: ${meta.tagName}`
          contextInfo += `\n- **可见**: ${meta.isVisible ? '是' : '否'}`
          contextInfo += `\n- **可交互**: ${meta.isInteractive ? '是' : '否'}`
          if (meta.textPreview) contextInfo += `\n- **文本预览**: "${meta.textPreview}"`
          if (meta.parentInfo) {
            contextInfo += `\n- **父元素**: ${meta.parentInfo.tag}${meta.parentInfo.id ? '#' + meta.parentInfo.id : ''}`
          }
          if (meta.attrs) {
            const keyAttrs = Object.keys(meta.attrs).filter((a: string) =>
              a.startsWith('data-') || a === 'id' || a === 'name' || a === 'role' || a === 'type' || a === 'href' || a === 'src' || a === 'class'
            ).slice(0, 5)
            if (keyAttrs.length > 0) {
              contextInfo += `\n- **关键属性**: ${keyAttrs.map((a: string) => `${a}="${meta.attrs[a].substring(0, 50)}"`).join(', ')}`
            }
          }
        }

        if (tab === 'screenshot' && content.startsWith('data:image')) {
          contextInfo += `\n- **截图**: base64图片，长度: ${content.length}字符`
        } else if (tab === 'locator') {
          contextInfo += `\n- **完整定位信息**: ${content}`
        } else {
          const cleanedContent = (tab === 'outerHTML' || tab === 'innerHTML')
            ? content.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
            : content
          contextInfo += `\n- **${tab}**: ${cleanedContent}`
        }
      })
    }

    const systemPrompt = `你是一个用户脚本生成助手。用户会描述他们想要的功能，你需要生成完整的用户脚本代码。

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

    let existingScriptContext = ''
    if (existingScript) {
      existingScriptContext = `\n\n## 当前已有脚本内容：\n以下是当前已生成的脚本内容，请根据用户的新需求对这份脚本进行修改或完善：\n\n\`\`\`javascript\n${existingScript}\n\`\`\`\n\n请根据用户需求，基于当前脚本进行改进，输出一份完整的新脚本。`
    }

    const userMessage = `请帮我生成一个用户脚本，功能需求如下：

${prompt}

## 当前页面信息：
- URL: ${window.location.href}
- 标题: ${document.title || '(无标题)'}
${contextInfo}${existingScriptContext}`

    const totalInputLength = systemPrompt.length + userMessage.length
    if (totalInputLength > 2000000) {
      alert(`输入内容太长（${totalInputLength}字符），超过200万字符限制。请减少引用的DOM元素数量或选择内容更少的元素。`)
      set({ isGenerating: false })
      return
    }

    try {
      const result = await callOpenCodeAPI(
        systemPrompt,
        userMessage,
        isReusingSession ? state.sessionId : null,
        (_text) => {
          // onChunk - real-time updates handled by component
        }
      )

      const extractedScript = extractScriptFromContent(result.content)

      set({
        currentScript: extractedScript,
        rawContent: result.content,
        sessionId: result.sessionId,
        isGenerating: false,
        scriptFileVisible: !!extractedScript,
        scriptFileName: extractScriptName(extractedScript),
        isFirstGeneration: false,
      })

      get().updateHistoryStatus(currentHistoryIndex, 'success')
      get().clearRefsAndInput()
    } catch (error: any) {
      console.error('[Prompt Monkey] API 调用失败:', error)
      get().updateHistoryStatus(currentHistoryIndex, 'error')
      set({ isGenerating: false })
      throw error
    }
  },

  summarizeScript: async (scriptContent: string, _scriptName: string) => {
    set({ isGenerating: true })
    get().addHistoryItem('需求', _scriptName, [])
    const currentHistoryIndex = get().historyItems.length - 1

    const summarizePrompt = '请总结以下用户脚本的功能逻辑，用简洁的中文描述：\n\n```javascript\n' + scriptContent + '\n```'

    try {
      const result = await callOpenCodeAPI('', summarizePrompt, null, (_text) => {})
      set({
        sessionId: result.sessionId,
        isGenerating: false,
      })
      get().updateHistoryStatus(currentHistoryIndex, 'success')
    } catch (error: any) {
      console.error('[Prompt Monkey] 总结脚本失败:', error)
      get().updateHistoryStatus(currentHistoryIndex, 'error')
      set({ isGenerating: false })
      throw error
    }
  },

  runScript: async (code: string) => {
    let codeToRun = code
    if (code.includes('// ==UserScript==')) {
      const match = code.match(/\/\/\s*==\/UserScript==\s*\n([\s\S]*)/)
      if (match) codeToRun = match[1]
    }
    await sendExecuteInMainWorld(codeToRun)
  },

  saveScript: async () => {
    const state = get()
    if (!state.currentScript || !state.sessionId) return
    const scriptName = extractScriptName(state.currentScript)
    const fileName = scriptName.replace('.user.js', '')
    await saveScriptToServer(state.sessionId, fileName)
  },

  addRef: (ref: RefData) => set((s) => ({ refs: [...s.refs, ref] })),
  removeRef: (refId: string) => set((s) => ({ refs: s.refs.filter((r) => r.refId !== refId) })),
  clearRefsAndInput: () => set({ refs: [] }),

  addHistoryItem: (type: string, text: string, refsData: RefData[]) =>
    set((s) => ({
      historyItems: [...s.historyItems, { type, text, refsData, status: 'loading' as const }],
      currentHistoryTabIndex: s.historyItems.length,
    })),

  updateHistoryStatus: (index: number, status: 'loading' | 'success' | 'error') =>
    set((s) => {
      const items = [...s.historyItems]
      if (index >= 0 && index < items.length) {
        items[index] = { ...items[index], status }
      }
      return { historyItems: items }
    }),

  setCurrentHistoryTabIndex: (index: number) => set({ currentHistoryTabIndex: index }),

  resetGeneration: () =>
    set({
      historyItems: [],
      currentHistoryTabIndex: 0,
      currentScript: null,
      rawContent: null,
      sessionId: null,
      isFirstGeneration: true,
      isGenerating: false,
      scriptFileVisible: false,
      scriptFileName: 'script.user.js',
      refs: [],
    }),

  setScriptFile: (script: string) =>
    set({
      currentScript: script,
      scriptFileVisible: true,
      scriptFileName: extractScriptName(script),
    }),

  setIsFirstGeneration: (value: boolean) => set({ isFirstGeneration: value }),
}))
