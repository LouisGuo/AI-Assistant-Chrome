const badgeCounts = {};
const monitoredTabs = new Set();

function classifyResourceType(url, contentType) {
  if (url) {
    try {
      var u = new URL(url);
      if (u.pathname === "/" || u.pathname === "") return "Doc";
      var segments = u.pathname.split("/");
      var lastSegment = segments[segments.length - 1];
      var dotIdx = lastSegment.lastIndexOf(".");
      if (dotIdx >= 0) {
        var ext = lastSegment.substring(dotIdx + 1).toLowerCase();
        switch (ext) {
          case "html": case "htm": return "Doc";
          case "css": return "CSS";
          case "js": case "mjs": return "JS";
          case "woff": case "woff2": case "ttf": case "otf": case "eot": return "Font";
          case "png": case "jpg": case "jpeg": case "gif": case "svg": case "webp": case "ico": case "bmp": case "avif": return "Img";
          case "mp3": case "mp4": case "wav": case "ogg": case "webm": case "flac": case "m4a": case "m3u8": return "Media";
          case "wasm": return "Wasm";
          case "webmanifest": return "Manifest";
          case "zip": case "rar": case "7z": case "gz": case "tar": case "bz2": return "Other";
        }
      }
    } catch(e) {}
  }
  if (contentType) {
    var ct = contentType.toLowerCase();
    if (ct.includes("text/html")) return "Doc";
    if (ct.includes("css")) return "CSS";
    if (ct.includes("javascript")) return "JS";
    if (ct.includes("font")) return "Font";
    if (ct.includes("image/")) return "Img";
    if (ct.includes("video/") || ct.includes("audio/") || ct.includes("mpegurl")) return "Media";
    if (ct.includes("wasm")) return "Wasm";
    if (ct.includes("manifest")) return "Manifest";
  }
  return "Other";
}

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (!monitoredTabs.has(details.tabId)) return;
    if (details.type === "xmlhttprequest" || details.type === "fetch") return;
    chrome.tabs.sendMessage(details.tabId, {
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
        duration: 0
      }
    }).catch(() => {});
  },
  { urls: ["<all_urls>"] }
);

chrome.webRequest.onCompleted.addListener(
  (details) => {
    if (!monitoredTabs.has(details.tabId)) return;
    if (details.type === "xmlhttprequest" || details.type === "fetch") return;
    var resHeaders = {};
    if (details.responseHeaders) {
      details.responseHeaders.forEach(function(h) { resHeaders[h.name.toLowerCase()] = h.value; });
    }
    var contentLength = 0;
    try { contentLength = parseInt(resHeaders["content-length"], 10) || 0; } catch(e) {}
    chrome.tabs.sendMessage(details.tabId, {
      type: 'aiNetWebRequest',
      phase: 'res',
      data: {
        id: 'wr_' + details.requestId,
        status: details.statusCode,
        resHeaders: resHeaders,
        resourceType: classifyResourceType(details.url, resHeaders["content-type"] || ''),
        pending: false,
        size: contentLength,
        duration: 0
      }
    }).catch(() => {});
  },
  { urls: ["<all_urls>"], types: ["main_frame", "sub_frame", "stylesheet", "script", "image", "font", "object", "media", "websocket", "other", "ping", "csp_report", "webbundle"] },
  ["responseHeaders"]
);

chrome.webRequest.onErrorOccurred.addListener(
  (details) => {
    if (!monitoredTabs.has(details.tabId)) return;
    if (details.type === "xmlhttprequest" || details.type === "fetch") return;
    chrome.tabs.sendMessage(details.tabId, {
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
        duration: 0
      }
    }).catch(() => {});
  },
  { urls: ["<all_urls>"] }
);

chrome.webNavigation.onHistoryStateUpdated.addListener((details) => {
  if (details.frameId !== 0) return;
  console.log('[Prompt Monkey] onHistoryStateUpdated:', details.tabId, details.url);
  try {
    chrome.tabs.sendMessage(details.tabId, {
      type: 'aiNetUrlChange',
      url: details.url
    }).catch(() => {});
  } catch(e) {}
});

chrome.webNavigation.onReferenceFragmentUpdated.addListener((details) => {
  if (details.frameId !== 0) return;
  console.log('[Prompt Monkey] onReferenceFragmentUpdated:', details.tabId, details.url);
  try {
    chrome.tabs.sendMessage(details.tabId, {
      type: 'aiNetUrlChange',
      url: details.url
    }).catch(() => {});
  } catch(e) {}
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.id) {
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content_ai_assistant.js"]
    }).catch(() => {});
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
      try {
        if (results && results[0] && results[0].result) {
          sendResponse(results[0].result);
        } else {
          sendResponse({ success: false, error: '执行失败' });
        }
      } catch(_) {}
    }).catch((e) => {
      try { sendResponse({ success: false, error: e.message }); } catch(_) {}
    });
    return true;
  }
  if (message.type === 'injectNetworkMonitor') {
    monitoredTabs.add(sender.tab.id);
    chrome.scripting.executeScript({
      target: { tabId: sender.tab.id },
      world: 'MAIN',
      files: ['network_monitor.js']
    }).then((results) => {
      try { sendResponse({ success: true }); } catch(_) {}
    }).catch((e) => {
      try { sendResponse({ success: false, error: e.message }); } catch(_) {}
    });
    return true;
  }
  if (message.type === 'removeNetworkMonitor') {
    monitoredTabs.delete(sender.tab.id);
    chrome.scripting.executeScript({
      target: { tabId: sender.tab.id },
      world: 'MAIN',
      func: () => { if (typeof window.__aiNetMonitorCleanup === 'function') window.__aiNetMonitorCleanup(); }
    }).then((results) => {
      try { sendResponse({ success: true }); } catch(_) {}
    }).catch((e) => {
      try { sendResponse({ success: false, error: e.message }); } catch(_) {}
    });
    return true;
  }
  if (message.type === 'getCookies') {
    const tabId = sender.tab ? sender.tab.id : null;
    const url = sender.tab ? sender.tab.url : null;
    if (!url) { sendResponse({ success: false, error: 'No URL' }); return; }
    chrome.cookies.getAll({ url: url }).then((cookies) => {
      sendResponse({ success: true, cookies: cookies.map(c => ({ name: c.name, value: c.value, domain: c.domain, path: c.path })) });
    }).catch((e) => {
      sendResponse({ success: false, error: e.message });
    });
    return true;
  }
  if (message.type === 'getPageStorage') {
    const storageType = message.storageType;
    const tabId = sender.tab ? sender.tab.id : null;
    if (!tabId) { sendResponse({ success: false, error: 'No tab ID' }); return; }
    chrome.scripting.executeScript({
      target: { tabId: tabId },
      world: 'MAIN',
      func: (st) => {
        try {
          var store = st === 'session' ? sessionStorage : localStorage;
          var result = {};
          for (var i = 0; i < store.length; i++) {
            var key = store.key(i);
            result[key] = store.getItem(key);
          }
          return result;
        } catch(e) {
          return { __error: e.message };
        }
      },
      args: [storageType]
    }).then((results) => {
      try {
        if (results && results[0] && results[0].result) {
          var data = results[0].result;
          if (data.__error) {
            sendResponse({ success: false, error: data.__error });
          } else {
            sendResponse({ success: true, data: data });
          }
        } else {
          sendResponse({ success: false, error: 'No result' });
        }
      } catch(_) {}
    }).catch((e) => {
      try { sendResponse({ success: false, error: e.message }); } catch(_) {}
    });
    return true;
  }
});