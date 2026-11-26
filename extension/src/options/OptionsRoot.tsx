import { useEffect, useReducer, useMemo, useRef } from 'react'
import { AppContext, appReducer, createInitialState, type Settings } from './store'
import { writeFileContent, checkPermission } from '../utils/script-fs'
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

  // Persist full settings as settings.json to the user's script directory.
  // Never call requestPermission() from this passive effect: restored handles
  // require a user gesture, otherwise Chrome throws NotAllowedError.
  useEffect(() => {
    if (!state.dirHandle) return
    const dirHandle = state.dirHandle
    const content = JSON.stringify(state.settings, null, 2)

    if (writeTimerRef.current) clearTimeout(writeTimerRef.current)
    writeTimerRef.current = setTimeout(async () => {
      try {
        if (await checkPermission(dirHandle) !== 'granted') {
          console.warn('[settings.json] 写入权限未授予，请在页面中重新授权后再保存')
          return
        }
        await writeFileContent(dirHandle, 'settings.json', content)
        console.log('[settings.json] 已保存到本地脚本目录')
      } catch (err: any) {
        const message = err instanceof DOMException
          ? `${err.name}: ${err.message}`
          : err?.message || String(err)
        console.error('[settings.json] 写入失败:', message)
      }
    }, 300)

    return () => {
      if (writeTimerRef.current) clearTimeout(writeTimerRef.current)
    }
  }, [state.settings, state.dirHandle])

  return (
    <AppContext.Provider value={{ state, dispatch }}>
      <App />
    </AppContext.Provider>
  )
}
