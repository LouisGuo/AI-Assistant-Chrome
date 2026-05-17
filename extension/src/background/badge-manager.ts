import { loadSavedHandle, requestPermission } from "@/utils/script-fs"

const badgeCounts: Record<number, number> = {}

let fsConfigured = false

async function checkFsConfigured(): Promise<boolean> {
  try {
    const handle = await loadSavedHandle()
    if (!handle) return false
    const granted = await requestPermission(handle, 'readwrite')
    return granted
  } catch {
    return false
  }
}

function updateTabBadge(tabId: number) {
  if (!fsConfigured) {
    chrome.action.setBadgeText({ text: '!', tabId })
    chrome.action.setBadgeBackgroundColor({ color: '#ff9800', tabId })
    return
  }
  const count = badgeCounts[tabId] || 0
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '', tabId })
  chrome.action.setBadgeBackgroundColor({ color: '#81c784', tabId })
}

export function initBadgeManager() {
  chrome.tabs.onActivated.addListener((activeInfo) => {
    updateTabBadge(activeInfo.tabId)
  })

  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === 'loading') {
      delete badgeCounts[tabId]
      updateTabBadge(tabId)
    }
  })

  chrome.tabs.onRemoved.addListener((tabId) => {
    delete badgeCounts[tabId]
  })

  checkFsConfigured().then((configured) => {
    fsConfigured = configured
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      tabs.forEach(tab => tab.id && updateTabBadge(tab.id))
    })
  })
}

export function updateBadgeCount(tabId: number, count: number) {
  badgeCounts[tabId] = count
  if (!fsConfigured) return
  updateTabBadge(tabId)
}

export function notifyFsConfigured() {
  fsConfigured = true
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    tabs.forEach(tab => tab.id && updateTabBadge(tab.id))
  })
}

export function isFsConfigured(): boolean {
  return fsConfigured
}
