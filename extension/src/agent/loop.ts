/**
 * runAgentLoop — generic ReAct-style multi-turn loop.
 *
 * Intentionally neutralized: with all defaults, calling
 *   runAgentLoop({ session, provider, ctx, signal })
 * degrades to a single-turn plain chat (no tools, no approvals, no
 * compression, no ask_user). Agent Mode overrides via presets.ts.
 *
 * Yields a stream of LoopEvent for the UI to consume. The loop itself never
 * touches the DOM or React; UI rendering is purely the consumer's concern.
 */

import type {
  LLMProvider,
  StreamChunk,
  ToolCallSpec,
} from '@/agent/providers/types'
import type { Tool, ToolContext, ToolResult } from '@/agent/tools/types'
import { toToolSchema } from '@/agent/tools/types'
import type { AgentSession } from './session'
import { compressHistoryIfNeeded } from './token-budget'

export type ApprovalDecision = 'approve' | 'reject'

export interface LoopOptions {
  session: AgentSession
  provider: LLMProvider
  ctx: ToolContext
  signal: AbortSignal
  /** Tools available this run. Empty → plain chat. */
  tools?: Tool[]
  /** Maximum number of LLM round-trips. Default 1 (single turn). */
  maxSteps?: number
  /** Tool names that bypass the per-tool defaultRequireApproval. */
  autoApproveSet?: Set<string>
  /** Invoked before executing a write tool that requires approval. If
   *  omitted, write tools are auto-approved (default-allow). */
  approvalCallback?: (call: ToolCallSpec) => Promise<ApprovalDecision>
  /** Invoked when the model calls the `ask_user` tool. The Promise resolves
   *  with the user's answer, which is fed back as the tool result. If
   *  omitted, ask_user returns an error to the model. */
  askUserCallback?: (question: string) => Promise<string>
  /** Tool names that terminate the loop immediately after a successful call. */
  terminalTools?: string[]
  /** Run compressHistoryIfNeeded between steps. Default false. */
  enableCompression?: boolean
  /** Final notification hook. Always called exactly once. */
  onFinish?: (reason: FinishReason) => void
}

export type FinishReason =
  | 'stop'           // assistant stopped without further tool calls
  | 'tool_terminal'  // a terminalTool fired successfully
  | 'step_limit'     // reached maxSteps
  | 'abort'          // signal.aborted
  | 'error'          // provider returned a done:error

export type LoopEvent =
  | { type: 'step_start'; step: number }
  | { type: 'chunk'; chunk: StreamChunk }
  | { type: 'assistant_message'; content: string; toolCalls: ToolCallSpec[] }
  | { type: 'await_approval'; toolCallId: string; name: string; args: any; argsBuf: string }
  | { type: 'tool_start'; toolCallId: string; name: string; args: any }
  | { type: 'tool_end'; toolCallId: string; name: string; result: ToolResult }
  | { type: 'compressed' }
  | { type: 'finish'; reason: FinishReason }

interface PendingCall {
  id: string
  name: string
  argsBuf: string
}

const ASK_USER_TOOL = 'ask_user'

export async function* runAgentLoop(opts: LoopOptions): AsyncIterable<LoopEvent> {
  const {
    session,
    provider,
    ctx,
    signal,
    tools = [],
    maxSteps = 1,
    autoApproveSet = new Set<string>(),
    approvalCallback,
    askUserCallback,
    terminalTools = [],
    enableCompression = false,
    onFinish,
  } = opts

  const toolsByName = new Map<string, Tool>()
  for (const t of tools) toolsByName.set(t.name, t)

  const finish = (reason: FinishReason): LoopEvent => {
    if (!session.finished) session.finished = (reason !== 'abort' && reason !== 'error')
    onFinish?.(reason)
    return { type: 'finish', reason }
  }

  while (session.step < maxSteps && !session.finished) {
    if (signal.aborted) {
      yield finish('abort')
      return
    }

    session.step++
    yield { type: 'step_start', step: session.step }

    const stream = provider.chat({
      messages: session.messages,
      tools: tools.length > 0 ? tools.map(toToolSchema) : undefined,
      model: session.model,
      temperature: session.temperature,
      sessionId: session.id,
      stream: true,
      signal,
    })

    const pendingByIndex = new Map<number, PendingCall>()
    let assistantText = ''
    let providerError: string | undefined
    type FinishReasonInChunk = 'stop' | 'tool_calls' | 'length' | 'error' | 'aborted'
    let providerFinishReason: FinishReasonInChunk = 'stop'

    try {
      for await (const chunk of stream) {
        if (signal.aborted) break
        yield { type: 'chunk', chunk }

        switch (chunk.type) {
          case 'text':
            assistantText += chunk.delta
            break
          case 'tool_call_start': {
            const existing = pendingByIndex.get(chunk.index)
            if (existing) {
              // Some providers re-emit start with a refined name. Preserve id.
              if (chunk.name) existing.name = chunk.name
            } else {
              pendingByIndex.set(chunk.index, {
                id: chunk.id,
                name: chunk.name || '',
                argsBuf: '',
              })
            }
            break
          }
          case 'tool_call_args': {
            const p = pendingByIndex.get(chunk.index)
            if (p) p.argsBuf += chunk.argsDelta
            break
          }
          case 'tool_call_end':
            // No-op: we already accumulated args. Useful as a flush signal.
            break
          case 'usage':
            session.addUsage(chunk.promptTokens, chunk.completionTokens)
            break
          case 'done':
            providerFinishReason = chunk.finishReason
            if (chunk.error) providerError = chunk.error
            break
        }
      }
    } catch (e: any) {
      providerError = e?.message || String(e)
      providerFinishReason = 'error'
    }

    // Commit the assistant turn (text + any tool calls) to history.
    const toolCalls: ToolCallSpec[] = [...pendingByIndex.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, p]) => ({
        id: p.id,
        type: 'function',
        function: { name: p.name, arguments: p.argsBuf },
      }))

    if (assistantText || toolCalls.length > 0) {
      session.pushAssistantMessage({
        content: assistantText || null,
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      })
      yield {
        type: 'assistant_message',
        content: assistantText,
        toolCalls,
      }
    }

    if (signal.aborted) {
      yield finish('abort')
      return
    }

    if (providerFinishReason === 'error') {
      // Surface error as a synthetic tool-style yield so UI can show it; then
      // exit. We do NOT continue: the provider call failed.
      yield finish('error')
      return
    }

    // No tool calls → the model produced a final answer.
    if (toolCalls.length === 0) {
      yield finish('stop')
      return
    }

    // Execute tool calls in order.
    let terminatedByTool = false
    for (const tc of toolCalls) {
      if (signal.aborted) {
        yield finish('abort')
        return
      }

      const tool = toolsByName.get(tc.function.name)
      if (!tool) {
        const result: ToolResult = {
          ok: false,
          error: `Unknown tool: ${tc.function.name}. Available: ${[...toolsByName.keys()].join(', ') || '(none)'}`,
        }
        session.pushToolMessage(tc.id, tc.function.name, result)
        yield { type: 'tool_end', toolCallId: tc.id, name: tc.function.name, result }
        continue
      }

      // Parse args once for both UI display and tool execution.
      let args: any = {}
      try {
        args = tc.function.arguments ? JSON.parse(tc.function.arguments) : {}
      } catch {
        args = {}
      }

      // Special case: ask_user is a control-flow tool. It always requires
      // an askUserCallback; otherwise return an error to the model.
      if (tool.name === ASK_USER_TOOL) {
        if (!askUserCallback) {
          const result: ToolResult = {
            ok: false,
            error: 'ask_user is unavailable in this context.',
          }
          session.pushToolMessage(tc.id, tool.name, result)
          yield { type: 'tool_end', toolCallId: tc.id, name: tool.name, result }
          continue
        }
        const question = (args && typeof args.question === 'string') ? args.question : ''
        yield { type: 'tool_start', toolCallId: tc.id, name: tool.name, args }
        let answer = ''
        try {
          answer = await askUserCallback(question)
        } catch (e: any) {
          const result: ToolResult = { ok: false, error: e?.message || String(e) }
          session.pushToolMessage(tc.id, tool.name, result)
          yield { type: 'tool_end', toolCallId: tc.id, name: tool.name, result }
          continue
        }
        const result: ToolResult = {
          ok: true,
          data: { answer },
          preview: answer.slice(0, 60),
        }
        session.pushToolMessage(tc.id, tool.name, result)
        yield { type: 'tool_end', toolCallId: tc.id, name: tool.name, result }
        continue
      }

      // Approval gate for write tools.
      const requireApproval =
        tool.defaultRequireApproval && !autoApproveSet.has(tool.name)
      if (requireApproval) {
        yield {
          type: 'await_approval',
          toolCallId: tc.id,
          name: tool.name,
          args,
          argsBuf: tc.function.arguments,
        }
        const decision = approvalCallback
          ? await approvalCallback(tc).catch(() => 'reject' as ApprovalDecision)
          : 'approve' as ApprovalDecision

        if (decision === 'reject') {
          const result: ToolResult = { ok: false, error: 'Rejected by user' }
          session.pushToolMessage(tc.id, tool.name, result)
          yield { type: 'tool_end', toolCallId: tc.id, name: tool.name, result }
          continue
        }
      }

      yield { type: 'tool_start', toolCallId: tc.id, name: tool.name, args }

      let result: ToolResult
      try {
        result = await tool.execute(args, ctx)
      } catch (e: any) {
        result = { ok: false, error: e?.message || String(e) }
      }
      session.pushToolMessage(tc.id, tool.name, result)
      yield { type: 'tool_end', toolCallId: tc.id, name: tool.name, result }

      if (result.ok && terminalTools.includes(tool.name)) {
        terminatedByTool = true
        break
      }
    }

    if (terminatedByTool) {
      yield finish('tool_terminal')
      return
    }

    // Optional history compression between steps.
    if (enableCompression) {
      try {
        const compressed = await compressHistoryIfNeeded(session, provider, signal)
        if (compressed) yield { type: 'compressed' }
      } catch {
        // Compression failures must never break the loop.
      }
    }

    // Unused but kept for completeness: providerError accumulates non-fatal
    // diagnostics. Not currently surfaced beyond logs.
    void providerError
  }

  if (signal.aborted) {
    yield finish('abort')
    return
  }

  yield finish('step_limit')
}
