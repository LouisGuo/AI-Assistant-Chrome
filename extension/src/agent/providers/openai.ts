/**
 * OpenAI-compatible Chat Completions provider.
 *
 * Targets any endpoint exposing `POST {baseURL}/chat/completions` with the
 * OpenAI wire format — covers GPT, DeepSeek, Kimi, SiliconFlow, Zhipu's
 * OpenAI-compatible endpoint, self-hosted vLLM / OpenRouter / Together, etc.
 *
 * Streaming: parses SSE `data: {...}` lines and yields normalized StreamChunk
 * events. Handles tool_calls deltas (arguments arrive in fragments indexed by
 * `index`, accumulated server-side per call_id).
 */

import type {
  LLMProvider,
  ChatRequest,
  StreamChunk,
  PingResult,
  ProviderInit,
} from './types'
import { getTransport } from './transport'

interface OpenAIToolCallDelta {
  index: number
  id?: string
  type?: 'function'
  function?: { name?: string; arguments?: string }
}

interface OpenAIChoiceDelta {
  role?: string
  content?: string | null
  tool_calls?: OpenAIToolCallDelta[]
}

interface OpenAIStreamEvent {
  choices?: Array<{
    index: number
    delta?: OpenAIChoiceDelta
    finish_reason?: 'stop' | 'tool_calls' | 'length' | null
  }>
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    total_tokens?: number
  }
}

function joinUrl(base: string, path: string): string {
  if (!base) return path
  const b = base.replace(/\/+$/, '')
  const p = path.replace(/^\/+/, '')
  return `${b}/${p}`
}

/**
 * Parse incoming bytes as SSE events. Yields one decoded JSON event payload
 * per `data: ...\n` line; ignores comments and empty keep-alive lines.
 * Yields the literal string `[DONE]` for the terminal sentinel.
 */
async function* parseSse(chunks: AsyncIterable<Uint8Array>): AsyncIterable<string> {
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  for await (const bytes of chunks) {
    buffer += decoder.decode(bytes, { stream: true })
    // Process complete lines; SSE separates events by \n\n but we yield per
    // `data:` line — works for both granular streamers.
    let nlIdx: number
    while ((nlIdx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nlIdx).replace(/\r$/, '')
      buffer = buffer.slice(nlIdx + 1)
      if (!line) continue
      if (line.startsWith(':')) continue // SSE comment
      if (line.startsWith('data:')) {
        const payload = line.slice(5).trimStart()
        if (payload) yield payload
      }
    }
  }
  // Trailing buffer (in case stream ended without final newline)
  const trailing = buffer.trim()
  if (trailing && trailing.startsWith('data:')) {
    yield trailing.slice(5).trimStart()
  }
}

export class OpenAIProvider implements LLMProvider {
  readonly id = 'openai' as const
  private readonly baseURL: string
  private readonly apiKey: string
  private readonly model: string
  private readonly transportMode: ProviderInit['transport']
  private readonly extraHeaders: Record<string, string>

  constructor(init: Omit<ProviderInit, 'id'>) {
    this.baseURL = init.baseURL
    this.apiKey = init.apiKey
    this.model = init.model
    this.transportMode = init.transport
    this.extraHeaders = init.extraHeaders || {}
  }

  private buildHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.apiKey}`,
      ...this.extraHeaders,
    }
  }

  async *chat(req: ChatRequest): AsyncIterable<StreamChunk> {
    const url = joinUrl(this.baseURL || 'https://api.openai.com/v1', '/chat/completions')

    const body: Record<string, unknown> = {
      model: req.model || this.model,
      messages: req.messages,
      stream: true,
      stream_options: { include_usage: true },
    }
    if (typeof req.temperature === 'number') body.temperature = req.temperature
    if (req.tools && req.tools.length > 0) {
      body.tools = req.tools.map(t => ({
        type: 'function',
        function: { name: t.name, description: t.description, parameters: t.parameters },
      }))
      body.tool_choice = 'auto'
    }

    const transport = getTransport(this.transportMode)

    let response: Awaited<ReturnType<typeof transport.send>>
    try {
      response = await transport.send({
        url,
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify(body),
        signal: req.signal,
      })
    } catch (e: any) {
      const msg = e?.name === 'AbortError' ? 'aborted' : (e?.message || String(e))
      yield { type: 'done', finishReason: e?.name === 'AbortError' ? 'aborted' : 'error', error: msg }
      return
    }

    if (response.meta.status < 200 || response.meta.status >= 300) {
      // Drain body as text for diagnostics.
      let bodyText = ''
      try {
        const dec = new TextDecoder('utf-8')
        for await (const ch of response.chunks) bodyText += dec.decode(ch, { stream: true })
      } catch {}
      yield {
        type: 'done',
        finishReason: 'error',
        error: `HTTP ${response.meta.status} ${response.meta.statusText}${bodyText ? ' — ' + bodyText.slice(0, 500) : ''}`,
      }
      return
    }

    // Track tool_call id by index (deltas may omit id after the first chunk).
    const toolCallIndexToId = new Map<number, string>()
    const toolCallStarted = new Set<number>()
    let finishReason: 'stop' | 'tool_calls' | 'length' | 'error' | 'aborted' = 'stop'
    let sawAny = false

    try {
      for await (const evt of parseSse(response.chunks)) {
        if (req.signal.aborted) {
          finishReason = 'aborted'
          break
        }
        if (evt === '[DONE]') break

        let parsed: OpenAIStreamEvent
        try { parsed = JSON.parse(evt) } catch { continue }

        if (parsed.usage) {
          yield {
            type: 'usage',
            promptTokens: parsed.usage.prompt_tokens || 0,
            completionTokens: parsed.usage.completion_tokens || 0,
          }
        }

        const choice = parsed.choices?.[0]
        if (!choice) continue
        sawAny = true

        const delta = choice.delta
        if (delta?.content) {
          yield { type: 'text', delta: delta.content }
        }

        if (delta?.tool_calls?.length) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index
            let callId = toolCallIndexToId.get(idx)
            if (tc.id && !callId) {
              callId = tc.id
              toolCallIndexToId.set(idx, callId)
            }
            if (!callId) {
              // Defensive: synthesize id if provider never emits one.
              callId = `call_${idx}_${Date.now()}`
              toolCallIndexToId.set(idx, callId)
            }
            if (!toolCallStarted.has(idx)) {
              toolCallStarted.add(idx)
              yield {
                type: 'tool_call_start',
                id: callId,
                name: tc.function?.name || '',
                index: idx,
              }
            } else if (tc.function?.name) {
              // Some providers emit name only in subsequent chunks; surface it
              // as a new start so consumers can refresh display label.
              yield {
                type: 'tool_call_start',
                id: callId,
                name: tc.function.name,
                index: idx,
              }
            }
            if (tc.function?.arguments) {
              yield {
                type: 'tool_call_args',
                id: callId,
                index: idx,
                argsDelta: tc.function.arguments,
              }
            }
          }
        }

        if (choice.finish_reason) {
          finishReason = choice.finish_reason as typeof finishReason
        }
      }
    } catch (e: any) {
      const msg = e?.name === 'AbortError' ? 'aborted' : (e?.message || String(e))
      yield { type: 'done', finishReason: e?.name === 'AbortError' ? 'aborted' : 'error', error: msg }
      return
    }

    // Emit tool_call_end for every started tool call (helps consumers flush).
    for (const idx of toolCallStarted) {
      const id = toolCallIndexToId.get(idx)
      if (id) yield { type: 'tool_call_end', id, index: idx }
    }

    if (!sawAny && finishReason === 'stop') {
      yield {
        type: 'done',
        finishReason: 'error',
        error: 'Empty stream — endpoint may not support streaming or returned no choices.',
      }
      return
    }

    yield { type: 'done', finishReason }
  }

  async ping(): Promise<PingResult> {
    const start = performance.now()
    const controller = new AbortController()
    const timeoutHandle = setTimeout(() => controller.abort(), 15000)
    try {
      const iter = this.chat({
        messages: [{ role: 'user', content: 'Reply with the single word: pong' }],
        model: this.model,
        temperature: 0,
        stream: true,
        signal: controller.signal,
      })
      let text = ''
      let errMsg: string | undefined
      for await (const chunk of iter) {
        if (chunk.type === 'text') text += chunk.delta
        if (chunk.type === 'done') {
          if (chunk.finishReason === 'error') errMsg = chunk.error || 'error'
          if (chunk.finishReason === 'aborted') errMsg = 'timeout'
          break
        }
      }
      clearTimeout(timeoutHandle)
      if (errMsg) return { ok: false, message: errMsg }
      const latency = Math.round(performance.now() - start)
      return { ok: true, message: text.trim().slice(0, 80) || '(empty response)', latencyMs: latency }
    } catch (e: any) {
      clearTimeout(timeoutHandle)
      return { ok: false, message: e?.message || String(e) }
    }
  }
}
