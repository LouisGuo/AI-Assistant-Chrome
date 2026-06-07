import { classifyResourceType } from '@/utils/resource-classify'
import { sendToTab } from '@/services/message'
import type { AiNetWebRequestMessage } from '@/types/message'

const monitoredTabs = new Set<number>()

let onBeforeRequestListener: ((details: chrome.webRequest.WebRequestBodyDetails) => void) | null = null
let onCompletedListener: ((details: chrome.webRequest.WebResponseCacheDetails) => void) | null = null
let onErrorOccurredListener: ((details: chrome.webRequest.WebResponseErrorDetails) => void) | null = null
let listenersActive = false

function ensureListeners() {
  if (listenersActive) return
  listenersActive = true

  onBeforeRequestListener = (details) => {
    if (!monitoredTabs.has(details.tabId)) return
    if (details.type === 'xmlhttprequest' || details.type === 'fetch') return
    sendToTab<AiNetWebRequestMessage>(details.tabId, {
      type: 'aiNetWebRequest',
      phase: 'req',
      data: {
        id: 'wr_' + details.requestId,
        url: details.url,
        method: details.method || 'GET',
        type: details.type,
        resourceType: classifyResourceType(details.url, ''),
        status: null,
        reqHeaders: {},
        resHeaders: {},
        reqBody: null,
        resBody: null,
        pending: true,
        timestamp: details.timeStamp,
        size: 0,
        duration: 0,
      },
    })
  }

  onCompletedListener = (details) => {
    if (!monitoredTabs.has(details.tabId)) return
    if (details.type === 'xmlhttprequest' || details.type === 'fetch') return
    const resHeaders: Record<string, string> = {}
    if (details.responseHeaders) {
      details.responseHeaders.forEach(function (h) {
        resHeaders[h.name.toLowerCase()] = h.value || ''
      })
    }
    let contentLength = 0
    try {
      contentLength = parseInt(resHeaders['content-length'], 10) || 0
    } catch (_e) {
      // ignore
    }
    sendToTab<AiNetWebRequestMessage>(details.tabId, {
      type: 'aiNetWebRequest',
      phase: 'res',
      data: {
        id: 'wr_' + details.requestId,
        status: details.statusCode,
        resHeaders: resHeaders,
        resourceType: classifyResourceType(details.url, resHeaders['content-type'] || ''),
        pending: false,
        size: contentLength,
        duration: 0,
      },
    })
  }

  onErrorOccurredListener = (details) => {
    if (!monitoredTabs.has(details.tabId)) return
    if (details.type === 'xmlhttprequest' || details.type === 'fetch') return
    sendToTab<AiNetWebRequestMessage>(details.tabId, {
      type: 'aiNetWebRequest',
      phase: 'res',
      data: {
        id: 'wr_' + details.requestId,
        status: 0,
        resHeaders: {},
        resBody: 'Error: ' + details.error,
        resourceType: classifyResourceType(details.url, ''),
        pending: false,
        size: 0,
        duration: 0,
      },
    })
  }

  chrome.webRequest.onBeforeRequest.addListener(onBeforeRequestListener, { urls: ['<all_urls>'] })
  chrome.webRequest.onCompleted.addListener(onCompletedListener, { urls: ['<all_urls>'] }, ['responseHeaders'])
  chrome.webRequest.onErrorOccurred.addListener(onErrorOccurredListener, { urls: ['<all_urls>'] })
}

function removeListeners() {
  if (!listenersActive) return
  if (onBeforeRequestListener) chrome.webRequest.onBeforeRequest.removeListener(onBeforeRequestListener)
  if (onCompletedListener) chrome.webRequest.onCompleted.removeListener(onCompletedListener)
  if (onErrorOccurredListener) chrome.webRequest.onErrorOccurred.removeListener(onErrorOccurredListener)
  onBeforeRequestListener = null
  onCompletedListener = null
  onErrorOccurredListener = null
  listenersActive = false
}

export function initNetworkListener() {
  chrome.tabs.onRemoved.addListener((tabId) => {
    monitoredTabs.delete(tabId)
    if (monitoredTabs.size === 0) {
      removeListeners()
    }
  })
}

export function addMonitoredTab(tabId: number) {
  monitoredTabs.add(tabId)
  ensureListeners()
}

export function removeMonitoredTab(tabId: number) {
  monitoredTabs.delete(tabId)
  if (monitoredTabs.size === 0) {
    removeListeners()
  }
}