/**
 * Google Gemini provider — stub.
 *
 * Reserved for a future iteration. Gemini uses a different request shape
 * (`generateContent` / `streamGenerateContent`, contents[].parts[]) and tool
 * calling format. Left as a placeholder so createProvider() can surface a
 * clear error.
 */

import type {
  LLMProvider,
  ChatRequest,
  StreamChunk,
  PingResult,
  ProviderInit,
} from './types'

export class GeminiProvider implements LLMProvider {
  readonly id = 'gemini' as const

  constructor(_init: Omit<ProviderInit, 'id'>) {
    void _init
  }

  async *chat(_req: ChatRequest): AsyncIterable<StreamChunk> {
    void _req
    yield {
      type: 'done',
      finishReason: 'error',
      error: 'Gemini provider is not implemented yet. Please use the OpenAI-compatible provider.',
    }
  }

  async ping(): Promise<PingResult> {
    return { ok: false, message: 'Gemini provider not implemented yet.' }
  }
}
