export function initNavigationListener() {
  chrome.webNavigation.onHistoryStateUpdated.addListener((details) => {
    if (details.frameId !== 0) return
    console.log('[Prompt Monkey] onHistoryStateUpdated:', details.tabId, details.url)
    try {
      chrome.tabs.sendMessage(details.tabId, {
        type: 'aiNetUrlChange',
        url: details.url,
      }).catch(() => {})
    } catch (_e) {
      // ignore
    }
  })

  chrome.webNavigation.onReferenceFragmentUpdated.addListener((details) => {
    if (details.frameId !== 0) return
    console.log('[Prompt Monkey] onReferenceFragmentUpdated:', details.tabId, details.url)
    try {
      chrome.tabs.sendMessage(details.tabId, {
        type: 'aiNetUrlChange',
        url: details.url,
      }).catch(() => {})
    } catch (_e) {
      // ignore
    }
  })
}
