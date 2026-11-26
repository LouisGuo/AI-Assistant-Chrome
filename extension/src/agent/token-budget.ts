/**
 * Token budgeting & history compression.
 *
 * Strategy when an AgentSession exceeds its tokenBudget:
 *   1. Always keep the first message (system prompt) and the last K turns
 *      verbatim (default K = 6 messages, including any related tool calls).
 *   2. Summarize the middle section by asking the provider for a terse
 *      recap, and replace those messages with a single synthetic assistant
 *      message containing the recap.
 *
 * This module is provider-agnostic — it accepts any LLMProvider for the
 * summarization step.
 *
 * Loop integration: only invoked when `enableCompression: true` was passed
 * to runAgentLoop. Default for Agent Mode is true (via presets); other
 * callers may opt out.
 */

import type { LLMProvider, ChatMessage } from '@/agent/providers/types'
import type { AgentSession } from './session'

const KEEP_RECENT = 6
const SUMMARY_MAX_CHARS = 1200

/** Public entry point. Returns true if compression actually happened. */
export async function compressHistoryIfNeeded(
  session: AgentSession,
  provider: LLMProvider,
  signal: AbortSignal,
): Promise<boolean> {
  if (session.estimatedTokens <= session.tokenBudget) return false
  if (session.messages.length <= KEEP_RECENT + 2) return false

  // Identify head (system message) and tail (last KEEP_RECENT messages).
  // Anything between is candidate for summarization.
  const head = session.messages[0]
  if (head?.role !== 'system') return false

  const tailStart = Math.max(1, session.messages.length - KEEP_RECENT)
  const middle = session.messages.slice(1, tailStart)
  const tail = session.messages.slice(tailStart)

  if (middle.length === 0) return false

  const summaryText = await summarize(provider, middle, session.id, signal).catch(() => null)
  if (!summaryText) return false

  const synthetic: ChatMessage = {
    role: 'assistant',
    content:
      '[Compressed history summary — original messages were elided to fit the token budget]\n\n' +
      summaryText.slice(0, SUMMARY_MAX_CHARS),
  }
  session.messages = [head, synthetic, ...tail]
  return true
}

async function summarize(
  provider: LLMProvider,
  middle: ChatMessage[],
  sessionId: string,
  signal: AbortSignal,
): Promise<string> {
  const transcript = middle
    .map(m => {
      const tag = m.role.toUpperCase()
      if (m.role === 'tool') {
        return `TOOL[${m.name || '?'}]: ${m.content || ''}`
      }
      if (m.role === 'assistant' && m.tool_calls?.length) {
        const calls = m.tool_calls
          .map(tc => `${tc.function.name}(${tc.function.arguments})`)
          .join(', ')
        return `${tag}: ${m.content || ''}\n  → calls: ${calls}`
      }
      return `${tag}: ${m.content || ''}`
    })
    .join('\n\n')

  const sys = `You are a transcript summarizer. Compress the conversation below into a concise factual recap that preserves:
- The user's original goal
- Decisions made
- Tools that were called and their relevant results (omit raw data dumps)
- Open questions or pending sub-tasks
Be terse. No commentary. Output plain prose under 600 words.`

  const stream = provider.chat({
    messages: [
      { role: 'system', content: sys },
      { role: 'user', content: transcript },
    ],
    model: '', // provider should fall back to its configured default
    temperature: 0,
    sessionId,
    stream: true,
    signal,
  })

  let out = ''
  for await (const chunk of stream) {
    if (signal.aborted) return ''
    if (chunk.type === 'text') out += chunk.delta
    if (chunk.type === 'done') {
      if (chunk.finishReason === 'error' || chunk.finishReason === 'aborted') return ''
      break
    }
  }
  return out.trim()
}
