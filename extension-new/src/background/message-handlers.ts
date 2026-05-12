import { updateBadgeCount } from './badge-manager'
import {
  executeInMainWorld,
  injectNetworkMonitorScript,
  cleanupNetworkMonitorScript,
  executeScriptInMainWorldForStorage,
} from './script-executor'
import { addMonitoredTab, removeMonitoredTab } from './network-listener'

export function initMessageHandlers() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'updateBadge') {
      const tabId = sender.tab ? sender.tab.id : null
      if (tabId) {
        const count = message.count || 0
        updateBadgeCount(tabId, count)
      }
      return
    }

    if (message.type === 'executeInMainWorld') {
      const tabId = sender.tab?.id
      if (!tabId) {
        sendResponse({ success: false, error: 'No tab ID' })
        return
      }
      executeInMainWorld(tabId, message.code).then(sendResponse)
      return true
    }

    if (message.type === 'injectNetworkMonitor') {
      const tabId = sender.tab?.id
      if (!tabId) {
        sendResponse({ success: false, error: 'No tab ID' })
        return
      }
      addMonitoredTab(tabId)
      injectNetworkMonitorScript(tabId).then(sendResponse)
      return true
    }

    if (message.type === 'removeNetworkMonitor') {
      const tabId = sender.tab?.id
      if (!tabId) {
        sendResponse({ success: false, error: 'No tab ID' })
        return
      }
      removeMonitoredTab(tabId)
      cleanupNetworkMonitorScript(tabId).then(sendResponse)
      return true
    }

    if (message.type === 'getCookies') {
      const url = sender.tab ? sender.tab.url : null
      if (!url) {
        sendResponse({ success: false, error: 'No URL' })
        return
      }
      chrome.cookies.getAll({ url: url }).then((cookies) => {
        sendResponse({
          success: true,
          cookies: cookies.map((c) => ({
            name: c.name,
            value: c.value,
            domain: c.domain,
            path: c.path,
          })),
        })
      }).catch((e: Error) => {
        sendResponse({ success: false, error: e.message })
      })
      return true
    }

    if (message.type === 'getPageStorage') {
      const tabId = sender.tab ? sender.tab.id : null
      if (!tabId) {
        sendResponse({ success: false, error: 'No tab ID' })
        return
      }
      executeScriptInMainWorldForStorage(tabId, message.storageType).then((data) => {
        if (data && '__error' in data) {
          sendResponse({ success: false, error: data.__error })
        } else {
          sendResponse({ success: true, data: data as Record<string, string> })
        }
      })
      return true
    }
  })
}
