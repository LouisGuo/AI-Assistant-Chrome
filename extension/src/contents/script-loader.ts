import type { PlasmoCSConfig } from "plasmo"

export const config: PlasmoCSConfig = {
  matches: ["<all_urls>"],
}

import { shouldRunScript } from '@/utils/match-pattern'
import { sendExecuteInMainWorld, sendUpdateBadge, onContentMessage } from '@/services/message'
import { loadScriptCache, setCachedScripts } from '@/utils/script-cache'
import type { AiNetUrlChangeMessage } from '@/types/message'

function stripUserScriptMetadata(content: string): string {
  if (content.includes('// ==UserScript==')) {
    const match = content.match(/\/\/\s*==\/UserScript==\s*\n([\s\S]*)/)
    if (match) return match[1]
  }
  return content
}

function isUserJs(filename: string): boolean {
  return filename.endsWith('.user.js')
}

function isUserCss(filename: string): boolean {
  return filename.endsWith('.user.css')
}

function runScriptContent(filename: string, content: string): Promise<{ success: boolean; error?: string }> {
  if (isUserCss(filename)) return Promise.resolve({ success: true })
  const codeToRun = stripUserScriptMetadata(content)
  return sendExecuteInMainWorld(codeToRun)
}

let cachedScripts: Array<{ name: string; content: string }> = []
let executedUrls: Record<string, boolean> = {}
let lastUrl = window.location.href
let running = false

const EXECUTED_URLS_MAX = 200

function pruneExecutedUrls(): void {
  const entries = Object.keys(executedUrls)
  if (entries.length <= EXECUTED_URLS_MAX) return
  const keep = entries.slice(-EXECUTED_URLS_MAX / 2)
  const next: Record<string, boolean> = {}
  for (const k of keep) next[k] = true
  executedUrls = next
}

async function waitForDomStable(timeout: number): Promise<void> {
  const doc = document.body || document.documentElement
  if (!doc) return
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
    observer.observe(doc, {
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

async function executeMatchingScripts(
  scripts: Array<{ name: string; content: string }>,
  currentUrl: string
): Promise<number> {
  let executedCount = 0
  for (const script of scripts) {
    if (isUserCss(script.name)) continue

    const key = script.name + '::' + currentUrl
    if (executedUrls[key]) continue

    if (!shouldRunScript(script.content, currentUrl)) continue
    if (/\/\/\s*@disabled\s+true/i.test(script.content)) continue

    try {
      await sendExecuteInMainWorld(stripUserScriptMetadata(script.content))
      executedUrls[key] = true
      executedCount++
      console.log('[Script Loader] 已执行脚本: ' + script.name)
    } catch (e) {
      console.error('[Script Loader] 执行脚本失败: ' + script.name, e)
    }
  }
  return executedCount
}

async function loadAndRunScripts(isInitial = true) {
  if (running) return
  running = true
  try {
    const scripts = await loadScriptCache()
    if (scripts.length === 0) {
      sendUpdateBadge(0)
      return
    }

    const currentUrl = window.location.href
    lastUrl = currentUrl

    cachedScripts = scripts
      .filter(s => isUserJs(s.name))
    setCachedScripts(scripts)

    if (isInitial) {
      await waitForDomStable(3000)
    }

    const executedCount = await executeMatchingScripts(cachedScripts, currentUrl)
    if (executedCount > 0) {
      pruneExecutedUrls()
    }
    sendUpdateBadge(executedCount)
  } catch (e) {
    console.error('[Script Loader] 加载本地脚本失败', e)
  } finally {
    running = false
  }
}

async function onUrlChange(newUrl?: string) {
  if (running) return
  const currentUrl = newUrl || window.location.href
  if (currentUrl === lastUrl) return
  lastUrl = currentUrl

  if (cachedScripts.length === 0) return

  running = true
  try {
    await waitForDomStable(3000)

    const executedCount = await executeMatchingScripts(cachedScripts, currentUrl)
    if (executedCount > 0) {
      pruneExecutedUrls()
      sendUpdateBadge(executedCount)
    }
  } finally {
    running = false
  }
}

// ── Listen for SPA navigation events from background ──────────────
onContentMessage<AiNetUrlChangeMessage>('aiNetUrlChange', (message) => {
  onUrlChange(message.url)
})

// ── Initial load ──────────────────────────────────────────────────
loadAndRunScripts(true)
