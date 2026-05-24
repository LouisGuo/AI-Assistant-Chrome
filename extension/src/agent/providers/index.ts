/**
 * Provider factory — central entry point for creating an LLMProvider from
 * user-facing Settings. Keeps the rest of the codebase (Agent loop, Settings
 * UI "test connectivity", future normal-mode migration) decoupled from the
 * concrete provider classes.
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
  const init: Omit<ProviderInit, 'id'> = {
    baseURL: args.baseURL,
    apiKey: args.apiKey,
    model: args.model,
    transport: args.transport,
    extraHeaders: args.extraHeaders,
  }
  switch (args.id) {
    case 'openai':
    case 'custom':
      // 'custom' uses the OpenAI-compatible wire protocol with whatever
      // baseURL / model / headers the user provides.
      return new OpenAIProvider(init)
    case 'anthropic':
      return new AnthropicProvider(init)
    case 'gemini':
      return new GeminiProvider(init)
  }
}

export type { LLMProvider, ProviderId, TransportMode } from './types'
