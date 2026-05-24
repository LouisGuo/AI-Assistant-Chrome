import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppState, mergeWithDefaults } from './store'
import { getAllScripts, requestPermission, saveHandleToIDB, selectDirectory } from './filesystem'
import { generateNewScript } from './us-parser'
import { uniqueId } from './utils'
import { sendCheckFsConfigured } from '../services/message'
import { readFile } from '../utils/script-fs'
import Editor from './components/Editor/Editor'
import type { CodeMirrorHandle } from './components/Editor/CodeMirror'
import Sidebar from './components/Sidebar/Sidebar'
import Settings from './components/Settings/Settings'
import ModalWrapper from './components/ModalWrapper'
import NotificationList from './components/Notification'
import Loader from './components/Loader'
import iconUrl from '../../assets/icon.png'

type AuthState = 'loading' | 'no-handle' | 'need-auth' | 'ready' | 'error'

export default function App() {
  const { state, dispatch } = useAppState()
  const cmRef = useRef<CodeMirrorHandle>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [codeChanged, setCodeChanged] = useState(false)
  const [dirPath, setDirPath] = useState<string | null>(null)
  const [authState, setAuthState] = useState<AuthState>('loading')
  const [sidebarWidth, setSidebarWidth] = useState('23svw')
  const [splitterDragging, setSplitterDragging] = useState(false)

  useEffect(() => {
    initApp()
  }, [])

  useEffect(() => {
    const mode = state.settings.theme_mode
    if (mode === 'auto') {
      document.documentElement.removeAttribute('data-theme')
    } else {
      document.documentElement.setAttribute('data-theme', mode)
    }
  }, [state.settings.theme_mode])

  const loadSettingsFromDir = async (handle: FileSystemDirectoryHandle) => {
    try {
      const fileHandle = await handle.getFileHandle('settings.json')
      const { content } = await readFile(fileHandle)
      const parsed = JSON.parse(content)
      const merged = mergeWithDefaults(parsed, { preserveApiKeys: true })
      dispatch({ type: 'UPDATE_SETTINGS', settings: merged })
    } catch {
      // File doesn't exist or is invalid — use existing settings
    }
  }

  const initApp = async () => {
    const { loadSavedHandle } = await import('./filesystem')
    const handle = await loadSavedHandle()

    if (!handle) {
      setAuthState('no-handle')
      dispatch({ type: 'REMOVE_STATE_FLAG', flag: 'init' })
      return
    }

    dispatch({ type: 'SET_DIR_HANDLE', handle })
    setDirPath(handle.name)

    try {
      await loadSettingsFromDir(handle)
      await loadScripts(handle)
      setAuthState('ready')
    } catch {
      setAuthState('need-auth')
      dispatch({ type: 'REMOVE_STATE_FLAG', flag: 'init' })
    }
  }

  const handleReauthorize = async () => {
    if (!state.dirHandle) return
    try {
      const granted = await requestPermission(state.dirHandle)
      if (granted) {
        setAuthState('ready')
        await loadSettingsFromDir(state.dirHandle)
        await loadScripts(state.dirHandle)
      } else {
        dispatch({ type: 'ADD_NOTIFICATION', notification: { message: '权限被拒绝', type: 'error' } })
      }
    } catch (e: any) {
      dispatch({ type: 'ADD_NOTIFICATION', notification: { message: `授权失败: ${e.message}`, type: 'error' } })
    }
  }

  const loadScripts = async (handle: FileSystemDirectoryHandle) => {
    dispatch({ type: 'ADD_STATE_FLAG', flag: 'items-loading' })
    try {
      const { getAllScripts: loadAllScripts } = await import('./filesystem')
      const scripts = await loadAllScripts(handle)
      if (scripts.length > 0) {
        scripts[0].active = true
      }
      dispatch({ type: 'SET_ITEMS', items: scripts })
    } finally {
      dispatch({ type: 'REMOVE_STATE_FLAG', flag: 'items-loading' })
      dispatch({ type: 'REMOVE_STATE_FLAG', flag: 'init' })
      dispatch({ type: 'ADD_STATE_FLAG', flag: 'ready' })
    }
  }

  const handleSelectDirectory = async () => {
    try {
      const handle = await selectDirectory()
      dispatch({ type: 'SET_DIR_HANDLE', handle })
      await saveHandleToIDB(handle)
      setDirPath(handle.name)
      setAuthState('ready')
      await loadSettingsFromDir(handle)
      await loadScripts(handle)
      sendCheckFsConfigured().catch(() => {})
    } catch (e: any) {
      if (e.name === 'AbortError') return
      dispatch({ type: 'ADD_NOTIFICATION', notification: { message: `选择目录失败: ${e.message}`, type: 'error' } })
      if (authState === 'no-handle') {
        setAuthState('no-handle')
      }
    }
  }

  const handleNewItem = (type: 'js' | 'css') => {
    if (codeChanged) {
      if (!window.confirm('你有未保存的更改，继续将会丢失。确定吗？')) return
    }
    const temp = state.items.find(i => i.temp)
    if (temp) {
      const tempIdx = state.items.indexOf(temp)
      dispatch({ type: 'REMOVE_ITEM', index: tempIdx })
    }

    const namePrefix = type === 'js' ? 'NewScript-' : 'NewStyle-'
    const name = namePrefix + uniqueId()
    const filename = type === 'js' ? `${name}.user.js` : `${name}.user.css`
    const content = generateNewScript(name, type)

    const newItem = {
      filename,
      name,
      description: '这是你的新脚本，开始编写代码',
      type: type as 'js' | 'css',
      disabled: false,
      active: true,
      visible: true,
      temp: true,
      lastModified: Date.now(),
      content,
      canUpdate: false,
      remote: null,
      match: ['*://*/*'],
    }

    const currentActiveIdx = state.items.findIndex(i => i.active)
    if (currentActiveIdx >= 0) {
      dispatch({ type: 'UPDATE_ITEM', index: currentActiveIdx, item: { active: false } })
    }
    dispatch({ type: 'ADD_ITEM', item: newItem })
    setCodeChanged(false)
  }

  const isLoading = state.stateFlags.has('items-loading')

  const handleSplitterMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setSplitterDragging(true)
    const startX = e.clientX
    const startWidth = document.querySelector('.sidebar')?.getBoundingClientRect().width || 0
    const onMouseMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX
      const newWidth = Math.max(20 * 16, startWidth + delta)
      setSidebarWidth(newWidth + 'px')
    }
    const onMouseUp = () => {
      setSplitterDragging(false)
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
    }
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
  }, [])

  if (authState === 'loading') {
    return (
      <div className="initializer">
        <img src={iconUrl} alt="Prompt Monkey" className="initializer-logo" />
        <span>正在初始化应用...</span>
        {isLoading && <Loader />}
      </div>
    )
  }

  if (authState === 'no-handle') {
    return (
      <div className="initializer">
        <img src={iconUrl} alt="Prompt Monkey" className="initializer-logo" />
        <h2>Prompt Monkey 脚本管理器</h2>
        <button className="initializer-btn" onClick={handleSelectDirectory}>
          📂 选择脚本文件夹
        </button>
        <p className="initializer-hint">
          文件夹中的 .user.js 和 .user.css 文件将显示在脚本列表中
        </p>
      </div>
    )
  }

  if (authState === 'need-auth') {
    return (
      <div className="initializer">
        <img src={iconUrl} alt="Prompt Monkey" className="initializer-logo" />
        <h2>Prompt Monkey 脚本管理器</h2>
        <p>需要重新授权访问脚本文件夹</p>
        <button className="initializer-btn" onClick={handleReauthorize}>
          🔓 重新授权
        </button>
        <button className="initializer-btn-secondary" onClick={handleSelectDirectory}>
          选择其他文件夹
        </button>
      </div>
    )
  }

  if (authState === 'error') {
    return (
      <div className="initializer">
        <img src={iconUrl} alt="Prompt Monkey" className="initializer-logo" />
        <h2>Prompt Monkey 脚本管理器</h2>
        <p>初始化失败。请选择一个文件夹。</p>
        <button className="initializer-btn" onClick={handleSelectDirectory}>
          📂 选择脚本文件夹
        </button>
      </div>
    )
  }

  return (
    <>
      <div className="main-layout">
        <Sidebar
          onNewItem={handleNewItem}
          onOpenSettings={() => setShowSettings(true)}
          style={{ width: sidebarWidth, minWidth: '20rem' }}
        />
        <div
          className={`splitter${splitterDragging ? ' dragging' : ''}`}
          onMouseDown={handleSplitterMouseDown}
        />
        <Editor
          onCodeChange={setCodeChanged}
          cmRef={cmRef}
        />
      </div>
      {splitterDragging && <div className="resize-mask" />}
      <NotificationList />
      {showSettings && (
        <ModalWrapper closeHandler={() => setShowSettings(false)}>
          <Settings
            closeHandler={() => setShowSettings(false)}
            onSelectDirectory={handleSelectDirectory}
            dirPath={dirPath}
          />
        </ModalWrapper>
      )}
    </>
  )
}