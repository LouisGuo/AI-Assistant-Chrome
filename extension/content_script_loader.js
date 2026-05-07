(function () {
  'use strict';

  const serverUrl = 'https://improve-bath-unmanned.ngrok-free.dev';
  const authHeader = 'Basic ' + btoa('oword:1qaz2wsx@E');

  let cachedScripts = [];
  let executedUrls = {};
  let lastUrl = window.location.href;
  let isChecking = false;

  function executeInMainWorld(code) {
    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage({ type: 'executeInMainWorld', code }, (response) => {
          if (chrome.runtime.lastError || !response || !response.success) {
            reject(new Error(chrome.runtime.lastError?.message || (response && response.error) || '执行失败'));
            return;
          }
          resolve();
        });
      } catch (e) {
        reject(e);
      }
    });
  }

  function parseMatchPatterns(content) {
    const patterns = [];
    const matchRegex = /\/\/\s*@(?:match|include)\s+(.+)/gi;
    let match;
    while ((match = matchRegex.exec(content)) !== null) {
      patterns.push(match[1].trim());
    }
    return patterns;
  }

  function matchUrl(pattern, url) {
    try {
      const urlWithoutQuery = url.split('?')[0].split('#')[0];
      const regex = pattern
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '\\?');
      const fullRegex = new RegExp('^' + regex + '$', 'i');
      return fullRegex.test(urlWithoutQuery);
    } catch (e) {
      return false;
    }
  }

  function shouldRunScript(content, currentUrl) {
    const patterns = parseMatchPatterns(content);
    if (patterns.length === 0) return true;
    for (const pattern of patterns) {
      if (matchUrl(pattern, currentUrl)) return true;
    }
    return false;
  }

  function runScriptContent(script) {
    let codeToRun = script.content;
    if (script.content.includes('// ==UserScript==')) {
      const match = script.content.match(/\/\/\s*==\/UserScript==\s*\n([\s\S]*)/);
      if (match) codeToRun = match[1];
    }
    return executeInMainWorld(codeToRun);
  }

  async function loadAndRunScripts() {
    try {
      const listResp = await fetch(serverUrl + '/file?path=oword/', {
        method: 'GET',
        headers: {
          'Authorization': authHeader,
          'ngrok-skip-browser-warning': 'true'
        }
      });
      if (!listResp.ok) {
        chrome.runtime.sendMessage({ type: 'updateBadge', count: 0 });
        return;
      }
      const files = await listResp.json();
      if (!files || files.length === 0) {
        chrome.runtime.sendMessage({ type: 'updateBadge', count: 0 });
        return;
      }

      const jsFiles = files.filter(f => f.type === 'file' && f.name.endsWith('.user.js'));
      const currentUrl = window.location.href;
      lastUrl = currentUrl;

      cachedScripts = [];
      let executedCount = 0;

      for (const file of jsFiles) {
        try {
          const contentResp = await fetch(serverUrl + '/file/content?path=' + encodeURIComponent(file.path), {
            method: 'GET',
            headers: {
              'Authorization': authHeader,
              'ngrok-skip-browser-warning': 'true'
            }
          });
          if (!contentResp.ok) continue;
          let content = await contentResp.text();
          try {
            const parsed = JSON.parse(content);
            if (parsed.content) content = parsed.content;
          } catch {}

          const scriptEntry = { name: file.name, content: content };
          cachedScripts.push(scriptEntry);

          if (!shouldRunScript(content, currentUrl)) {
            console.log('[Script Loader] 跳过脚本 ' + file.name + ' (@match 不匹配当前页面)');
            continue;
          }

          await runScriptContent(scriptEntry);
          executedUrls[file.name + '::' + currentUrl] = true;
          executedCount++;
          console.log('[Script Loader] 已执行脚本: ' + file.name);
        } catch (e) {
          console.error('[Script Loader] 执行脚本失败: ' + file.name, e);
        }
      }

      chrome.runtime.sendMessage({ type: 'updateBadge', count: executedCount });
    } catch (e) {
      console.error('[Script Loader] 加载脚本清单失败', e);
    }
  }

  async function waitForDomStable(timeout) {
    return new Promise((resolve) => {
      let timer = null;
      let settled = false;
      const observer = new MutationObserver(() => {
        if (settled) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          settled = true;
          observer.disconnect();
          resolve();
        }, 300);
      });
      observer.observe(document.body || document.documentElement, {
        childList: true,
        subtree: true
      });
      timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          observer.disconnect();
          resolve();
        }
      }, timeout);
    });
  }

  async function onUrlChange(newUrl) {
    if (isChecking) return;
    isChecking = true;
    try {
      const currentUrl = newUrl || window.location.href;
      if (currentUrl === lastUrl) return;
      const oldUrl = lastUrl;
      lastUrl = currentUrl;
      console.log('[Script Loader] URL changed: ' + oldUrl + ' -> ' + currentUrl);

      if (cachedScripts.length === 0) {
        console.log('[Script Loader] No cached scripts, skipping');
        return;
      }

      await waitForDomStable(3000);

      let executedCount = 0;
      for (const script of cachedScripts) {
        const key = script.name + '::' + currentUrl;
        if (executedUrls[key]) continue;

        const isMatch = shouldRunScript(script.content, currentUrl);
        if (isMatch) {
          try {
            await runScriptContent(script);
            executedUrls[key] = true;
            executedCount++;
            console.log('[Script Loader] SPA导航后执行脚本: ' + script.name);
          } catch (e) {
            console.error('[Script Loader] SPA导航后执行脚本失败: ' + script.name, e);
          }
        }
      }
      if (executedCount > 0) {
        chrome.runtime.sendMessage({ type: 'updateBadge', count: executedCount });
      }
    } finally {
      isChecking = false;
    }
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'aiNetUrlChange') {
      onUrlChange(message.url);
    }
  });

  setInterval(() => {
    const href = window.location.href;
    if (href !== lastUrl) {
      onUrlChange(href);
    }
  }, 300);

  loadAndRunScripts();
})();
