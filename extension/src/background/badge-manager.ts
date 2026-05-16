const badgeCounts: Record<number, number> = {}

export function initBadgeManager() {
  chrome.tabs.onActivated.addListener((activeInfo) => {
    const tabId = activeInfo.tabId
    const count = badgeCounts[tabId] || 0
    chrome.action.setBadgeText({ text: count > 0 ? String(count) : '', tabId: tabId })
    chrome.action.setBadgeBackgroundColor({ color: '#81c784', tabId: tabId })
  })

  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === 'loading') {
      delete badgeCounts[tabId]
      chrome.action.setBadgeText({ text: '', tabId: tabId })
    }
  })

  chrome.tabs.onRemoved.addListener((tabId) => {
    delete badgeCounts[tabId]
  })
}

export function updateBadgeCount(tabId: number, count: number) {
  badgeCounts[tabId] = count
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '', tabId: tabId })
  chrome.action.setBadgeBackgroundColor({ color: '#81c784', tabId: tabId })
}
