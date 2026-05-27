import type { AgentSession } from '@/agent/session'
import type { HistoryItem } from '@/types/ref'

/**
 * Convert an AgentSession's user & save_userscript messages into HistoryItem[]
 * for display in the normal mode's HistoryTabs.
 *
 * When `existingItems` is provided, only returns NEW items that were added to
 * the session after what's already in the history (avoids replacing clean tab
 * labels with combined-system-prompt text from normal-mode user messages).
 *
 * Mapping rules:
 *   - First user message       → { type: '需求',  ... }
 *   - Subsequent user messages → { type: '调整',  ... }
 *   - save_userscript tool call → { type: '保存', text: filename, ... }
 *   - system / assistant text / other tool messages → skipped
 */
export function sessionToHistoryItems(
  session: AgentSession,
  existingItems: HistoryItem[] = [],
): HistoryItem[] {
  const existingUserCount = existingItems.filter(i => i.type === '需求' || i.type === '调整').length
  const existingSaveCount = existingItems.filter(i => i.type === '保存').length

  const items: HistoryItem[] = []
  let userCount = 0
  let saveCount = 0

  for (const msg of session.messages) {
    if (msg.role === 'user' && typeof msg.content === 'string') {
      userCount++
      if (userCount > existingUserCount) {
        const type = userCount === 1 ? '需求' : '调整'
        items.push({
          type,
          text: msg.content.slice(0, 200),
          refsData: [],
          status: 'success',
        })
      }
    }

    if (msg.role === 'assistant' && msg.tool_calls && msg.tool_calls.length > 0) {
      for (const tc of msg.tool_calls) {
        if (tc.function.name === 'save_userscript') {
          saveCount++
          if (saveCount > existingSaveCount) {
            let filename = 'script.user.js'
            try {
              const args = JSON.parse(tc.function.arguments)
              filename = args.filename || args.name || 'script.user.js'
            } catch {}
            items.push({
              type: '保存',
              text: filename,
              refsData: [],
              status: 'success',
            })
          }
        }
      }
    }
  }

  return items
}

/**
 * Get the latest assistant message content from a session.
 * Falls back through messages that have tool_calls but null content
 * (common in agent mode where the LLM calls tools without text).
 */
export function getLatestOutputText(session: AgentSession): string {
  let fallback = ''
  for (let i = session.messages.length - 1; i >= 0; i--) {
    const msg = session.messages[i]
    if (msg.role === 'assistant') {
      if (msg.content) return msg.content
      if (!fallback) {
        fallback = msg.tool_calls
          ? '[Agent] 已完成操作'
          : ''
      }
    }
  }
  return fallback
}

/**
 * Extract the userscript from the session.
 * Only returns content from the most recent save_userscript tool call.
 */
export function getLatestScript(session: AgentSession): string | null {
  for (let i = session.messages.length - 1; i >= 0; i--) {
    const msg = session.messages[i]
    if (msg.role === 'assistant' && msg.tool_calls) {
      for (const tc of msg.tool_calls) {
        if (tc.function.name === 'save_userscript') {
          try {
            const args = JSON.parse(tc.function.arguments)
            if (args.content && typeof args.content === 'string') {
              return args.content
            }
          } catch {}
        }
      }
    }
  }
  return null
}

/**
 * Check if the session has any save_userscript tool call (i.e. script was saved).
 */
export function hasSavedScript(session: AgentSession): boolean {
  for (const msg of session.messages) {
    if (msg.role === 'assistant' && msg.tool_calls) {
      for (const tc of msg.tool_calls) {
        if (tc.function.name === 'save_userscript') return true
      }
    }
  }
  return false
}
