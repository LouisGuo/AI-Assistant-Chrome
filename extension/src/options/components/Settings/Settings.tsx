import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppState, type Settings, type SortOrder, type AgentProviderId, type AgentTransport } from '../../store'
import Toggle from '../Toggle'
import { createProvider } from '@/agent/providers'
import type { ProviderModel } from '@/agent/providers/types'

const iconClose = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M24 2.417L21.583 0 12 9.583 2.417 0 0 2.417 9.583 12 0 21.583 2.417 24 12 14.417 21.583 24 24 21.583 14.417 12z"/></svg>`
const iconGear = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g><path d="M14.604 14.052l1.68-2.904a.424.424 0 00-.096-.54l-1.776-1.392c.036-.264.06-.54.06-.816 0-.276-.024-.552-.06-.828l1.776-1.392a.424.424 0 00.096-.54l-1.68-2.904a.425.425 0 00-.516-.18L12 3.396a6.17 6.17 0 00-1.416-.828l-.312-2.22A.437.437 0 009.852 0h-3.36a.436.436 0 00-.42.36L5.76 2.58a6.436 6.436 0 00-1.416.828l-2.088-.84a.425.425 0 00-.516.18L.06 5.652a.424.424 0 00.096.54l1.776 1.392c-.036.264-.06.54-.06.816 0 .276.024.552.06.828L.156 10.62a.424.424 0 00-.096.54l1.68 2.904c.108.18.324.252.516.18l2.088-.84c.432.336.9.612 1.416.828l.312 2.22a.437.437 0 00.42.348h3.36a.436.436 0 00.42-.36l.312-2.22A6.436 6.436 0 0012 13.392l2.088.84c.192.072.408 0 .516-.18zM8.172 10.8c-1.32 0-2.4-1.08-2.4-2.4 0-1.32 1.08-2.4 2.4-2.4 1.32 0 2.4 1.08 2.4 2.4 0 1.32-1.08 2.4-2.4 2.4zM23.904 20.004l-1.152-.888c.024-.168.048-.348.048-.528 0-.18-.012-.36-.048-.528l1.14-.888a.274.274 0 00.06-.348l-1.08-1.86c-.06-.12-.204-.156-.336-.12l-1.332.54a3.621 3.621 0 00-.912-.528l-.204-1.416a.259.259 0 00-.252-.24h-2.148c-.132 0-.252.096-.264.228l-.204 1.416a4.303 4.303 0 00-.912.528l-1.332-.54a.276.276 0 00-.336.12l-1.08 1.86c-.06.12-.048.264.06.348l1.14.888a3.774 3.774 0 000 1.056l-1.14.888a.274.274 0 00-.06.348l1.08 1.86c.06.12.204.156.336.12l1.332-.54c.276.216.576.396.912.528l.204 1.416a.27.27 0 00.264.228h2.148c.132 0 .252-.096.264-.228l.204-1.416c.324-.144.636-.312.9-.528l1.344.54c.12.048.264 0 .336-.12l1.08-1.86c.072-.108.036-.252-.06-.336zm-5.148.192a1.62 1.62 0 11.002-3.242 1.62 1.62 0 01-.002 3.242z"></path></g></svg>`

const sortOptions: { value: SortOrder; label: string }[] = [
  { value: 'nameAsc', label: '名称 A-Z' },
  { value: 'nameDesc', label: '名称 Z-A' },
  { value: 'lastModifiedAsc', label: '最旧优先' },
  { value: 'lastModifiedDesc', label: '最新优先' },
]

const providerOptions: { value: AgentProviderId; label: string; hint: string }[] = [
  { value: 'openai', label: 'OpenAI 兼容', hint: '覆盖 GPT / DeepSeek / Kimi / SiliconFlow / 自托管 vLLM 等' },
  { value: 'opencode-go', label: 'OpenCode Go', hint: '官方 Go 端点，自动发现模型；默认使用 Background 转发避免跨域限制' },
  { value: 'anthropic', label: 'Anthropic Claude（待实现）', hint: '占位，首版仅 OpenAI 兼容可用' },
  { value: 'gemini', label: 'Google Gemini（待实现）', hint: '占位，首版仅 OpenAI 兼容可用' },
  { value: 'custom', label: '自定义（OpenAI 兼容）', hint: '任何 OpenAI 兼容协议的端点' },
]

const transportOptions: { value: AgentTransport; label: string; hint: string }[] = [
  { value: 'direct', label: '直连（推荐）', hint: '当前页面/扩展页直接发起 fetch，零延迟，不受 Service Worker 回收影响' },
  { value: 'background', label: 'Background 转发', hint: '经 Service Worker 转发，origin 干净；长任务可能受 worker 30s 回收影响' },
]

interface SettingsProps {
  closeHandler: () => void
  onSelectDirectory: () => void
  dirPath: string | null
}

type PingState = { kind: 'idle' } | { kind: 'pending' } | { kind: 'ok'; message: string; latencyMs?: number } | { kind: 'err'; message: string }

export default function Settings({ closeHandler, onSelectDirectory, dirPath }: SettingsProps) {
  const { state, dispatch } = useAppState()
  const s = state.settings
  const [showApiKey, setShowApiKey] = useState(false)
  const [pingState, setPingState] = useState<PingState>({ kind: 'idle' })
  const [modelList, setModelList] = useState<{ key: string; items: ProviderModel[] } | null>(null)
  const [modelsLoading, setModelsLoading] = useState(false)
  const [modelsError, setModelsError] = useState<string | null>(null)
  const modelRequestRef = useRef(0)
  const modelsAbortRef = useRef<AbortController | null>(null)

  const updateSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    dispatch({ type: 'UPDATE_SETTINGS', settings: { [key]: value } })
  }

  const updateProviderField = (id: AgentProviderId, field: 'baseURL' | 'apiKey' | 'model', value: string) => {
    const next = {
      ...s.agent_providers,
      [id]: { ...s.agent_providers[id], [field]: value },
    }
    dispatch({ type: 'UPDATE_SETTINGS', settings: { agent_providers: next } })
  }

  const currentProvider = s.agent_provider
  const currentCfg = s.agent_providers[currentProvider]
  const modelListKey = `${currentProvider}:${currentCfg.baseURL.trim()}`
  const models = modelList?.key === modelListKey ? modelList.items : []
  const modelListId = `provider-models-${currentProvider}`

  const fetchModels = useCallback(async () => {
    const baseURL = currentCfg.baseURL.trim()
    if (!baseURL) {
      setModelsError('请先填写 Base URL')
      return
    }
    if (!['openai', 'opencode-go', 'custom'].includes(currentProvider)) {
      setModelsError('该供应商暂不支持自动发现模型')
      return
    }

    const requestId = ++modelRequestRef.current
    modelsAbortRef.current?.abort()
    const controller = new AbortController()
    modelsAbortRef.current = controller
    let timedOut = false
    const timeoutHandle = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, 15000)
    setModelsLoading(true)
    setModelsError(null)

    try {
      const provider = createProvider({
        id: currentProvider,
        baseURL,
        apiKey: currentCfg.apiKey,
        model: '',
        transport: s.agent_transport,
      })
      if (!provider.listModels) throw new Error('该供应商暂不支持自动发现模型')
      const items = await provider.listModels(controller.signal)
      if (requestId !== modelRequestRef.current) return
      setModelList({ key: modelListKey, items })
    } catch (e: any) {
      if (requestId !== modelRequestRef.current) return
      if (controller.signal.aborted) {
        if (timedOut) setModelsError('获取模型列表超时')
        return
      }
      setModelsError(e?.message || String(e))
    } finally {
      clearTimeout(timeoutHandle)
      if (requestId === modelRequestRef.current) setModelsLoading(false)
    }
  }, [currentProvider, currentCfg.baseURL, currentCfg.apiKey, s.agent_transport, modelListKey])

  useEffect(() => {
    const canDiscover = ['openai', 'opencode-go', 'custom'].includes(currentProvider)
    const shouldAutoFetch = !!currentCfg.baseURL.trim() && canDiscover &&
      (currentProvider === 'opencode-go' || !!currentCfg.apiKey)
    if (!shouldAutoFetch) {
      setModelsLoading(false)
      setModelsError(null)
      return
    }
    const timer = setTimeout(() => { void fetchModels() }, 500)
    return () => {
      clearTimeout(timer)
      modelsAbortRef.current?.abort()
    }
  }, [currentProvider, currentCfg.baseURL, currentCfg.apiKey, fetchModels])

  const onProviderChange = (id: AgentProviderId) => {
    const settings: Partial<Settings> = { agent_provider: id }
    if (id === 'opencode-go') settings.agent_transport = 'background'
    dispatch({ type: 'UPDATE_SETTINGS', settings })
    setPingState({ kind: 'idle' })
  }

  const onTestPing = async () => {
    if (!currentCfg.apiKey) {
      setPingState({ kind: 'err', message: '请先填写 API Key' })
      return
    }
    if (!currentCfg.model) {
      setPingState({ kind: 'err', message: '请先填写模型名' })
      return
    }
    setPingState({ kind: 'pending' })
    try {
      const provider = createProvider({
        id: currentProvider,
        baseURL: currentCfg.baseURL,
        apiKey: currentCfg.apiKey,
        model: currentCfg.model,
        transport: s.agent_transport,
      })
      const r = await provider.ping()
      if (r.ok) setPingState({ kind: 'ok', message: r.message || 'ok', latencyMs: r.latencyMs })
      else setPingState({ kind: 'err', message: r.message || '未知错误' })
    } catch (e: any) {
      setPingState({ kind: 'err', message: e?.message || String(e) })
    }
  }

  return (
    <div className="modal__settings">
      <div className="modal__section">
        <div className="modal__title">
          <div>通用</div>
          <button className="modal__close-btn" onClick={closeHandler} dangerouslySetInnerHTML={{ __html: iconClose }} />
        </div>
        <div className="modal__row saveLocation">
          <div className="modal__row-label">脚本文件夹</div>
          <div className="modal__row-path" title={dirPath || '未选择文件夹'}>
            {dirPath || '未选择文件夹'}
          </div>
          <button className="modal__icon-btn" onClick={onSelectDirectory} title={dirPath ? '更改文件夹' : '选择文件夹'} dangerouslySetInnerHTML={{ __html: iconGear }} />
        </div>
        <div className="modal__row">
          <div className="modal__row-label">主题模式</div>
          <select
            value={s.theme_mode}
            onChange={(e) => updateSetting('theme_mode', e.target.value as Settings['theme_mode'])}
          >
            <option value="auto">自动</option>
            <option value="light">浅色</option>
            <option value="dark">深色</option>
          </select>
        </div>
      </div>

      <div className="modal__section">
        <div className="modal__title"><div>编辑器</div></div>
        <div className="modal__row">
          <div className="modal__row-label">排序方式</div>
          <select
            value={s.editor_list_sort}
            onChange={(e) => updateSetting('editor_list_sort', e.target.value as SortOrder)}
          >
            {sortOptions.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <div className="modal__row">
          <div className="modal__row-label">显示描述</div>
          <Toggle checked={s.editor_list_descriptions} onClick={() => updateSetting('editor_list_descriptions', !s.editor_list_descriptions)} />
        </div>
        <div className="modal__row">
          <div className="modal__row-label">自动闭合括号</div>
          <Toggle checked={s.editor_autoCloseBrackets} onClick={() => updateSetting('editor_autoCloseBrackets', !s.editor_autoCloseBrackets)} />
        </div>
        <div className="modal__row">
          <div className="modal__row-label">JS 代码检查</div>
          <Toggle checked={s.editor_javascriptLint} onClick={() => updateSetting('editor_javascriptLint', !s.editor_javascriptLint)} />
        </div>
        <div className="modal__row">
          <div className="modal__row-label">显示空白字符</div>
          <Toggle checked={s.editor_showWhitespace} onClick={() => updateSetting('editor_showWhitespace', !s.editor_showWhitespace)} />
        </div>
        <div className="modal__row">
          <div className="modal__row-label">制表符大小</div>
          <select
            value={String(s.editor_tabSize)}
            onChange={(e) => updateSetting('editor_tabSize', Number(e.target.value))}
          >
            <option value="2">2</option>
            <option value="4">4</option>
          </select>
        </div>
      </div>

      <div className="modal__section">
        <div className="modal__title"><div>AI 模型配置</div></div>
        <div className="modal__row">
          <div className="modal__row-label">
            启用高级模式（Agent）
            <div className="settings-hint">在 AI 助手面板顶栏显示 Agent 入口</div>
          </div>
          <Toggle checked={s.agent_enabled} onClick={() => updateSetting('agent_enabled', !s.agent_enabled)} />
        </div>

        <div className="modal__row">
          <div className="modal__row-label">
            模型供应商
            <div className="settings-hint">{providerOptions.find(o => o.value === currentProvider)?.hint}</div>
          </div>
          <select
            value={currentProvider}
            onChange={(e) => onProviderChange(e.target.value as AgentProviderId)}
          >
            {providerOptions.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div className="modal__row">
          <div className="modal__row-label">
            传输方式
            <div className="settings-hint">{transportOptions.find(o => o.value === s.agent_transport)?.hint}</div>
          </div>
          <select
            value={s.agent_transport}
            onChange={(e) => updateSetting('agent_transport', e.target.value as AgentTransport)}
          >
            {transportOptions.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div className="modal__row settings-row-stack">
          <div className="modal__row-label">Base URL</div>
          <input
            type="text"
            className="settings-input"
            placeholder="https://api.openai.com/v1"
            value={currentCfg.baseURL}
            onChange={(e) => updateProviderField(currentProvider, 'baseURL', e.target.value)}
          />
        </div>

        <div className="modal__row settings-row-stack">
          <div className="modal__row-label">
            API Key
            <button
              type="button"
              className="settings-link-btn"
              onClick={() => setShowApiKey(v => !v)}
            >
              {showApiKey ? '隐藏' : '显示'}
            </button>
          </div>
          <input
            type={showApiKey ? 'text' : 'password'}
            className="settings-input"
            placeholder={currentProvider === 'opencode-go' ? 'oc_sk_...' : 'sk-...'}
            autoComplete="off"
            value={currentCfg.apiKey}
            onChange={(e) => updateProviderField(currentProvider, 'apiKey', e.target.value)}
          />
        </div>

        <div className="modal__row settings-row-stack">
          <div className="modal__row-label">
            模型名
            <button
              type="button"
              className="settings-link-btn"
              disabled={modelsLoading || !currentCfg.baseURL.trim()}
              onClick={() => { void fetchModels() }}
            >
              {modelsLoading ? '获取中…' : models.length > 0 ? '刷新模型' : '获取模型'}
            </button>
            <div className={`settings-hint${modelsError ? ' settings-ping-err' : ''}`}>
              {modelsLoading && '正在自动发现可用模型…'}
              {!modelsLoading && modelsError && `自动获取失败：${modelsError}；可手动输入模型 ID`}
              {!modelsLoading && !modelsError && models.length > 0 && `已发现 ${models.length} 个聊天模型，点击输入框可下拉选择`}
              {!modelsLoading && !modelsError && models.length === 0 && '填写 API Key 后自动获取，也可手动输入模型 ID'}
            </div>
          </div>
          <input
            type="text"
            className="settings-input"
            placeholder={currentProvider === 'opencode-go' ? 'kimi-k3' : 'gpt-4o-mini'}
            list={modelListId}
            value={currentCfg.model}
            onChange={(e) => updateProviderField(currentProvider, 'model', e.target.value)}
          />
          <datalist id={modelListId}>
            {models.map(model => (
              <option
                key={model.id}
                value={model.id}
                label={model.name === model.id ? undefined : model.name}
              />
            ))}
          </datalist>
        </div>

        <div className="modal__row">
          <div className="modal__row-label">
            连通性测试
            <div className={`settings-hint settings-ping-${pingState.kind}`}>
              {pingState.kind === 'idle' && '点击测试以验证 API Key、Base URL 与模型可用'}
              {pingState.kind === 'pending' && '请求中…'}
              {pingState.kind === 'ok' && `✓ 通过 · ${pingState.latencyMs ?? '?'}ms · ${pingState.message}`}
              {pingState.kind === 'err' && `✗ 失败：${pingState.message}`}
            </div>
          </div>
          <button
            className="settings-test-btn"
            disabled={pingState.kind === 'pending' || !currentCfg.apiKey}
            onClick={onTestPing}
          >
            测试
          </button>
        </div>

        <div className="modal__row">
          <div className="modal__row-label">
            最大步数
            <div className="settings-hint">单次 Agent 任务允许的工具调用循环上限</div>
          </div>
          <input
            type="number"
            className="settings-input settings-input-small"
            min={1}
            max={100}
            value={s.agent_max_steps}
            onChange={(e) => updateSetting('agent_max_steps', Math.max(1, Math.min(100, Number(e.target.value) || 25)))}
          />
        </div>

        <div className="modal__row">
          <div className="modal__row-label">
            Temperature
            <div className="settings-hint">采样温度，0 最确定、1 最有创意</div>
          </div>
          <input
            type="number"
            className="settings-input settings-input-small"
            min={0}
            max={2}
            step={0.1}
            value={s.agent_temperature}
            onChange={(e) => updateSetting('agent_temperature', Math.max(0, Math.min(2, Number(e.target.value) || 0)))}
          />
        </div>

        <div className="modal__row">
          <div className="modal__row-label">
            Token 预算
            <div className="settings-hint">超过此预算时自动压缩历史（后续版本启用）</div>
          </div>
          <input
            type="number"
            className="settings-input settings-input-small"
            min={4000}
            max={1000000}
            step={1000}
            value={s.agent_token_budget}
            onChange={(e) => updateSetting('agent_token_budget', Math.max(4000, Number(e.target.value) || 80000))}
          />
        </div>

        <div className="modal__row">
          <p className="settings-disclaimer">
            ⚠️ API Key 仅保存在本设备的 <code>chrome.storage.local</code>（仅做轻度混淆，<strong>非真正加密</strong>），不会同步、不会上传任何服务器。
          </p>
        </div>
      </div>

      <div className="modal__section">
        <div className="modal__title"><div>关于</div></div>
        <p className="modal__about">
          提示猴 脚本管理器<br /><br />
          使用本地文件系统管理你的用户脚本。
        </p>
      </div>
    </div>
  )
}
