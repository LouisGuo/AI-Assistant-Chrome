/**
 * Background-side LLM fetch bridge.
 *
 * Content scripts can pipe LLM API calls through this bridge when they hit
 * exotic CORS configurations that won't let them call the upstream directly.
 *
 * Wire protocol (port name: 'llm-fetch'):
 *   client → bg: { type: 'start', url, init }          // init.body is string
 *   bg → client: { type: 'meta', status, statusText, headers }
 *   bg → client: { type: 'chunk', chunkBase64 }        // streaming body chunks
 *   bg → client: { type: 'done' }
 *   bg → client: { type: 'error', error }
 *   client → bg: { type: 'abort' }                     // optional, cancels fetch
 *
 * Body chunks are base64-encoded to avoid string/binary ambiguity over the
 * message channel; the client decodes back to Uint8Array and feeds a parser.
 *
 * NOTE: this bridge has NO keep-alive. The MV3 service worker may be recycled
 * during very long streams. That is an accepted trade-off; the default
 * transport for Agent Mode is 'direct' (content-script fetch).
 */

interface StartMsg {
  type: 'start'
  url: string
  init: {
    method?: string
    headers?: Record<string, string>
    body?: string // already serialized JSON for chat completions
  }
}

interface AbortMsg {
  type: 'abort'
}

type ClientMsg = StartMsg | AbortMsg

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  // Process in chunks to avoid call-stack issues for large buffers.
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, i + CHUNK)
    binary += String.fromCharCode.apply(null, slice as unknown as number[])
  }
  return btoa(binary)
}

export function initLlmFetchBridge(): void {
  try {
    chrome.runtime.onConnect.addListener((port) => {
      if (port.name !== 'llm-fetch') return

      const controller = new AbortController()
      let started = false
      let reader: ReadableStreamDefaultReader<Uint8Array> | null = null

      const safePost = (msg: unknown) => {
        try { port.postMessage(msg) } catch {}
      }

      const cleanup = () => {
        try { reader?.cancel().catch(() => {}) } catch {}
        try { controller.abort() } catch {}
      }

      port.onDisconnect.addListener(() => {
        cleanup()
      })

      port.onMessage.addListener(async (msg: ClientMsg) => {
        if (!msg || typeof msg !== 'object') return

        if (msg.type === 'abort') {
          cleanup()
          return
        }

        if (msg.type !== 'start' || started) return
        started = true

        try {
          const res = await fetch(msg.url, {
            method: msg.init.method || 'POST',
            headers: msg.init.headers || {},
            body: msg.init.body,
            signal: controller.signal,
          })

          const headers: Record<string, string> = {}
          res.headers.forEach((v, k) => { headers[k] = v })
          safePost({
            type: 'meta',
            status: res.status,
            statusText: res.statusText,
            headers,
          })

          if (!res.body) {
            // Some implementations may not expose body for streaming; fall back
            // to reading the full text response so the client still gets data.
            const text = await res.text()
            if (text) {
              const buf = new TextEncoder().encode(text)
              safePost({ type: 'chunk', chunkBase64: bytesToBase64(buf) })
            }
            safePost({ type: 'done' })
            return
          }

          reader = res.body.getReader()
          while (true) {
            const { value, done } = await reader.read()
            if (done) break
            if (value && value.byteLength > 0) {
              safePost({ type: 'chunk', chunkBase64: bytesToBase64(value) })
            }
          }
          safePost({ type: 'done' })
        } catch (e: any) {
          const error = e?.name === 'AbortError' ? 'aborted' : (e?.message || String(e))
          safePost({ type: 'error', error })
        } finally {
          cleanup()
        }
      })
    })
    console.log('[Prompt Monkey] LLM fetch bridge initialized')
  } catch (e) {
    console.warn('[Prompt Monkey] Failed to initialize LLM fetch bridge', e)
  }
}
