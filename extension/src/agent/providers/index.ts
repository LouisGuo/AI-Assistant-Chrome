/**
 * Provider factory — central entry point for creating an LLMProvider from
 * user-facing Settings. Keeps the rest of the codebase (Agent loop, normal
 * mode, and Settings UI) decoupled from the concrete provider classes.
 */

import type { LLMProvider, ProviderId, ProviderInit, TransportMode } from './types'
import { OpenAIProvider } from './openai'
import { AnthropicProvider } from './anthropic'
import { GeminiProvider } from './gemini'

export interface CreateProviderArgs {
  id: ProviderId
  baseURL: string
  apiKey: string
  model: string
  transport: TransportMode
  extraHeaders?: Record<string, string>
}

export function createProvider(args: CreateProviderArgs): LLMProvider {
  const init: ProviderInit = {
    id: args.id,
    baseURL: args.baseURL,
    apiKey: args.apiKey,
    model: args.model,
    transport: args.transport,
    extraHeaders: args.extraHeaders,
  }
  switch (args.id) {
    case 'openai':
    case 'opencode-go':
    case 'custom':
      // OpenCode Go and custom endpoints use the OpenAI-compatible protocol.
      return new OpenAIProvider(init)
    case 'anthropic':
      return new AnthropicProvider(init)
    case 'gemini':
      return new GeminiProvider(init)
  }
}

export type { LLMProvider, ProviderId, TransportMode } from './types'
