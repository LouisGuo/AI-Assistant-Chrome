import MarkdownRenderer from './MarkdownRenderer'
import { usePacedValue } from '@/hooks/usePacedValue'
import type { UserItem, AssistantItem } from './types'

interface UserProps { item: UserItem }
export function UserMessage({ item }: UserProps) {
  return <div className="agent-msg agent-msg-user">{item.text}</div>
}

interface AssistantProps { item: AssistantItem }
export function AssistantMessage({ item }: AssistantProps) {
  const text = item.text
  const paced = usePacedValue(text, item.streaming)

  if (!text) {
    return item.streaming
      ? <div className="agent-msg agent-msg-assistant">…</div>
      : null
  }

  return (
    <div className="agent-msg agent-msg-assistant">
      <MarkdownRenderer text={paced} streaming={item.streaming} />
      {item.streaming && <span className="agent-streaming-cursor">▍</span>}
    </div>
  )
}
