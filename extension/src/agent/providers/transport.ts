/**
 * Unified streaming HTTP transport for LLM providers.
 *
 * - `direct`     — fetch() from the current context (content script /
 *                  options page). Origin = host page / extension page.
 *                  Cross-origin allowed because host_permissions covers
 *                  all hosts in this project. NOT subject to MV3 worker
 *                  recycling.
 * - `background` — pipe through a Port to background/llm-fetch-bridge.
 *                  Origin = chrome-extension://. Use as a fallback when
 *                  a provider rejects browser-origin requests outright.
 *
 * Both modes return an async iterable of Uint8Array body chunks so the
 * provider implementation can run a single SSE parser regardless of the
 * transport.
 */

import type { TransportMode } from './types'

export interface RawResponseMeta {
  status: number
  statusText: string
  headers: Record<string, string>
}

export interface StreamingResponse {
  meta: RawResponseMeta
  /** Body chunks. Caller MUST iterate to completion or break to abort. */
  chunks: AsyncIterable<Uint8Array>
}

export interface TransportRequest {
  url: string
  method?: string
  headers?: Record<string, string>
  body?: string
  signal: AbortSignal
}

export interface Transport {
  send(req: TransportRequest): Promise<StreamingResponse>
}

// ── direct transport ────────────────────────────────────────────────

class DirectTransport implements Transport {
  async send(req: TransportRequest): Promise<StreamingResponse> {
    const res = await fetch(req.url, {
      method: req.method || 'POST',
      headers: req.headers || {},
      body: req.body,
      signal: req.signal,
    })

    const headers: Record<string, string> = {}
    res.headers.forEach((v, k) => { headers[k] = v })
    const meta: RawResponseMeta = {
      status: res.status,
      statusText: res.statusText,
      headers,
    }

    async function* iterChunks(): AsyncIterable<Uint8Array> {
      if (!res.body) {
        const text = await res.text()
        if (text) yield new TextEncoder().encode(text)
        return
      }
      const reader = res.body.getReader()
      try {
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          if (value && value.byteLength > 0) yield value
        }
      } finally {
        try { reader.releaseLock() } catch {}
      }
    }

    return { meta, chunks: iterChunks() }
  }
}

// ── background transport (port bridge) ──────────────────────────────

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

class BackgroundTransport implements Transport {
  async send(req: TransportRequest): Promise<StreamingResponse> {
    const port = chrome.runtime.connect({ name: 'llm-fetch' })

    let metaResolve!: (m: RawResponseMeta) => void
    let metaReject!: (e: Error) => void
    const metaPromise = new Promise<RawResponseMeta>((res, rej) => {
      metaResolve = res
      metaReject = rej
    })

    // Buffered queue + waiter pattern for streaming chunks.
    const chunkQueue: Uint8Array[] = []
    let chunkResolve: ((v: IteratorResult<Uint8Array>) => void) | null = null
    let finished = false
    let errored: string | null = null

    const tryPushNext = () => {
      if (!chunkResolve) return
      if (chunkQueue.length > 0) {
        const value = chunkQueue.shift()!
        const cb = chunkResolve
        chunkResolve = null
        cb({ value, done: false })
        return
      }
      if (errored) {
        const cb = chunkResolve
        chunkResolve = null
        cb({ value: undefined as any, done: true })
        return
      }
      if (finished) {
        const cb = chunkResolve
        chunkResolve = null
        cb({ value: undefined as any, done: true })
      }
    }

    port.onMessage.addListener((msg: any) => {
      if (!msg || typeof msg !== 'object') return
      if (msg.type === 'meta') {
        metaResolve({
          status: msg.status,
          statusText: msg.statusText,
          headers: msg.headers || {},
        })
        return
      }
      if (msg.type === 'chunk' && typeof msg.chunkBase64 === 'string') {
        chunkQueue.push(base64ToBytes(msg.chunkBase64))
        tryPushNext()
        return
      }
      if (msg.type === 'done') {
        finished = true
        tryPushNext()
        try { port.disconnect() } catch {}
        return
      }
      if (msg.type === 'error') {
        errored = msg.error || 'unknown'
        // If meta never resolved, fail it; otherwise terminate the chunk stream.
        try { metaReject(new Error(errored!)) } catch {}
        finished = true
        tryPushNext()
        try { port.disconnect() } catch {}
        return
      }
    })

    port.onDisconnect.addListener(() => {
      if (!finished) {
        errored = errored || 'port disconnected'
        try { metaReject(new Error(errored)) } catch {}
        finished = true
        tryPushNext()
      }
    })

    const onAbort = () => {
      try { port.postMessage({ type: 'abort' }) } catch {}
      try { port.disconnect() } catch {}
    }
    if (req.signal.aborted) onAbort()
    else req.signal.addEventListener('abort', onAbort, { once: true })

    port.postMessage({
      type: 'start',
      url: req.url,
      init: {
        method: req.method || 'POST',
        headers: req.headers || {},
        body: req.body,
      },
    })

    const meta = await metaPromise

    const chunks: AsyncIterable<Uint8Array> = {
      [Symbol.asyncIterator](): AsyncIterator<Uint8Array> {
        return {
          next(): Promise<IteratorResult<Uint8Array>> {
            return new Promise(resolve => {
              chunkResolve = resolve
              tryPushNext()
            })
          },
          return(): Promise<IteratorResult<Uint8Array>> {
            onAbort()
            return Promise.resolve({ value: undefined as any, done: true })
          },
        }
      },
    }

    return { meta, chunks }
  }
}

const directTransport = new DirectTransport()
const backgroundTransport = new BackgroundTransport()

export function getTransport(mode: TransportMode): Transport {
  return mode === 'background' ? backgroundTransport : directTransport
}
