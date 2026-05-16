import { sendToTab } from '@/services/message'
import type { AiNetUrlChangeMessage } from '@/types/message'

export function initNavigationListener() {
  chrome.webNavigation.onHistoryStateUpdated.addListener((details) => {
    if (details.frameId !== 0) return
    console.log('[Prompt Monkey] onHistoryStateUpdated:', details.tabId, details.url)
    sendToTab<AiNetUrlChangeMessage>(details.tabId, {
      type: 'aiNetUrlChange',
      url: details.url,
    })
  })

  chrome.webNavigation.onReferenceFragmentUpdated.addListener((details) => {
    if (details.frameId !== 0) return
    console.log('[Prompt Monkey] onReferenceFragmentUpdated:', details.tabId, details.url)
    sendToTab<AiNetUrlChangeMessage>(details.tabId, {
      type: 'aiNetUrlChange',
      url: details.url,
    })
  })
}
