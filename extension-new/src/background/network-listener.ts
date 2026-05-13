import { classifyResourceType } from '@/utils/resource-classify'
import { sendToTab } from '@/services/message'
import type { AiNetWebRequestMessage } from '@/types/message'

const monitoredTabs = new Set<number>()

export function initNetworkListener() {
  chrome.webRequest.onBeforeRequest.addListener(
    (details) => {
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
    },
    { urls: ['<all_urls>'] }
  )

  chrome.webRequest.onCompleted.addListener(
    (details) => {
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
    },
    { urls: ['<all_urls>'] },
    ['responseHeaders']
  )

  chrome.webRequest.onErrorOccurred.addListener(
    (details) => {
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
    },
    { urls: ['<all_urls>'] }
  )
}

export function addMonitoredTab(tabId: number) {
  monitoredTabs.add(tabId)
}

export function removeMonitoredTab(tabId: number) {
  monitoredTabs.delete(tabId)
}
