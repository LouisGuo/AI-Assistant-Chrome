import type { UserItem, AssistantItem } from './types'

interface UserProps { item: UserItem }
export function UserMessage({ item }: UserProps) {
  return <div className="agent-msg agent-msg-user">{item.text}</div>
}

interface AssistantProps { item: AssistantItem }
export function AssistantMessage({ item }: AssistantProps) {
  // Lightweight rendering only. We intentionally avoid pulling in a markdown
  // dependency — the terminal aesthetic looks fine with plain prose and
  // explicit ``` code blocks rendered as <pre>. Detect fenced blocks and
  // split for slightly nicer formatting.
  const text = item.text
  if (!text) {
    return item.streaming
      ? <div className="agent-msg agent-msg-assistant">…</div>
      : null
  }

  const parts: Array<{ kind: 'text' | 'code'; lang?: string; body: string }> = []
  const re = /```(\w+)?\n([\s\S]*?)```/g
  let lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    if (m.index > lastIndex) parts.push({ kind: 'text', body: text.slice(lastIndex, m.index) })
    parts.push({ kind: 'code', lang: m[1] || '', body: m[2] })
    lastIndex = m.index + m[0].length
  }
  if (lastIndex < text.length) parts.push({ kind: 'text', body: text.slice(lastIndex) })

  return (
    <div className="agent-msg agent-msg-assistant">
      {parts.map((p, i) =>
        p.kind === 'code'
          ? <pre key={i}>{p.body}</pre>
          : <span key={i}>{p.body}</span>,
      )}
      {item.streaming && <span style={{ opacity: 0.5 }}>▍</span>}
    </div>
  )
}
