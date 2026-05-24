/**
 * runAgentMode — convenience wrapper around runAgentLoop pre-configured for
 * Agent Mode (tools, terminal tools, compression, default maxSteps).
 *
 * Keeping this in `agent-mode/` ensures `agent/loop.ts` stays generic and
 * reusable by future callers (e.g. the migrated normal mode).
 */

import { runAgentLoop, type LoopOptions, type LoopEvent } from '@/agent/loop'
import type { AgentSession } from '@/agent/session'
import type { LLMProvider } from '@/agent/providers/types'
import type { ToolContext } from '@/agent/tools/types'

import {
  agentModeTools,
  AGENT_MODE_TERMINAL_TOOLS,
  AGENT_MODE_AUTO_APPROVED_TOOLS,
} from './tools'
import { AGENT_SYSTEM_PROMPT } from './system-prompt'

export { AGENT_SYSTEM_PROMPT, AGENT_MODE_AUTO_APPROVED_TOOLS }

export interface RunAgentModeOptions {
  session: AgentSession
  provider: LLMProvider
  ctx: ToolContext
  signal: AbortSignal
  /** Required: write tools and save_userscript pause for this callback. */
  approvalCallback: NonNullable<LoopOptions['approvalCallback']>
  /** Required: ask_user pauses for this callback. */
  askUserCallback: NonNullable<LoopOptions['askUserCallback']>
  /** Extra auto-approved tool names beyond the read-only defaults. */
  extraAutoApprove?: string[]
  /** Override the default 25 step ceiling. */
  maxSteps?: number
  /** Disable history compression (default: enabled). */
  disableCompression?: boolean
  onFinish?: LoopOptions['onFinish']
}

export function runAgentMode(opts: RunAgentModeOptions): AsyncIterable<LoopEvent> {
  const autoSet = new Set<string>(AGENT_MODE_AUTO_APPROVED_TOOLS)
  if (opts.extraAutoApprove) for (const n of opts.extraAutoApprove) autoSet.add(n)

  return runAgentLoop({
    session: opts.session,
    provider: opts.provider,
    ctx: opts.ctx,
    signal: opts.signal,
    tools: agentModeTools,
    maxSteps: opts.maxSteps ?? 25,
    autoApproveSet: autoSet,
    approvalCallback: opts.approvalCallback,
    askUserCallback: opts.askUserCallback,
    terminalTools: AGENT_MODE_TERMINAL_TOOLS,
    enableCompression: opts.disableCompression !== true,
    onFinish: opts.onFinish,
  })
}
