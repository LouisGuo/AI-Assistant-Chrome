import { useEffect, useReducer, useMemo } from 'react'
import { AppContext, appReducer, createInitialState, type Settings } from './store'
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

  // One-shot sync on mount: re-persist the loaded settings so content-script-
  // visible mirrors (chrome.storage.local) are guaranteed to exist even for
  // users who saved settings before that mirror was introduced.
  useEffect(() => {
    dispatch({ type: 'UPDATE_SETTINGS', settings: {} })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <AppContext.Provider value={{ state, dispatch }}>
      <App />
    </AppContext.Provider>
  )
}
