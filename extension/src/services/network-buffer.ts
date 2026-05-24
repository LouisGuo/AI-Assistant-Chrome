/**
 * Global, hook-independent network request buffer.
 *
 * The existing useNetworkMonitor (React hook) is tightly coupled to the
 * AssistantPanel component lifecycle. Agent tools need a buffer that survives
 * across many tool invocations within one task, so this module provides a
 * standalone singleton with the same wire-protocol contracts:
 *
 *   - Subscribes to `window.message` events with `__aiNet: 'req' | 'res' | 'perf'`
 *     (emitted by sandbox/network-monitor.js in the main world).
 *   - Receives `aiNetWebRequest` content-script messages forwarded from the
 *     background webRequest listener (for non-fetch/XHR resources).
 *
 * Lifecycle: start() injects the main-world monitor and begins buffering;
 * stop() removes the monitor and clears the buffer.
 *
 * IMPORTANT: this module lives in content-script context (it relies on
 * window.addEventListener('message', ...) and chrome.runtime.onMessage).
 * Do NOT import from background or options page.
 */

import type { NetworkRequest } from '@/types/network'
import type { AiNetWebRequestMessage } from '@/types/message'
import { sendInjectNetworkMonitor, sendRemoveNetworkMonitor } from './message'

interface PerfDatum {
  size: number
  duration: number
  resourceType: string
}

class NetworkBuffer {
  private requests: NetworkRequest[] = []
  private idMap = new Map<string, number>()
  private perfMap = new Map<string, PerfDatum>()
  private startTime = 0
  private listening = false
  private chromeMessageListener: ((msg: any) => void) | null = null

  /** True between start() and stop(). */
  get isActive(): boolean {
    return this.listening
  }

  /** Number of requests currently buffered. */
  get count(): number {
    return this.requests.length
  }

  /** Begin capturing. Idempotent — calling start() while active is a no-op. */
  async start(): Promise<void> {
    if (this.listening) return
    this.requests = []
    this.idMap.clear()
    this.perfMap.clear()
    this.startTime = Date.now()
    this.listening = true

    window.addEventListener('message', this.onWindowMessage)

    this.chromeMessageListener = (msg: any) => {
      if (!msg || typeof msg !== 'object') return
      if (msg.type !== 'aiNetWebRequest') return
      this.onWebRequestMsg(msg as AiNetWebRequestMessage)
    }
    try { chrome.runtime.onMessage.addListener(this.chromeMessageListener) } catch {}

    try { await sendInjectNetworkMonitor() } catch {}
  }

  /** Stop capturing and tear down listeners. Buffer contents are retained
   *  so a final read() right before stop() is still possible, but call
   *  clear() explicitly if you want the buffer empty. */
  async stop(): Promise<void> {
    if (!this.listening) return
    this.listening = false
    this.startTime = 0
    window.removeEventListener('message', this.onWindowMessage)
    if (this.chromeMessageListener) {
      try { chrome.runtime.onMessage.removeListener(this.chromeMessageListener) } catch {}
      this.chromeMessageListener = null
    }
    try { await sendRemoveNetworkMonitor() } catch {}
  }

  /** Discard all buffered requests without stopping the listener. */
  clear(): void {
    this.requests = []
    this.idMap.clear()
    this.perfMap.clear()
  }

  /** Snapshot the buffer. Returns a shallow copy so callers can mutate
   *  freely without affecting future captures. */
  read(): NetworkRequest[] {
    return this.requests.slice()
  }

  /** Return the most recent N entries, ordered oldest → newest. */
  recent(limit: number): NetworkRequest[] {
    if (limit <= 0) return []
    if (this.requests.length <= limit) return this.read()
    return this.requests.slice(this.requests.length - limit)
  }

  // ── internal handlers ──────────────────────────────────────────────

  private onWindowMessage = (e: MessageEvent) => {
    if (!this.listening) return
    if (!e.data || !e.data.__aiNet) return
    const type = e.data.__aiNet
    let detail: any = null
    try {
      detail = e.data.payload ? JSON.parse(e.data.payload) : null
    } catch {
      return
    }
    if (!detail) return

    if (type === 'req') {
      if (detail.timestamp && detail.timestamp < this.startTime) return
      this.idMap.set(detail.id, this.requests.length)
      const pendingPerf = this.perfMap.get(detail.url)
      if (pendingPerf) {
        if (pendingPerf.size > 0) detail.size = pendingPerf.size
        if (pendingPerf.duration > 0) detail.duration = pendingPerf.duration
        this.perfMap.delete(detail.url)
      }
      this.requests.push(detail)
    } else if (type === 'res') {
      const idx = this.idMap.get(detail.id)
      if (idx !== undefined && this.requests[idx]) {
        Object.assign(this.requests[idx], detail)
      }
    } else if (type === 'perf') {
      this.applyPerf(detail.url, detail.size, detail.duration, detail.resourceType)
    }
  }

  private onWebRequestMsg = (message: AiNetWebRequestMessage) => {
    if (!this.listening) return
    const data = message.data
    const phase = message.phase
    if (phase === 'req') {
      if (data.timestamp && data.timestamp < this.startTime) return
      const existingIdx = this.findIndexByUrl(data.url)
      if (existingIdx >= 0) {
        this.idMap.set(data.id, existingIdx)
        return
      }
      const pendingPerf = this.perfMap.get(data.url)
      if (pendingPerf) {
        if (pendingPerf.size > 0) data.size = pendingPerf.size
        if (pendingPerf.duration > 0) data.duration = pendingPerf.duration
        this.perfMap.delete(data.url)
      }
      this.idMap.set(data.id, this.requests.length)
      this.requests.push(data)
    } else if (phase === 'res') {
      const idx = this.idMap.get(data.id)
      if (idx !== undefined && this.requests[idx]) {
        const cur = this.requests[idx]
        if (data.size > 0 && (!cur.size || cur.size === 0)) cur.size = data.size
        if (data.duration > 0 && (!cur.duration || cur.duration === 0)) cur.duration = data.duration
        Object.assign(cur, data)
      }
    }
  }

  private findIndexByUrl(url: string): number {
    for (let i = this.requests.length - 1; i >= 0; i--) {
      if (this.requests[i].url === url) return i
    }
    return -1
  }

  private applyPerf(url: string, size: number, duration: number, resourceType: string): void {
    const idx = this.findIndexByUrl(url)
    if (idx >= 0) {
      const cur = this.requests[idx]
      if (size > 0 && (!cur.size || cur.size === 0)) cur.size = size
      if (duration > 0 && (!cur.duration || cur.duration === 0)) cur.duration = duration
    } else {
      const existing = this.perfMap.get(url)
      if (!existing || size > existing.size) {
        this.perfMap.set(url, { size, duration, resourceType: resourceType || 'Other' })
      }
    }
  }
}

export const networkBuffer = new NetworkBuffer()
