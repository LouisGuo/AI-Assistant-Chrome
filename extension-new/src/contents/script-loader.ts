import { SERVER_CONFIG } from '@/constants/config'
import { shouldRunScript, parseMatchPatterns, matchUrl } from '@/utils/match-pattern'

function executeInMainWorld(code: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage({ type: 'executeInMainWorld', code }, (response) => {
        if (chrome.runtime.lastError || !response || !response.success) {
          reject(
            new Error(
              chrome.runtime.lastError?.message ||
                (response && response.error) ||
                '执行失败'
            )
          )
          return
        }
        resolve()
      })
    } catch (e) {
      reject(e as Error)
    }
  })
}

function runScriptContent(script: { content: string }): Promise<void> {
  let codeToRun = script.content
  if (script.content.includes('// ==UserScript==')) {
    const match = script.content.match(/\/\/\s*==\/UserScript==\s*\n([\s\S]*)/)
    if (match) codeToRun = match[1]
  }
  return executeInMainWorld(codeToRun)
}

let cachedScripts: Array<{ name: string; content: string }> = []
let executedUrls: Record<string, boolean> = {}
let lastUrl = window.location.href
let isChecking = false

async function loadAndRunScripts() {
  try {
    const listResp = await fetch(SERVER_CONFIG.url + '/file?path=oword/', {
      method: 'GET',
      headers: {
        Authorization: SERVER_CONFIG.authHeader,
        ...SERVER_CONFIG.commonHeaders,
      },
    })
    if (!listResp.ok) {
      chrome.runtime.sendMessage({ type: 'updateBadge', count: 0 })
      return
    }
    const files = await listResp.json()
    if (!files || files.length === 0) {
      chrome.runtime.sendMessage({ type: 'updateBadge', count: 0 })
      return
    }

    const jsFiles = files.filter(
      (f: any) => f.type === 'file' && f.name.endsWith('.user.js')
    )
    const currentUrl = window.location.href
    lastUrl = currentUrl

    cachedScripts = []
    let executedCount = 0

    for (const file of jsFiles) {
      try {
        const contentResp = await fetch(
          SERVER_CONFIG.url +
            '/file/content?path=' +
            encodeURIComponent(file.path),
          {
            method: 'GET',
            headers: {
              Authorization: SERVER_CONFIG.authHeader,
              ...SERVER_CONFIG.commonHeaders,
            },
          }
        )
        if (!contentResp.ok) continue
        let content = await contentResp.text()
        try {
          const parsed = JSON.parse(content)
          if (parsed.content) content = parsed.content
        } catch (_e) {
          // not JSON
        }

        const scriptEntry = { name: file.name, content: content }
        cachedScripts.push(scriptEntry)

        if (!shouldRunScript(content, currentUrl)) {
          console.log(
            '[Script Loader] 跳过脚本 ' +
              file.name +
              ' (@match 不匹配当前页面)'
          )
          continue
        }

        await runScriptContent(scriptEntry)
        executedUrls[file.name + '::' + currentUrl] = true
        executedCount++
        console.log('[Script Loader] 已执行脚本: ' + file.name)
      } catch (e) {
        console.error('[Script Loader] 执行脚本失败: ' + file.name, e)
      }
    }

    chrome.runtime.sendMessage({ type: 'updateBadge', count: executedCount })
  } catch (e) {
    console.error('[Script Loader] 加载脚本清单失败', e)
  }
}

async function waitForDomStable(timeout: number): Promise<void> {
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let settled = false
    const observer = new MutationObserver(() => {
      if (settled) return
      clearTimeout(timer!)
      timer = setTimeout(() => {
        settled = true
        observer.disconnect()
        resolve()
      }, 300)
    })
    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
    })
    timer = setTimeout(() => {
      if (!settled) {
        settled = true
        observer.disconnect()
        resolve()
      }
    }, timeout)
  })
}

async function onUrlChange(newUrl?: string) {
  if (isChecking) return
  isChecking = true
  try {
    const currentUrl = newUrl || window.location.href
    if (currentUrl === lastUrl) return
    const _oldUrl = lastUrl
    lastUrl = currentUrl
    console.log('[Script Loader] URL changed: ' + _oldUrl + ' -> ' + currentUrl)

    if (cachedScripts.length === 0) {
      console.log('[Script Loader] No cached scripts, skipping')
      return
    }

    await waitForDomStable(3000)

    let executedCount = 0
    for (const script of cachedScripts) {
      const key = script.name + '::' + currentUrl
      if (executedUrls[key]) continue

      const isMatch = shouldRunScript(script.content, currentUrl)
      if (isMatch) {
        try {
          await runScriptContent(script)
          executedUrls[key] = true
          executedCount++
          console.log(
            '[Script Loader] SPA导航后执行脚本: ' + script.name
          )
        } catch (e) {
          console.error(
            '[Script Loader] SPA导航后执行脚本失败: ' + script.name,
            e
          )
        }
      }
    }
    if (executedCount > 0) {
      chrome.runtime.sendMessage({ type: 'updateBadge', count: executedCount })
    }
  } finally {
    isChecking = false
  }
}

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'aiNetUrlChange') {
    onUrlChange(message.url)
  }
})

setInterval(() => {
  const href = window.location.href
  if (href !== lastUrl) {
    onUrlChange(href)
  }
}, 300)

loadAndRunScripts()
