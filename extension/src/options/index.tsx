import { useState, useEffect } from 'react'
import { loadSettings, getDefaultSettings, type Settings } from './store'
import OptionsRoot from './OptionsRoot'
import './App.css'

/**
 * Top-level options entry: only mounts <OptionsRoot> after Settings have been
 * loaded asynchronously. This guarantees useReducer inside OptionsRoot is
 * initialized with the *real* settings (including API keys hydrated from
 * chrome.storage.local) rather than placeholder defaults — without this gate,
 * the initial reducer state would be defaults forever and any subsequent
 * UPDATE_SETTINGS would merge against empty values, wiping the API key.
 */
function OptionsIndex() {
  const [settings, setSettings] = useState<Settings | null>(null)

  useEffect(() => {
    loadSettings().then(s => setSettings(s)).catch(() => setSettings(getDefaultSettings()))
  }, [])

  if (!settings) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        加载中...
      </div>
    )
  }

  return <OptionsRoot initialSettings={settings} />
}

export default OptionsIndex
