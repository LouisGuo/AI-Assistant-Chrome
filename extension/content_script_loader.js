(function () {
  'use strict';

  const serverUrl = 'https://improve-bath-unmanned.ngrok-free.dev';
  const authHeader = 'Basic ' + btoa('oword:1qaz2wsx@E');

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
    const matchRegex = /\/\/\s*@match\s+(.+)/gi;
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

  async function loadAndRunScripts() {
    let executedCount = 0;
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

          if (!shouldRunScript(content, currentUrl)) {
            console.log('[Script Loader] 跳过脚本 ' + file.name + ' (@match 不匹配当前页面)');
            continue;
          }

          let codeToRun = content;
          if (content.includes('// ==UserScript==')) {
            const match = content.match(/\/\/\s*==\/UserScript==\s*\n([\s\S]*)/);
            if (match) codeToRun = match[1];
          }

          await executeInMainWorld(codeToRun);
          executedCount++;
          console.log('[Script Loader] 已执行脚本: ' + file.name);
        } catch (e) {
          console.error('[Script Loader] 执行脚本失败: ' + file.name, e);
        }
      }
    } catch (e) {
      console.error('[Script Loader] 加载脚本清单失败', e);
    }

    chrome.runtime.sendMessage({ type: 'updateBadge', count: executedCount });
  }

  loadAndRunScripts();
})();