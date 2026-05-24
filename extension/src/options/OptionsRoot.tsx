import { useEffect, useReducer, useMemo, useRef } from 'react'
import { AppContext, appReducer, createInitialState, type Settings } from './store'
import { writeFileContent, requestPermission } from '../utils/script-fs'
import App from './App'

interface Props {
  initialSettings: Settings
}

/**
 * Inner root that owns the useReducer. Receiving Settings as a prop ensures
 * the reducer is initialized exactly once with fully-hydrated state (incl.
 * API keys from chrome.storage.local) on its very first render.
 */
export default function OptionsRoot({ initialSettings }: Props) {
  const initialState = useMemo(() => createInitialState(initialSettings), [initialSettings])
  const [state, dispatch] = useReducer(appReducer, initialState)
  const writeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // One-shot sync on mount: re-persist the loaded settings so content-script-
  // visible mirrors (chrome.storage.local) are guaranteed to exist even for
  // users who saved settings before that mirror was introduced.
  useEffect(() => {
    dispatch({ type: 'UPDATE_SETTINGS', settings: {} })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Persist full settings as settings.json to the user's script directory
  useEffect(() => {
    if (!state.dirHandle) return
    const content = JSON.stringify(state.settings, null, 2)

    if (writeTimerRef.current) clearTimeout(writeTimerRef.current)
    writeTimerRef.current = setTimeout(() => {
      requestPermission(state.dirHandle!)
        .then(granted => {
          if (!granted) {
            console.warn('[settings.json] 写入权限未授予，设置未保存到本地目录')
            return
          }
          return writeFileContent(state.dirHandle!, 'settings.json', content)
        })
        .then(() => {
          console.log('[settings.json] 已保存到本地脚本目录')
        })
        .catch(err => {
          console.error('[settings.json] 写入失败:', err)
        })
    }, 300)
  }, [state.settings, state.dirHandle])

  return (
    <AppContext.Provider value={{ state, dispatch }}>
      <App />
    </AppContext.Provider>
  )
}
