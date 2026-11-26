/**
 * Read Agent-related Settings from chrome.storage.local (mirrored there by
 * the options page) + API keys via storage/secure.ts.
 *
 * IMPORTANT: this hook runs inside content scripts. We CANNOT use localStorage
 * here because content-script localStorage belongs to the host page's origin,
 * not the extension. The options page therefore mirrors Settings into
 * chrome.storage.local on every change, and we listen for chrome.storage
 * change events for live updates.
 */

import { useCallback, useEffect, useState } from 'react'
import { getDefaultSettings, type Settings, type AgentProviderId } from '@/options/store'
import { getSecure } from '@/storage/secure'

const SETTINGS_CHROME_STORAGE_KEY = 'pm_options_settings'

function mergeSettings(saved: any): Settings {
  const defaults = getDefaultSettings()
  if (!saved || typeof saved !== 'object') return defaults
  const out: Settings = { ...defaults, ...saved }
  if (saved.agent_providers && typeof saved.agent_providers === 'object') {
    out.agent_providers = {
      openai: { ...defaults.agent_providers.openai, ...(saved.agent_providers.openai || {}), apiKey: '' },
      'opencode-go': { ...defaults.agent_providers['opencode-go'], ...(saved.agent_providers['opencode-go'] || {}), apiKey: '' },
      anthropic: { ...defaults.agent_providers.anthropic, ...(saved.agent_providers.anthropic || {}), apiKey: '' },
      gemini: { ...defaults.agent_providers.gemini, ...(saved.agent_providers.gemini || {}), apiKey: '' },
      custom: { ...defaults.agent_providers.custom, ...(saved.agent_providers.custom || {}), apiKey: '' },
    }
  } else {
    out.agent_providers = defaults.agent_providers
  }
  return out
}

function readSettingsFromChromeStorage(): Promise<Settings> {
  return new Promise(resolve => {
    try {
      chrome.storage.local.get([SETTINGS_CHROME_STORAGE_KEY], res => {
        resolve(mergeSettings(res?.[SETTINGS_CHROME_STORAGE_KEY]))
      })
    } catch {
      resolve(getDefaultSettings())
    }
  })
}

function secureKeyFor(id: AgentProviderId): string {
  return 'agent_apiKey_' + id
}

export interface UseAgentSettingsResult {
  settings: Settings
  /** Hydrated apiKey for the active provider; '' until loaded. */
  activeApiKey: string
  /** True while the initial async load is in flight. */
  loading: boolean
  /** Combined: is the current configuration usable? */
  isUsable: boolean
  /** Reason why it's not usable, in user-facing language. */
  notUsableReason?: string
  reload: () => void
}

export function useAgentSettings(): UseAgentSettingsResult {
  const [settings, setSettings] = useState<Settings>(() => getDefaultSettings())
  const [activeApiKey, setActiveApiKey] = useState<string>('')
  const [loading, setLoading] = useState(true)

  const reload = useCallback(() => {
    setLoading(true)
    readSettingsFromChromeStorage()
      .then(async s => {
        setSettings(s)
        const key = await getSecure(secureKeyFor(s.agent_provider)).catch(() => '')
        setActiveApiKey(key || '')
      })
      .finally(() => setLoading(false))
  }, [])

  // Initial load + reload on chrome.storage changes.
  useEffect(() => {
    reload()
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local') return
      if (SETTINGS_CHROME_STORAGE_KEY in changes || 'pm_agent_secure' in changes) {
        reload()
      }
    }
    try { chrome.storage.onChanged.addListener(onChanged) } catch {}
    return () => {
      try { chrome.storage.onChanged.removeListener(onChanged) } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload])

  // Hydrate the current provider's API key whenever the active provider id changes.
  useEffect(() => {
    let cancelled = false
    const id = settings.agent_provider
    getSecure(secureKeyFor(id))
      .then(k => { if (!cancelled) setActiveApiKey(k || '') })
      .catch(() => { if (!cancelled) setActiveApiKey('') })
    return () => { cancelled = true }
  }, [settings.agent_provider])

  let notUsableReason: string | undefined
  if (loading) {
    notUsableReason = '加载配置中…'
  } else if (!settings.agent_enabled) {
    notUsableReason = 'Agent 高级模式未启用。请在选项页打开 "AI 高级模式" 开关。'
  } else if (!activeApiKey) {
    notUsableReason = '当前模型供应商未配置 API Key。请在选项页填写后重试。'
  } else if (!settings.agent_providers[settings.agent_provider]?.model) {
    notUsableReason = '当前模型供应商未配置模型名。'
  } else if (!['openai', 'opencode-go', 'custom'].includes(settings.agent_provider)) {
    notUsableReason = '当前仅支持 OpenAI 兼容协议。请切换到 OpenAI、OpenCode Go 或自定义供应商。'
  }

  return {
    settings,
    activeApiKey,
    loading,
    isUsable: !notUsableReason,
    notUsableReason,
    reload,
  }
}
