/**
 * AgentSession — pure data structure that carries conversation state across
 * loop iterations.
 *
 * Intentionally free of UI concerns (no approval state, no React refs, no
 * Promises waiting on user input). The loop pushes/reads from here; UI
 * concerns live in callbacks passed to the loop.
 *
 * Reusable beyond Agent Mode: any future caller (e.g. the migrated normal
 * mode) can construct an AgentSession with whatever system prompt and model
 * it needs.
 */

import type { ChatMessage, ToolCallSpec } from '@/agent/providers/types'
import type { ToolResult } from '@/agent/tools/types'

export interface SessionUsage {
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

export interface SessionSnapshot {
  id: string
  createdAt: number
  updatedAt: number
  model: string
  temperature: number
  tokenBudget: number
  messages: ChatMessage[]
  usage: SessionUsage
  step: number
  finished: boolean
  title?: string
}

export interface SessionInit {
  systemPrompt: string
  model: string
  temperature: number
  tokenBudget: number
  /** Optional id (otherwise generated). Use when restoring from persisted snapshot. */
  id?: string
  /** Optional pre-existing messages. Mainly used by restore(). */
  messages?: ChatMessage[]
}

function uniqueId(): string {
  return 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8)
}

export class AgentSession {
  readonly id: string
  readonly createdAt: number
  updatedAt: number
  model: string
  temperature: number
  tokenBudget: number
  messages: ChatMessage[]
  usage: SessionUsage
  step: number
  finished: boolean
  title?: string

  constructor(init: SessionInit) {
    this.id = init.id || uniqueId()
    this.createdAt = Date.now()
    this.updatedAt = this.createdAt
    this.model = init.model
    this.temperature = init.temperature
    this.tokenBudget = init.tokenBudget
    this.usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 }
    this.step = 0
    this.finished = false

    if (init.messages && init.messages.length > 0) {
      this.messages = [...init.messages]
    } else {
      this.messages = [{ role: 'system', content: init.systemPrompt }]
    }
  }

  /** Append a user turn. Updates updatedAt. Auto-derives title from the
   *  first user message if one is not set yet. */
  pushUserMessage(text: string): void {
    this.messages.push({ role: 'user', content: text })
    this.updatedAt = Date.now()
    if (!this.title) {
      const t = text.trim().replace(/\s+/g, ' ').slice(0, 40)
      if (t) this.title = t
    }
  }

  /** Append an assistant turn. Either content or tool_calls (or both) may
   *  be present. */
  pushAssistantMessage(args: { content: string | null; toolCalls?: ToolCallSpec[] }): void {
    const msg: ChatMessage = {
      role: 'assistant',
      content: args.content,
    }
    if (args.toolCalls && args.toolCalls.length > 0) {
      msg.tool_calls = args.toolCalls
    }
    this.messages.push(msg)
    this.updatedAt = Date.now()
  }

  /** Append a tool result. The content is JSON.stringify-ed so the model
   *  always sees a string, regardless of `result.data` shape. */
  pushToolMessage(toolCallId: string, name: string, result: ToolResult): void {
    const payload = {
      ok: result.ok,
      ...(result.data !== undefined ? { data: result.data } : {}),
      ...(result.error ? { error: result.error } : {}),
    }
    let body: string
    try {
      body = JSON.stringify(payload)
    } catch {
      body = JSON.stringify({ ok: false, error: 'Tool result is not JSON-serializable' })
    }
    this.messages.push({
      role: 'tool',
      tool_call_id: toolCallId,
      name,
      content: body,
    })
    this.updatedAt = Date.now()
  }

  /** Merge usage stats from a provider stream. */
  addUsage(promptTokens: number, completionTokens: number): void {
    this.usage.promptTokens += promptTokens || 0
    this.usage.completionTokens += completionTokens || 0
    this.usage.totalTokens = this.usage.promptTokens + this.usage.completionTokens
  }

  /** Very rough token estimate: 1 token ≈ 4 chars (English) / 1.5 chars (CJK).
   *  Used by token-budget for compression decisions; NOT for billing. */
  get estimatedTokens(): number {
    let total = 0
    for (const m of this.messages) {
      const content = typeof m.content === 'string' ? m.content : ''
      total += Math.ceil(content.length / 3)
      if (m.tool_calls) {
        for (const tc of m.tool_calls) {
          total += Math.ceil((tc.function.name.length + tc.function.arguments.length) / 3)
        }
      }
    }
    return total
  }

  /** Full serializable snapshot for chrome.storage.local persistence. */
  snapshot(): SessionSnapshot {
    return {
      id: this.id,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      model: this.model,
      temperature: this.temperature,
      tokenBudget: this.tokenBudget,
      messages: this.messages.map(m => ({ ...m })),
      usage: { ...this.usage },
      step: this.step,
      finished: this.finished,
      title: this.title,
    }
  }

  static restore(snap: SessionSnapshot): AgentSession {
    const s = new AgentSession({
      id: snap.id,
      systemPrompt: '', // overridden by messages below
      model: snap.model,
      temperature: snap.temperature,
      tokenBudget: snap.tokenBudget,
      messages: snap.messages,
    })
    s.updatedAt = snap.updatedAt
    s.usage = { ...snap.usage }
    s.step = snap.step
    s.finished = snap.finished
    s.title = snap.title
    return s
  }
}
