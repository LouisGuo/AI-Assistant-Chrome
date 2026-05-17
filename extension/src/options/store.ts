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

export interface Settings {
  editor_list_sort: SortOrder
  editor_list_descriptions: boolean
  editor_autoCloseBrackets: boolean
  editor_autoHint: boolean
  editor_javascriptLint: boolean
  editor_showWhitespace: boolean
  editor_tabSize: number
  theme_mode: 'light' | 'dark' | 'auto'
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
  }
}

async function loadSettings(): Promise<Settings> {
  const defaults = getDefaultSettings()
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) {
      const saved = JSON.parse(raw)
      return { ...defaults, ...saved }
    }
  } catch {}
  return defaults
}

function persistSettingsToStorage(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {}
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