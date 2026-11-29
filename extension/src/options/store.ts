import { createContext, useContext, useReducer, useState, useEffect, useCallback, type ReactNode, type Dispatch } from 'react'
import { uniqueId } from './utils'

export interface ScriptItem {
  filename: string
  name: string
  description: string
  type: 'js' | 'css'
  disabled: boolean
  active: boolean
  visible: boolean
  temp: boolean
  lastModified: number
  content: string
  canUpdate: boolean
  remote: string | null
  match: string[]
}

export type SortOrder = 'nameAsc' | 'nameDesc' | 'lastModifiedAsc' | 'lastModifiedDesc'

export type AgentProviderId = 'openai' | 'opencode-go' | 'anthropic' | 'gemini' | 'custom'
export type AgentTransport = 'direct' | 'background'

export interface AgentProviderConfig {
  baseURL: string
  /** API key is NEVER persisted to localStorage. It lives in chrome.storage.local
   * via storage/secure.ts. Kept here purely as in-memory mirror after load. */
  apiKey: string
  model: string
}

export interface Settings {
  editor_list_sort: SortOrder
  editor_list_descriptions: boolean
  editor_autoCloseBrackets: boolean
  editor_autoHint: boolean
  editor_javascriptLint: boolean
  editor_showWhitespace: boolean
  editor_tabSize: number
  theme_mode: 'light' | 'dark' | 'auto'

  /** AI 模型配置（普通模式与 Agent Mode 共用） */
  agent_enabled: boolean
  agent_provider: AgentProviderId
  agent_transport: AgentTransport
  agent_providers: Record<AgentProviderId, AgentProviderConfig>
  agent_max_steps: number
  agent_temperature: number
  agent_token_budget: number
  /** Extra tool names the user wants auto-approved (in addition to tools whose
   *  defaultRequireApproval is false). */
  agent_auto_approve: string[]
}

export type StateFlag = 'init' | 'init-error' | 'items-loading' | 'saving' | 'fetching' | 'ready' | 'settings'

export interface Notification {
  id: string
  message: string
  type: 'info' | 'warn' | 'error'
  createdAt: number
}

export interface AppState {
  dirHandle: FileSystemDirectoryHandle | null
  items: ScriptItem[]
  settings: Settings
  stateFlags: Set<StateFlag>
  notifications: Notification[]
}

export type Action =
  | { type: 'SET_DIR_HANDLE'; handle: FileSystemDirectoryHandle | null }
  | { type: 'SET_ITEMS'; items: ScriptItem[] }
  | { type: 'UPDATE_ITEM'; index: number; item: Partial<ScriptItem> }
  | { type: 'REMOVE_ITEM'; index: number }
  | { type: 'ADD_ITEM'; item: ScriptItem }
  | { type: 'ADD_STATE_FLAG'; flag: StateFlag }
  | { type: 'REMOVE_STATE_FLAG'; flag: StateFlag }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<Settings> }
  | { type: 'ADD_NOTIFICATION'; notification: Omit<Notification, 'id' | 'createdAt'> }
  | { type: 'REMOVE_NOTIFICATION'; id: string }
  | { type: 'RESET' }

const SETTINGS_KEY = 'pm_options_settings'
/** Same payload is mirrored into chrome.storage.local under this key so that
 * content scripts (running on host pages, with a different origin) can read
 * the user's Settings. localStorage alone is per-origin and invisible to
 * content scripts. */
const SETTINGS_CHROME_STORAGE_KEY = 'pm_options_settings'

function getDefaultProviderConfig(id: AgentProviderId): AgentProviderConfig {
  switch (id) {
    case 'openai':
      return { baseURL: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o-mini' }
    case 'opencode-go':
      return { baseURL: 'https://opencode.ai/inference/go/openai/v1', apiKey: '', model: 'kimi-k3' }
    case 'anthropic':
      return { baseURL: 'https://api.anthropic.com', apiKey: '', model: 'claude-3-5-sonnet-latest' }
    case 'gemini':
      return { baseURL: 'https://generativelanguage.googleapis.com/v1beta', apiKey: '', model: 'gemini-1.5-flash' }
    case 'custom':
      return { baseURL: '', apiKey: '', model: '' }
  }
}

export function getDefaultSettings(): Settings {
  return {
    editor_list_sort: 'nameAsc',
    editor_list_descriptions: true,
    editor_autoCloseBrackets: true,
    editor_autoHint: true,
    editor_javascriptLint: true,
    editor_showWhitespace: false,
    editor_tabSize: 2,
    theme_mode: 'auto',

    agent_enabled: false,
    agent_provider: 'openai',
    agent_transport: 'direct',
    agent_providers: {
      openai: getDefaultProviderConfig('openai'),
      'opencode-go': getDefaultProviderConfig('opencode-go'),
      anthropic: getDefaultProviderConfig('anthropic'),
      gemini: getDefaultProviderConfig('gemini'),
      custom: getDefaultProviderConfig('custom'),
    },
    agent_max_steps: 25,
    agent_temperature: 0.2,
    agent_token_budget: 80000,
    agent_auto_approve: [],
  }
}

/**
 * Remove sensitive fields (API keys) before persisting Settings to localStorage.
 * Keys live exclusively in chrome.storage.local via storage/secure.ts.
 */
export function sanitizeSettingsForLocalStorage(settings: Settings): Settings {
  const cloned: Settings = {
    ...settings,
    agent_providers: {
      openai: { ...settings.agent_providers.openai, apiKey: '' },
      'opencode-go': { ...settings.agent_providers['opencode-go'], apiKey: '' },
      anthropic: { ...settings.agent_providers.anthropic, apiKey: '' },
      gemini: { ...settings.agent_providers.gemini, apiKey: '' },
      custom: { ...settings.agent_providers.custom, apiKey: '' },
    },
  }
  return cloned
}

/**
 * Merge persisted Settings with defaults, ensuring nested agent_providers
 * always have every provider id even if the persisted blob is older.
 */
export function mergeWithDefaults(saved: Partial<Settings>, options?: { preserveApiKeys?: boolean }): Settings {
  const defaults = getDefaultSettings()
  const merged: Settings = { ...defaults, ...saved }
  const preserveApiKeys = options?.preserveApiKeys ?? false
  if (saved.agent_providers) {
    merged.agent_providers = {
      openai: { ...defaults.agent_providers.openai, ...saved.agent_providers.openai, apiKey: preserveApiKeys ? (saved.agent_providers.openai?.apiKey ?? '') : '' },
      'opencode-go': { ...defaults.agent_providers['opencode-go'], ...saved.agent_providers['opencode-go'], apiKey: preserveApiKeys ? (saved.agent_providers['opencode-go']?.apiKey ?? '') : '' },
      anthropic: { ...defaults.agent_providers.anthropic, ...saved.agent_providers.anthropic, apiKey: preserveApiKeys ? (saved.agent_providers.anthropic?.apiKey ?? '') : '' },
      gemini: { ...defaults.agent_providers.gemini, ...saved.agent_providers.gemini, apiKey: preserveApiKeys ? (saved.agent_providers.gemini?.apiKey ?? '') : '' },
      custom: { ...defaults.agent_providers.custom, ...saved.agent_providers.custom, apiKey: preserveApiKeys ? (saved.agent_providers.custom?.apiKey ?? '') : '' },
    }
  } else {
    merged.agent_providers = defaults.agent_providers
  }
  return merged
}

async function loadSettings(): Promise<Settings> {
  let settings = getDefaultSettings()

  // Try chrome.storage.local first — it's the source of truth that's shared
  // across contexts (options page + content scripts).
  let fromChromeStorage: Partial<Settings> | null = null
  try {
    fromChromeStorage = await new Promise<Partial<Settings> | null>(resolve => {
      try {
        chrome.storage.local.get([SETTINGS_CHROME_STORAGE_KEY], res => {
          resolve((res?.[SETTINGS_CHROME_STORAGE_KEY] as Partial<Settings>) || null)
        })
      } catch {
        resolve(null)
      }
    })
  } catch {}

  if (fromChromeStorage) {
    settings = mergeWithDefaults(fromChromeStorage)
  } else {
    // Fallback: localStorage (legacy / same-origin only).
    try {
      const raw = localStorage.getItem(SETTINGS_KEY)
      if (raw) {
        const saved = JSON.parse(raw)
        settings = mergeWithDefaults(saved)
      }
    } catch {}
  }

  // Hydrate API keys from chrome.storage.local (never in localStorage)
  try {
    const { getSecureMany } = await import('@/storage/secure')
    const keys = await getSecureMany([
      'agent_apiKey_openai',
      'agent_apiKey_opencode-go',
      'agent_apiKey_anthropic',
      'agent_apiKey_gemini',
      'agent_apiKey_custom',
    ])
    settings = {
      ...settings,
      agent_providers: {
        openai: { ...settings.agent_providers.openai, apiKey: keys.agent_apiKey_openai || '' },
        'opencode-go': { ...settings.agent_providers['opencode-go'], apiKey: keys['agent_apiKey_opencode-go'] || '' },
        anthropic: { ...settings.agent_providers.anthropic, apiKey: keys.agent_apiKey_anthropic || '' },
        gemini: { ...settings.agent_providers.gemini, apiKey: keys.agent_apiKey_gemini || '' },
        custom: { ...settings.agent_providers.custom, apiKey: keys.agent_apiKey_custom || '' },
      },
    }
  } catch {}

  return settings
}

function persistSettingsToStorage(settings: Settings): void {
  const safe = sanitizeSettingsForLocalStorage(settings)
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(safe))
  } catch {}

  // Mirror the sanitized (key-less) settings into chrome.storage.local so
  // content scripts on host pages can read them — they live in a different
  // origin and cannot see options-page localStorage.
  try {
    chrome.storage.local.set({ [SETTINGS_CHROME_STORAGE_KEY]: safe })
  } catch {}

  // Persist API keys to chrome.storage.local under separate (obfuscated) slots.
  import('@/storage/secure').then(({ setSecureMany }) => {
    setSecureMany({
      agent_apiKey_openai: settings.agent_providers.openai.apiKey || '',
      'agent_apiKey_opencode-go': settings.agent_providers['opencode-go'].apiKey || '',
      agent_apiKey_anthropic: settings.agent_providers.anthropic.apiKey || '',
      agent_apiKey_gemini: settings.agent_providers.gemini.apiKey || '',
      agent_apiKey_custom: settings.agent_providers.custom.apiKey || '',
    }).catch(() => {})
  }).catch(() => {})
}

function createInitialState(settings: Settings): AppState {
  return {
    dirHandle: null,
    items: [],
    settings,
    stateFlags: new Set<StateFlag>(['init']),
    notifications: [],
  }
}

function appReducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_DIR_HANDLE':
      return { ...state, dirHandle: action.handle }
    case 'SET_ITEMS':
      return { ...state, items: action.items }
    case 'UPDATE_ITEM': {
      const items = [...state.items]
      items[action.index] = { ...items[action.index], ...action.item }
      return { ...state, items }
    }
    case 'REMOVE_ITEM':
      return { ...state, items: state.items.filter((_, i) => i !== action.index) }
    case 'ADD_ITEM':
      return { ...state, items: [action.item, ...state.items] }
    case 'ADD_STATE_FLAG': {
      const flags = new Set(state.stateFlags)
      flags.add(action.flag)
      return { ...state, stateFlags: flags }
    }
    case 'REMOVE_STATE_FLAG': {
      const flags = new Set(state.stateFlags)
      flags.delete(action.flag)
      return { ...state, stateFlags: flags }
    }
    case 'UPDATE_SETTINGS': {
      const newSettings = { ...state.settings, ...action.settings }
      persistSettingsToStorage(newSettings)
      return { ...state, settings: newSettings }
    }
    case 'ADD_NOTIFICATION': {
      const notification: Notification = {
        ...action.notification,
        id: uniqueId(),
        createdAt: Date.now(),
      }
      return { ...state, notifications: [...state.notifications, notification] }
    }
    case 'REMOVE_NOTIFICATION':
      return { ...state, notifications: state.notifications.filter(n => n.id !== action.id) }
    case 'RESET':
      return createInitialState(state.settings)
    default:
      return state
  }
}

interface AppContextValue {
  state: AppState
  dispatch: Dispatch<Action>
}

const AppContext = createContext<AppContextValue | null>(null)

export function useAppState(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useAppState must be used within AppProvider')
  return context
}

export { AppContext, appReducer, createInitialState, loadSettings }