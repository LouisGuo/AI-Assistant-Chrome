import { sendToTab } from '@/services/message'
import type { TogglePanelMessage } from '@/types/message'
import { isFsConfigured } from './badge-manager'

export function initScriptExecutor() {
  chrome.action.onClicked.addListener((tab) => {
    if (!isFsConfigured()) {
      chrome.runtime.openOptionsPage()
      return
    }
    if (tab.id) {
      sendToTab<TogglePanelMessage>(tab.id, { type: 'togglePanel' })
    }
  })
}

export function executeInMainWorld(tabId: number, code: string): Promise<{ success: boolean; error?: string }> {
  return new Promise((resolve) => {
    chrome.scripting.executeScript({
      target: { tabId: tabId },
      world: 'MAIN',
      func: (code: string) => {
        try {
          var fn = new Function(code)
          fn()
          return { success: true }
        } catch (e: any) {
          return { success: false, error: '页面 CSP 禁止动态脚本执行: ' + e.message }
        }
      },
      args: [code],
    }).then((results) => {
      try {
        if (results && results[0] && results[0].result) {
          resolve(results[0].result as { success: boolean; error?: string })
        } else {
          resolve({ success: false, error: '执行失败' })
        }
      } catch (_) {
        resolve({ success: false, error: '执行失败' })
      }
    }).catch((e: Error) => {
      resolve({ success: false, error: e.message })
    })
  })
}

/**
 * Execute arbitrary JS in the page's MAIN world and return whatever the
 * snippet evaluates to (must be JSON-serializable). The snippet is wrapped
 * in an async IIFE so the caller can use `await` and a final expression.
 *
 * Returns an object distinguishing success/failure rather than throwing so
 * callers (Agent tools) can surface diagnostics uniformly.
 */
export function evaluateInMainWorld(
  tabId: number,
  code: string,
  timeoutMs: number = 10000,
): Promise<{ success: boolean; result?: unknown; error?: string }> {
  return new Promise((resolve) => {
    chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: async (src: string, timeout: number) => {
        try {
          // Wrap so the model can write either `return <expr>` style code or
          // a final expression. Using AsyncFunction enables `await`.
          // eslint-disable-next-line no-new-func
          const AsyncFunction = Object.getPrototypeOf(async function () { /* */ }).constructor as any
          const fn = new AsyncFunction(src)
          const timer = new Promise((_r, rej) => setTimeout(() => rej(new Error('Script timeout after ' + timeout + 'ms')), timeout))
          const value = await Promise.race([fn(), timer])
          let serialized: unknown
          try {
            // Round-trip through JSON to guarantee structuredClone-safe data.
            serialized = JSON.parse(JSON.stringify(value === undefined ? null : value))
          } catch {
            serialized = '[unserializable result of type ' + typeof value + ']'
          }
          return { success: true, result: serialized }
        } catch (e: any) {
          return { success: false, error: (e && e.message) ? e.message : String(e) }
        }
      },
      args: [code, timeoutMs],
    }).then((results) => {
      if (results && results[0] && results[0].result) {
        resolve(results[0].result as { success: boolean; result?: unknown; error?: string })
      } else {
        resolve({ success: false, error: 'No result from injected script' })
      }
    }).catch((e: Error) => {
      resolve({ success: false, error: e.message })
    })
  })
}

export function injectNetworkMonitorScript(tabId: number): Promise<{ success: boolean; error?: string }> {
  return new Promise((resolve) => {
    chrome.scripting.executeScript({
      target: { tabId: tabId },
      world: 'MAIN',
      files: ['sandbox/network-monitor.js'],
    }).then((_results) => {
      resolve({ success: true })
    }).catch((e: Error) => {
      resolve({ success: false, error: e.message })
    })
  })
}

export function cleanupNetworkMonitorScript(tabId: number): Promise<{ success: boolean; error?: string }> {
  return new Promise((resolve) => {
    chrome.scripting.executeScript({
      target: { tabId: tabId },
      world: 'MAIN',
      func: () => {
        if (typeof (window as any).__aiNetMonitorCleanup === 'function') {
          (window as any).__aiNetMonitorCleanup()
        }
      },
    }).then((_results) => {
      resolve({ success: true })
    }).catch((e: Error) => {
      resolve({ success: false, error: e.message })
    })
  })
}

export function executeScriptInMainWorldForStorage(
  tabId: number,
  storageType: 'local' | 'session'
): Promise<Record<string, string> | { __error: string }> {
  return new Promise((resolve) => {
    chrome.scripting.executeScript({
      target: { tabId: tabId },
      world: 'MAIN',
      func: (st: string) => {
        try {
          var store = st === 'session' ? sessionStorage : localStorage
          var result: Record<string, string> = {}
          for (var i = 0; i < store.length; i++) {
            var key = store.key(i)
            if (key) result[key] = store.getItem(key) || ''
          }
          return result
        } catch (e: any) {
          return { __error: e.message }
        }
      },
      args: [storageType],
    }).then((results) => {
      if (results && results[0] && results[0].result) {
        resolve(results[0].result as Record<string, string>)
      } else {
        resolve({ __error: 'No result' })
      }
    }).catch((e: Error) => {
      resolve({ __error: e.message })
    })
  })
}
