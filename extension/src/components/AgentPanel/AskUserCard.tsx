import { useState } from 'react'
import type { AskUserItem } from './types'

interface Props {
  item: AskUserItem
  onSubmit: (toolCallId: string, answer: string) => void
}

export default function AskUserCard({ item, onSubmit }: Props) {
  const [text, setText] = useState('')

  if (item.resolved) {
    return (
      <div className="agent-ask">
        <div className="agent-ask-q">{item.question}</div>
        <div style={{ color: '#a1a1aa', fontSize: 12 }}>→ {item.answer}</div>
      </div>
    )
  }

  const submit = () => {
    const v = text.trim()
    if (!v) return
    onSubmit(item.id, v)
  }

  return (
    <div className="agent-ask">
      <div className="agent-ask-q">{item.question}</div>
      <div className="agent-ask-input">
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
          placeholder="Your answer (Enter to send, Shift+Enter for newline)"
          autoFocus
        />
        <button className="agent-ask-btn" onClick={submit} disabled={!text.trim()}>
          Send
        </button>
      </div>
    </div>
  )
}
