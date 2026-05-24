/**
 * Anthropic Messages API provider — stub.
 *
 * Reserved for a future iteration. The wire format differs significantly from
 * OpenAI (system as top-level field, tool_use / tool_result content blocks,
 * `anthropic-version` header), so a faithful implementation needs its own SSE
 * parser. Left as a placeholder so createProvider() can surface a clear error.
 */

import type {
  LLMProvider,
  ChatRequest,
  StreamChunk,
  PingResult,
  ProviderInit,
} from './types'

export class AnthropicProvider implements LLMProvider {
  readonly id = 'anthropic' as const

  constructor(_init: Omit<ProviderInit, 'id'>) {
    // Intentionally empty.
    void _init
  }

  async *chat(_req: ChatRequest): AsyncIterable<StreamChunk> {
    void _req
    yield {
      type: 'done',
      finishReason: 'error',
      error: 'Anthropic provider is not implemented yet. Please use the OpenAI-compatible provider.',
    }
  }

  async ping(): Promise<PingResult> {
    return { ok: false, message: 'Anthropic provider not implemented yet.' }
  }
}
