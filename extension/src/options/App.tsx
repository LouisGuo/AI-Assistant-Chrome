import { useState, useRef, useEffect, useCallback } from 'react'
import { useAppState } from './store'
import { getAllScripts, requestPermission, saveHandleToIDB, selectDirectory } from './filesystem'
import { generateNewScript } from './us-parser'
import { uniqueId } from './utils'
import { sendCheckFsConfigured } from '../services/message'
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
        await loadScripts(state.dirHandle)
      } else {
        dispatch({ type: 'ADD_NOTIFICATION', notification: { message: 'Permission denied', type: 'error' } })
      }
    } catch (e: any) {
      dispatch({ type: 'ADD_NOTIFICATION', notification: { message: `Authorization failed: ${e.message}`, type: 'error' } })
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
      await loadScripts(handle)
      sendCheckFsConfigured().catch(() => {})
    } catch (e: any) {
      dispatch({ type: 'ADD_NOTIFICATION', notification: { message: `Failed to select directory: ${e.message}`, type: 'error' } })
      setAuthState('no-handle')
    }
  }

  const handleNewItem = (type: 'js' | 'css') => {
    if (codeChanged) {
      if (!window.confirm('You have unsaved changes which will be lost if you continue. Are you sure?')) return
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
      description: 'This is your new script, start writing code',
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
        <span>Initializing app...</span>
        {isLoading && <Loader />}
      </div>
    )
  }

  if (authState === 'no-handle') {
    return (
      <div className="initializer">
        <img src={iconUrl} alt="Prompt Monkey" className="initializer-logo" />
        <h2>Prompt Monkey Script Manager</h2>
        <p>Select a local folder to manage your scripts</p>
        <button className="initializer-btn" onClick={handleSelectDirectory}>
          📂 Choose Script Folder
        </button>
        <p className="initializer-hint">
          .user.js and .user.css files in the folder will appear in the script list
        </p>
      </div>
    )
  }

  if (authState === 'need-auth') {
    return (
      <div className="initializer">
        <img src={iconUrl} alt="Prompt Monkey" className="initializer-logo" />
        <h2>Prompt Monkey Script Manager</h2>
        <p>Need to reauthorize access to the script folder</p>
        <button className="initializer-btn" onClick={handleReauthorize}>
          🔓 Reauthorize
        </button>
        <button className="initializer-btn-secondary" onClick={handleSelectDirectory}>
          Choose a different folder
        </button>
      </div>
    )
  }

  if (authState === 'error') {
    return (
      <div className="initializer">
        <img src={iconUrl} alt="Prompt Monkey" className="initializer-logo" />
        <h2>Prompt Monkey Script Manager</h2>
        <p>Failed to initialize. Please select a folder.</p>
        <button className="initializer-btn" onClick={handleSelectDirectory}>
          📂 Choose Script Folder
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