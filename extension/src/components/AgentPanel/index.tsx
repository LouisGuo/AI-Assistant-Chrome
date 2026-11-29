/**
 * AgentPanel — opencode-inspired floating terminal for Agent Mode.
 *
 * Renders inside the same Shadow Root as AssistantPanel (provided by the
 * Plasmo content script in `contents/ai-assistant.tsx`). Activation is
 * controlled by the parent AssistantPanel via the `visible` prop and the
 * `onClose` callback wired to the ⚡ header button.
 *
 * The container ALWAYS sits in the DOM when visible; closing it tears down
 * any in-flight agent loop via the AbortController.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDraggable } from '@/hooks/useDraggable'
import { sendOpenOptionsPage } from '@/services/message'
import { createProvider } from '@/agent/providers'
import { AgentSession, type SessionSnapshot } from '@/agent/session'
import {
  runAgentMode,
  AGENT_SYSTEM_PROMPT,
} from '@/agent/agent-mode/presets'
import type { ToolContext, ToolResult } from '@/agent/tools/types'
import type { ChatMessage, ToolCallSpec } from '@/agent/providers/types'
import { upsertSession } from '@/agent/history'
import TerminalView from './TerminalView'
import InputBar from './InputBar'
import InitialView from './InitialView'
import HistoryDrawer from './HistoryDrawer'
import { newId, type TranscriptItem, type ToolCallItem, type AskUserItem } from './types'
import { useAgentSettings } from '@/hooks/useAgentSettings'

interface Props {
  visible: boolean
  onClose: () => void
  initialSession?: AgentSession | null
  parentSessionRef?: React.MutableRefObject<AgentSession | null>
}

interface PendingApproval {
  toolCallId: string
  resolve: (decision: 'approve' | 'reject') => void
}

interface PendingAsk {
  toolCallId: string
  resolve: (answer: string) => void
}

export default function AgentPanel({ visible, onClose, initialSession, parentSessionRef }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  // `enabled = visible` so the listener is (re)attached after the panel
  // mounts. Without this, on first open the refs were still null when the
  // useDraggable effect ran and the handler never bound.
  useDraggable(panelRef, headerRef, visible)

  const { settings, activeApiKey, isUsable, notUsableReason, reload } = useAgentSettings()

  const [inputValue, setInputValue] = useState('')
  const [items, setItems] = useState<TranscriptItem[]>([])
  const [busy, setBusy] = useState(false)
  const [tokens, setTokens] = useState(0)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
  const [escConfirm, setEscConfirm] = useState(false)
  const escTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sessionRef = useRef<AgentSession | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const pendingApprovalsRef = useRef<Map<string, PendingApproval>>(new Map())
  const pendingAsksRef = useRef<Map<string, PendingAsk>>(new Map())
  const lastPopulatedMsgCountRef = useRef<number>(0)

  // Refresh settings each time the panel becomes visible (catches changes
  // made in the options page while it was closed).
  useEffect(() => {
    if (visible) reload()
  }, [visible, reload])

  // Populate transcript from normal-mode session when switching to agent mode
  useEffect(() => {
    if (visible && initialSession && initialSession.messages.length > 1) {
      if (initialSession.messages.length <= lastPopulatedMsgCountRef.current) {
        return
      }
      const msgs = initialSession.messages as ChatMessage[]
      const out: TranscriptItem[] = []
      const toolItems = new Map<string, ToolCallItem>()
      for (const m of msgs) {
        if (m.role === 'user' && typeof m.content === 'string') {
          out.push({ kind: 'user', id: newId('u'), text: m.content })
        } else if (m.role === 'assistant') {
          if (m.content) {
            out.push({ kind: 'assistant', id: newId('a'), text: m.content, streaming: false })
          }
          if (m.tool_calls) {
            for (const tc of m.tool_calls) {
              const ti: ToolCallItem = {
                kind: 'tool',
                id: tc.id,
                name: tc.function.name,
                argsBuf: tc.function.arguments,
                status: 'done' as const,
                expanded: false,
              }
              out.push(ti)
              toolItems.set(tc.id, ti)
            }
          }
        } else if (m.role === 'tool') {
          const ti = m.tool_call_id ? toolItems.get(m.tool_call_id) : undefined
          if (ti) {
            try {
              const parsed = JSON.parse(m.content || '{}')
              ti.result = { ok: !!parsed.ok, data: parsed.data, error: parsed.error }
            } catch {
              ti.result = { ok: false, error: m.content || 'unparseable' }
            }
          }
        }
      }
      setItems(out)
      sessionRef.current = initialSession
      setCurrentSessionId(initialSession.id)
      setTokens(initialSession.usage?.totalTokens || 0)
      lastPopulatedMsgCountRef.current = initialSession.messages.length
    }
  }, [visible, initialSession])

  const providerLabel = useMemo(() => {
    const cfg = settings.agent_providers[settings.agent_provider]
    return {
      model: cfg?.model || '',
      vendor:
        settings.agent_provider === 'openai' ? 'OpenAI compatible' :
        settings.agent_provider === 'opencode-go' ? 'OpenCode Go' :
        settings.agent_provider === 'anthropic' ? 'Anthropic' :
        settings.agent_provider === 'gemini' ? 'Gemini' :
        'Custom',
    }
  }, [settings])

  const sessionTitle = useMemo(() => {
    if (sessionRef.current?.title) return sessionRef.current.title
    return 'New conversation'
  }, [items])

  // ─────────── helpers to mutate items ───────────
  const upsert = useCallback((fn: (prev: TranscriptItem[]) => TranscriptItem[]) => {
    setItems(fn)
  }, [])

  const onApprove = useCallback((toolCallId: string) => {
    const p = pendingApprovalsRef.current.get(toolCallId)
    if (!p) return
    pendingApprovalsRef.current.delete(toolCallId)
    upsert(prev => prev.map(it => it.kind === 'tool' && it.id === toolCallId ? { ...it, status: 'running' as const } : it))
    p.resolve('approve')
  }, [upsert])

  const onReject = useCallback((toolCallId: string) => {
    const p = pendingApprovalsRef.current.get(toolCallId)
    if (!p) return
    pendingApprovalsRef.current.delete(toolCallId)
    upsert(prev => prev.map(it => it.kind === 'tool' && it.id === toolCallId ? { ...it, status: 'rejected' as const } : it))
    p.resolve('reject')
  }, [upsert])

  const onAskUserSubmit = useCallback((toolCallId: string, answer: string) => {
    const p = pendingAsksRef.current.get(toolCallId)
    if (!p) return
    pendingAsksRef.current.delete(toolCallId)
    upsert(prev => prev.map(it => it.kind === 'ask' && it.id === toolCallId ? { ...it, answer, resolved: true } : it))
    p.resolve(answer)
  }, [upsert])

  const onToggleTool = useCallback((toolCallId: string) => {
    upsert(prev => prev.map(it => it.kind === 'tool' && it.id === toolCallId ? { ...it, expanded: !it.expanded } : it))
  }, [upsert])

  // ─────────── send ───────────
  const send = useCallback(async () => {
    const text = inputValue.trim()
    if (!text || busy) return
    if (!isUsable) return

    setInputValue('')

    const cfg = settings.agent_providers[settings.agent_provider]
    const provider = createProvider({
      id: settings.agent_provider,
      baseURL: cfg.baseURL,
      apiKey: activeApiKey,
      model: cfg.model,
      transport: settings.agent_transport,
    })

    // Reuse session for multi-turn; otherwise create a fresh one.
    let session = sessionRef.current ?? initialSession ?? null
    if (!session) {
      session = new AgentSession({
        systemPrompt: AGENT_SYSTEM_PROMPT,
        model: cfg.model,
        temperature: settings.agent_temperature,
        tokenBudget: settings.agent_token_budget,
        mode: 'agent',
      })
      sessionRef.current = session
    } else if (!sessionRef.current) {
      sessionRef.current = session
    }
    session.pushUserMessage(text)
    session.finished = false

    upsert(prev => [...prev, { kind: 'user', id: newId('u'), text }])

    const ctrl = new AbortController()
    abortRef.current = ctrl
    setBusy(true)

    const ctx: ToolContext = {
      tabId: 0, // background scripting APIs resolve via sender.tab.id; not used by direct DOM tools.
      pageUrl: location.href,
      pageTitle: document.title,
      abortSignal: ctrl.signal,
    }

    const approvalCallback = (call: ToolCallSpec): Promise<'approve' | 'reject'> => {
      return new Promise(resolve => {
        pendingApprovalsRef.current.set(call.id, { toolCallId: call.id, resolve })
      })
    }

    const askUserCallback = (question: string): Promise<string> => {
      return new Promise(resolve => {
        // Find the most recent pending ask entry created by tool_start
        // and replace its placeholder resolve with the real one.
        const entries = Array.from(pendingAsksRef.current.entries())
        const last = entries[entries.length - 1]
        if (last) {
          const [id] = last
          pendingAsksRef.current.set(id, { toolCallId: id, resolve })
          return
        }
        // Fallback (should not happen): stash for late tool_start
        ;(window as any).__pmAgentLastAskResolver = (id: string) => {
          pendingAsksRef.current.set(id, { toolCallId: id, resolve })
        }
        ;(window as any).__pmAgentLastAskQuestion = question
      })
    }

    try {
      const events = runAgentMode({
        session,
        provider,
        ctx,
        signal: ctrl.signal,
        approvalCallback,
        askUserCallback,
        extraAutoApprove: settings.agent_auto_approve,
        maxSteps: settings.agent_max_steps,
      })

      // Track per-step streaming assistant item to update in place.
      let activeAssistantId: string | null = null

      for await (const ev of events) {
        switch (ev.type) {
          case 'step_start':
            activeAssistantId = null
            break

          case 'chunk': {
            const chunk = ev.chunk
            if (chunk.type === 'text') {
              if (activeAssistantId == null) {
                activeAssistantId = newId('a')
                const id = activeAssistantId
                upsert(prev => [...prev, { kind: 'assistant', id, text: chunk.delta, streaming: true }])
              } else {
                const id = activeAssistantId
                upsert(prev => prev.map(it => it.kind === 'assistant' && it.id === id ? { ...it, text: it.text + chunk.delta } : it))
              }
            } else if (chunk.type === 'tool_call_start') {
              const id = chunk.id
              upsert(prev => {
                if (prev.find(it => it.kind === 'tool' && it.id === id)) return prev
                const newItem: ToolCallItem = {
                  kind: 'tool',
                  id,
                  name: chunk.name || '',
                  argsBuf: '',
                  status: 'streaming',
                  expanded: false,
                }
                return [...prev, newItem]
              })
            } else if (chunk.type === 'tool_call_args') {
              const id = chunk.id
              upsert(prev => prev.map(it =>
                it.kind === 'tool' && it.id === id
                  ? { ...it, argsBuf: it.argsBuf + chunk.argsDelta }
                  : it,
              ))
            } else if (chunk.type === 'usage') {
              setTokens(t => t + chunk.promptTokens + chunk.completionTokens)
            } else if (chunk.type === 'done') {
              // Mark active assistant item as no longer streaming.
              if (activeAssistantId) {
                const id = activeAssistantId
                upsert(prev => prev.map(it => it.kind === 'assistant' && it.id === id ? { ...it, streaming: false } : it))
              }
              if (chunk.finishReason === 'error' && chunk.error) {
                // Surface provider-level errors inline.
                upsert(prev => [...prev, { kind: 'assistant', id: newId('a'), text: '⚠️ ' + chunk.error, streaming: false }])
              }
            }
            break
          }

          case 'assistant_message':
            // Already handled via chunks; commit final state.
            if (activeAssistantId) {
              const id = activeAssistantId
              upsert(prev => prev.map(it => it.kind === 'assistant' && it.id === id ? { ...it, streaming: false, text: ev.content || it.text } : it))
            }
            break

          case 'await_approval': {
            const id = ev.toolCallId
            upsert(prev => prev.map(it =>
              it.kind === 'tool' && it.id === id
                ? { ...it, name: ev.name, argsBuf: ev.argsBuf || it.argsBuf, status: 'await_approval' as const, expanded: true }
                : it,
            ))
            break
          }

          case 'tool_start': {
            const id = ev.toolCallId
            if (ev.name === 'ask_user') {
              // Replace the streaming ToolCallItem with an AskUserItem.
              const q = (ev.args && typeof ev.args.question === 'string')
                ? ev.args.question
                : ((window as any).__pmAgentLastAskQuestion || '')
              const askItem: AskUserItem = { kind: 'ask', id, question: q, resolved: false }
              upsert(prev => {
                const filtered = prev.filter(it => !(it.kind === 'tool' && it.id === id))
                return [...filtered, askItem]
              })
              // Create placeholder resolver; askUserCallback will replace it.
              pendingAsksRef.current.set(id, { toolCallId: id, resolve: () => {} })
              // If askUserCallback already ran (rare), call its installer.
              const installer: ((id: string) => void) | undefined = (window as any).__pmAgentLastAskResolver
              if (installer) {
                installer(id)
                ;(window as any).__pmAgentLastAskResolver = undefined
                ;(window as any).__pmAgentLastAskQuestion = undefined
              }
            } else {
              upsert(prev => prev.map(it =>
                it.kind === 'tool' && it.id === id
                  ? { ...it, name: ev.name, status: 'running' as const }
                  : it,
              ))
            }
            break
          }

          case 'tool_end': {
            const id = ev.toolCallId
            const result: ToolResult = ev.result
            if (ev.name === 'ask_user') {
              // Nothing to update on the ask card itself — already resolved
              // via onAskUserSubmit which set resolved:true.
              break
            }
            upsert(prev => prev.map(it =>
              it.kind === 'tool' && it.id === id
                ? { ...it, status: result.ok ? 'done' as const : 'done' as const, result }
                : it,
            ))
            break
          }

          case 'compressed':
            upsert(prev => [...prev, { kind: 'finish', id: newId('f'), reason: 'stop' }])
            break

          case 'finish': {
            const reason = ev.reason
            // For tool_terminal with save_userscript success, we already
            // surfaced a saved-card via the tool's data — also emit a
            // dedicated saved item for the inline confirmation row.
            if (reason === 'tool_terminal') {
              // Find the most recent successful save_userscript result.
              setItems(prev => {
                let saved: { filename: string } | null = null
                for (let i = prev.length - 1; i >= 0; i--) {
                  const it = prev[i]
                  if (it.kind === 'tool' && it.name === 'save_userscript' && it.result?.ok) {
                    saved = { filename: (it.result.data as any)?.filename || 'script.user.js' }
                    break
                  }
                }
                const next = [...prev, { kind: 'finish' as const, id: newId('f'), reason }]
                if (saved) {
                  next.push({ kind: 'saved', id: newId('s'), filename: saved.filename })
                }
                return next
              })
            } else {
              upsert(prev => [...prev, { kind: 'finish', id: newId('f'), reason }])
            }
            break
          }
        }
      }
    } catch (e: any) {
      upsert(prev => [...prev, { kind: 'finish', id: newId('f'), reason: 'error' }])
      // Surface a synthetic assistant message with the error detail.
      upsert(prev => [...prev, { kind: 'assistant', id: newId('a'), text: '[Agent error] ' + (e?.message || String(e)), streaming: false }])
    } finally {
      // Cleanup any unresolved approval/ask promises so we don't leak.
      pendingApprovalsRef.current.forEach(p => p.resolve('reject'))
      pendingApprovalsRef.current.clear()
      pendingAsksRef.current.forEach(p => p.resolve(''))
      pendingAsksRef.current.clear()
      setBusy(false)
      abortRef.current = null
      // Persist the session snapshot so the history drawer can resume it.
      if (sessionRef.current && sessionRef.current.messages.length > 1) {
        setCurrentSessionId(sessionRef.current.id)
        upsertSession(sessionRef.current.snapshot()).catch(() => {})
        if (parentSessionRef) parentSessionRef.current = sessionRef.current
        lastPopulatedMsgCountRef.current = sessionRef.current.messages.length
      }
    }
  }, [inputValue, busy, isUsable, settings, activeApiKey, upsert])

  // ─────────── abort ───────────
  const abort = useCallback(() => {
    // 1. Signal the loop to stop.
    abortRef.current?.abort()
    // 2. Force-resolve any pending approvals / asks so the loop isn't stuck
    //    waiting for user interaction.
    pendingApprovalsRef.current.forEach(p => p.resolve('reject'))
    pendingApprovalsRef.current.clear()
    pendingAsksRef.current.forEach(p => p.resolve(''))
    pendingAsksRef.current.clear()
  }, [])

  // Auto-abort + sync session back when panel hides; reset state when panel reopens
  useEffect(() => {
    if (!visible) {
      abortRef.current?.abort()
      setFullscreen(false)
      if (parentSessionRef) parentSessionRef.current = sessionRef.current
    } else {
      setEscConfirm(false)
    }
  }, [visible, parentSessionRef])

  // Global Esc handler: close history drawer first, else interrupt if busy.
  // Two-press guard: first press shows "press Esc again", second press aborts.
  useEffect(() => {
    if (!visible) return
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (historyOpen) {
        setHistoryOpen(false)
        return
      }
      if (!busy) return
      if (escConfirm) {
        // Second press — confirm & abort
        if (escTimerRef.current) clearTimeout(escTimerRef.current)
        setEscConfirm(false)
        abort()
        return
      }
      // First press — show confirm prompt, arm 3s window
      setEscConfirm(true)
      if (escTimerRef.current) clearTimeout(escTimerRef.current)
      escTimerRef.current = setTimeout(() => setEscConfirm(false), 3000)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [visible, historyOpen, busy, escConfirm, abort])

  // Clear confirm when busy drops (task finished / aborted)
  useEffect(() => {
    if (!busy && escConfirm) {
      if (escTimerRef.current) clearTimeout(escTimerRef.current)
      setEscConfirm(false)
    }
  }, [busy, escConfirm])

  // ─────────── new session ───────────
  const newConversation = useCallback(() => {
    abortRef.current?.abort()
    sessionRef.current = null
    setCurrentSessionId(null)
    pendingApprovalsRef.current.forEach(p => p.resolve('reject'))
    pendingApprovalsRef.current.clear()
    pendingAsksRef.current.forEach(p => p.resolve(''))
    pendingAsksRef.current.clear()
    setItems([])
    setTokens(0)
    lastPopulatedMsgCountRef.current = 0
    if (parentSessionRef) parentSessionRef.current = null
  }, [parentSessionRef])

  // ─────────── restore from history ───────────
  const restoreSession = useCallback((snap: SessionSnapshot) => {
    abortRef.current?.abort()
    pendingApprovalsRef.current.forEach(p => p.resolve('reject'))
    pendingApprovalsRef.current.clear()
    pendingAsksRef.current.forEach(p => p.resolve(''))
    pendingAsksRef.current.clear()

    const restored = AgentSession.restore(snap)
    sessionRef.current = restored
    setCurrentSessionId(restored.id)
    setTokens(restored.usage.totalTokens || 0)
    setHistoryOpen(false)
    if (parentSessionRef) parentSessionRef.current = restored

    // Rebuild transcript items from messages.
    const out: TranscriptItem[] = []
    // pendingByCallId map for tool result attachment
    const toolItems = new Map<string, ToolCallItem>()
    for (const m of restored.messages as ChatMessage[]) {
      if (m.role === 'user' && typeof m.content === 'string') {
        out.push({ kind: 'user', id: newId('u'), text: m.content })
      } else if (m.role === 'assistant') {
        if (m.content) {
          out.push({ kind: 'assistant', id: newId('a'), text: m.content, streaming: false })
        }
        if (m.tool_calls) {
          for (const tc of m.tool_calls) {
            const ti: ToolCallItem = {
              kind: 'tool',
              id: tc.id,
              name: tc.function.name,
              argsBuf: tc.function.arguments,
              status: 'done',
              expanded: false,
            }
            out.push(ti)
            toolItems.set(tc.id, ti)
          }
        }
      } else if (m.role === 'tool') {
        const ti = m.tool_call_id ? toolItems.get(m.tool_call_id) : undefined
        if (ti) {
          try {
            const parsed = JSON.parse(m.content || '{}')
            ti.result = {
              ok: !!parsed.ok,
              data: parsed.data,
              error: parsed.error,
            }
          } catch {
            ti.result = { ok: false, error: m.content || 'unparseable' }
          }
        }
      }
    }
    setItems(out)
    lastPopulatedMsgCountRef.current = restored.messages.length
  }, [parentSessionRef])

  if (!visible) return null

  return (
    <div id="ai-agent-container">
      <div id="ai-agent-panel" ref={panelRef} className={fullscreen ? 'fullscreen' : ''}>
        <div id="ai-agent-header" ref={headerRef} onDoubleClick={() => setFullscreen(v => !v)}>
          <button className="agent-header-btn" title="History" onClick={() => setHistoryOpen(v => !v)}>☰</button>
          <span className="agent-header-title">{sessionTitle}</span>
          <button className="agent-header-btn" title="New conversation" onClick={newConversation}>+</button>
          <button className="agent-header-btn" title="Open options" onClick={() => sendOpenOptionsPage()}>⚙</button>
          <button className="agent-header-btn" title="Close" onClick={onClose}>✕</button>
        </div>

        {historyOpen && (
          <div className="agent-history-backdrop" onClick={() => setHistoryOpen(false)} />
        )}
        <HistoryDrawer
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          currentSessionId={currentSessionId}
          onSelect={restoreSession}
        />

        {isUsable ? (
          items.length === 0 && !busy ? (
            <InitialView
              value={inputValue}
              onChange={setInputValue}
              onSend={send}
              busy={busy}
              disabledReason={isUsable ? undefined : notUsableReason}
              providerLabel={providerLabel}
              url={location.href}
            />
          ) : (
            <>
              <TerminalView
                items={items}
                busy={busy}
                onApprove={onApprove}
                onReject={onReject}
                onToggleTool={onToggleTool}
                onAskUserSubmit={onAskUserSubmit}
                onOpenScriptManager={() => sendOpenOptionsPage()}
              />
              <InputBar
                value={inputValue}
                onChange={setInputValue}
                onSend={send}
                onAbort={abort}
                busy={busy}
                escConfirm={escConfirm}
                disabledReason={isUsable ? undefined : notUsableReason}
                providerLabel={providerLabel}
                totalTokens={tokens}
              />
            </>
          )
        ) : (
          <div className="agent-setup-required">
            <div><strong>需要配置：</strong></div>
            <div>{notUsableReason}</div>
            <button onClick={() => sendOpenOptionsPage()}>打开选项页配置</button>
          </div>
        )}
      </div>
    </div>
  )
}
