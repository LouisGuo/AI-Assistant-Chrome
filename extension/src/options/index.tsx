import { useState, useEffect, useReducer, useMemo } from 'react'
import { AppContext, appReducer, createInitialState, loadSettings, getDefaultSettings } from './store'
import App from './App'
import './App.css'

function OptionsIndex() {
  const [settings, setSettingsState] = useState<ReturnType<typeof getDefaultSettings> | null>(null)

  useEffect(() => {
    loadSettings().then(s => setSettingsState(s))
  }, [])

  const effectiveSettings = settings ?? getDefaultSettings()
  const initialState = useMemo(() => createInitialState(effectiveSettings), [effectiveSettings])
  const [state, dispatch] = useReducer(appReducer, initialState)

  if (!settings) {
    return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>Loading...</div>
  }

  return (
    <AppContext.Provider value={{ state, dispatch }}>
      <App />
    </AppContext.Provider>
  )
}

export default OptionsIndex