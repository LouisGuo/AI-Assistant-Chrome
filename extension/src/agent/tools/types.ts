/**
 * Generic Tool infrastructure.
 *
 * Intentionally agent-mode-agnostic: any caller of agent/loop.ts can plug in
 * its own tools. The "terminate the loop" semantic is NOT carried by the tool
 * itself — it is decided by the loop via the `terminalTools` option. This
 * keeps tools pure and reusable.
 */

import type { JSONSchema, ToolSchema } from '@/agent/providers/types'

export interface ToolContext {
  /** Active tab id (for chrome.scripting.executeScript). May be 0 in test
   *  environments where the caller has no concrete tab. */
  tabId: number
  /** Current page URL at task start (workflow context, not authoritative for
   *  multi-step navigation). */
  pageUrl: string
  /** Current page title at task start. */
  pageTitle: string
  /** Propagates user abort all the way down. */
  abortSignal: AbortSignal
}

export interface ToolResult {
  ok: boolean
  /** Structured payload returned to the LLM. Will be JSON.stringify-ed and
   *  embedded into the assistant's tool message content. Keep it compact and
   *  machine-readable. */
  data?: unknown
  /** Short human-readable summary shown in the UI tool card after the call
   *  completes (e.g. "Read 45 elements", "Saved as foo.user.js"). */
  preview?: string
  /** Error detail when ok=false. */
  error?: string
}

export interface Tool<Args = any> {
  /** Stable identifier — must match the function name advertised to the LLM. */
  name: string
  /** Short description; surfaced both to the LLM and to the UI tool card. */
  description: string
  /** JSON Schema for the args object. Loose typing intentionally. */
  parameters: JSONSchema
  /** Whether the loop should require user approval before invoking. Loops MAY
   *  override per call via their `autoApproveSet` option. */
  defaultRequireApproval: boolean
  /** Optional one-line label shown alongside the call args in the UI tool
   *  card. Defaults to the tool name. */
  shortLabel?: string
  execute(args: Args, ctx: ToolContext): Promise<ToolResult>
}

/** Convert a Tool into the wire-format ToolSchema sent to the provider. */
export function toToolSchema(tool: Tool): ToolSchema {
  return {
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  }
}
