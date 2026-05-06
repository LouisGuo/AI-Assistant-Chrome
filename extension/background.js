const badgeCounts = {};

chrome.action.onClicked.addListener((tab) => {
  if (tab.id) {
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content_ai_assistant.js"]
    });
  }
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  const tabId = activeInfo.tabId;
  const count = badgeCounts[tabId] || 0;
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '', tabId: tabId });
  chrome.action.setBadgeBackgroundColor({ color: '#81c784', tabId: tabId });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    delete badgeCounts[tabId];
    chrome.action.setBadgeText({ text: '', tabId: tabId });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  delete badgeCounts[tabId];
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'updateBadge') {
    const tabId = sender.tab ? sender.tab.id : null;
    if (tabId) {
      const count = message.count || 0;
      badgeCounts[tabId] = count;
      chrome.action.setBadgeText({ text: count > 0 ? String(count) : '', tabId: tabId });
      chrome.action.setBadgeBackgroundColor({ color: '#81c784', tabId: tabId });
    }
    return;
  }
  if (message.type === 'executeInMainWorld') {
    chrome.scripting.executeScript({
      target: { tabId: sender.tab.id },
      world: 'MAIN',
      func: (code) => {
        try {
          var fn = new Function(code);
          fn();
          return { success: true };
        } catch (e) {
          return { success: false, error: '页面 CSP 禁止动态脚本执行: ' + e.message };
        }
      },
      args: [message.code]
    }).then((results) => {
      if (results && results[0] && results[0].result) {
        sendResponse(results[0].result);
      } else {
        sendResponse({ success: false, error: '执行失败' });
      }
    }).catch((e) => {
      sendResponse({ success: false, error: e.message });
    });
    return true;
  }
  if (message.type === 'injectNetworkMonitor') {
    chrome.scripting.executeScript({
      target: { tabId: sender.tab.id },
      world: 'MAIN',
      files: ['network_monitor.js']
    }).then((results) => {
      sendResponse({ success: true });
    }).catch((e) => {
      sendResponse({ success: false, error: e.message });
    });
    return true;
  }
  if (message.type === 'removeNetworkMonitor') {
    chrome.scripting.executeScript({
      target: { tabId: sender.tab.id },
      world: 'MAIN',
      func: () => { window.__aiNetMonitorActive = false; }
    }).then((results) => {
      sendResponse({ success: true });
    }).catch((e) => {
      sendResponse({ success: false, error: e.message });
    });
    return true;
  }
});