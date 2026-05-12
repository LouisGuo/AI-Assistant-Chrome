import { STORAGE_KEY } from '@/constants/config'

export function getScriptLibrary(): Promise<any[]> {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get([STORAGE_KEY], (result) => {
        try {
          resolve(JSON.parse(result[STORAGE_KEY] || '[]'))
        } catch (_e) {
          resolve([])
        }
      })
    } catch (_e) {
      try {
        resolve(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'))
      } catch (_e2) {
        resolve([])
      }
    }
  })
}

export function saveScriptLibrary(scripts: any[]): Promise<void> {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.set({ [STORAGE_KEY]: JSON.stringify(scripts) }, resolve)
    } catch (_e) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(scripts))
        resolve()
      } catch (_e2) {
        resolve()
      }
    }
  })
}
