/**
 * LLM Provider abstraction shared by normal mode and Agent Mode.
 *
 * All providers expose:
 *   - chat()       — async-iterable stream of normalized StreamChunk events
 *   - ping()       — used by Settings "Test connectivity" button
 *   - listModels() — optional model discovery for compatible endpoints
 */

/** OpenAI-style JSON Schema for tool parameters. Kept loose intentionally. */
export type JSONSchema = Record<string, unknown>

/** A single function-style tool call emitted by the assistant. */
export interface ToolCallSpec {
  id: string
  type: 'function'
  function: {
    name: string
    /** Arguments as a JSON string (matches OpenAI wire format). */
    arguments: string
  }
}

export type ChatRole = 'system' | 'user' | 'assistant' | 'tool'

export interface ChatMessage {
  role: ChatRole
  /** May be null for assistant messages that only emit tool_calls. */
  content: string | null
  /** Present on assistant messages that invoked tools. */
  tool_calls?: ToolCallSpec[]
  /** Present on tool messages — links back to the assistant's tool_call.id. */
  tool_call_id?: string
  /** Tool name (only on tool messages). */
  name?: string
}

export interface ToolSchema {
  name: string
  description: string
  parameters: JSONSchema
}

/** Streaming events emitted by Provider.chat(). */
export type StreamChunk =
  | { type: 'text'; delta: string }
  | { type: 'tool_call_start'; id: string; name: string; index: number }
  | { type: 'tool_call_args'; id: string; index: number; argsDelta: string }
  | { type: 'tool_call_end'; id: string; index: number }
  | { type: 'usage'; promptTokens: number; completionTokens: number }
  | {
      type: 'done'
      finishReason: 'stop' | 'tool_calls' | 'length' | 'error' | 'aborted'
      error?: string
    }

export interface ChatRequest {
  messages: ChatMessage[]
  /** Optional — empty/undefined means "plain chat with no tools". */
  tools?: ToolSchema[]
  model: string
  temperature?: number
  /** Stable conversation identifier used by providers such as OpenCode Go. */
  sessionId?: string
  /** Always true for now; reserved for future non-streaming requests. */
  stream: true
  signal: AbortSignal
}

export type ProviderId = 'openai' | 'opencode-go' | 'anthropic' | 'gemini' | 'custom'
export type TransportMode = 'direct' | 'background'

export interface PingResult {
  ok: boolean
  /** Human-readable detail (model echo, latency, or error message). */
  message?: string
  /** Round-trip in ms when ok. */
  latencyMs?: number
}

export interface ProviderModel {
  id: string
  name: string
  contextWindow?: number
}

export interface LLMProvider {
  id: ProviderId
  /** Streaming chat completion. The caller drives consumption via for-await. */
  chat(req: ChatRequest): AsyncIterable<StreamChunk>
  /** Discover chat models exposed by an OpenAI-compatible endpoint. */
  listModels?(signal: AbortSignal): Promise<ProviderModel[]>
  /** Lightweight call used to verify credentials & connectivity. */
  ping(): Promise<PingResult>
}

export interface ProviderInit {
  id: ProviderId
  baseURL: string
  apiKey: string
  model: string
  transport: TransportMode
  /** Extra headers (rare; e.g. anthropic-version). Optional. */
  extraHeaders?: Record<string, string>
}
