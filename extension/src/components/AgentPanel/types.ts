/**
 * UI-side view models. The AgentPanel converts the raw LoopEvent stream
 * into a list of these items for rendering.
 */

import type { ToolResult } from '@/agent/tools/types'

export type TranscriptItem =
  | UserItem
  | AssistantItem
  | ToolCallItem
  | AskUserItem
  | SavedItem
  | FinishItem

export interface UserItem {
  kind: 'user'
  id: string
  text: string
}

export interface AssistantItem {
  kind: 'assistant'
  id: string
  text: string
  /** Streaming flag — when true, content may still grow. */
  streaming: boolean
}

export interface ToolCallItem {
  kind: 'tool'
  id: string             // matches tool_call_id
  name: string
  argsBuf: string        // raw JSON string as the LLM emitted
  /** 'streaming' | 'await_approval' | 'running' | 'done' | 'rejected' */
  status: 'streaming' | 'await_approval' | 'running' | 'done' | 'rejected'
  result?: ToolResult
  expanded: boolean
}

export interface AskUserItem {
  kind: 'ask'
  id: string             // matches tool_call_id of ask_user
  question: string
  answer?: string        // set once user submits
  resolved: boolean
}

export interface SavedItem {
  kind: 'saved'
  id: string
  filename: string
}

export interface FinishItem {
  kind: 'finish'
  id: string
  reason: 'stop' | 'tool_terminal' | 'step_limit' | 'abort' | 'error'
}

export function newId(prefix: string): string {
  return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6)
}
