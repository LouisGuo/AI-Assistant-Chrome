import { useState, useEffect, useRef } from 'react'
import type { ToolCallItem } from './types'
import { hljs } from '@/utils/highlight'

interface Props {
  item: ToolCallItem
  onApprove?: (toolCallId: string) => void
  onReject?: (toolCallId: string) => void
  onToggle?: (toolCallId: string) => void
}

const MAX_TOOL_LINES = 8

function prettyJson(buf: string): string {
  try {
    return JSON.stringify(JSON.parse(buf || '{}'), null, 2)
  } catch {
    return buf || '{}'
  }
}

function shorten(str: string, max: number): string {
  if (str.length <= max) return str
  return str.slice(0, max - 1) + '…'
}

function lineCount(text: string): number {
  return text.split('\n').length
}

function truncateLines(text: string, max: number): { visible: string; truncated: boolean } {
  const lines = text.split('\n')
  if (lines.length <= max) return { visible: text, truncated: false }
  return { visible: lines.slice(0, max).join('\n') + '\n', truncated: true }
}

/**
 * Format tool arguments into a compact human-readable single-line summary.
 */
function formatToolArgs(name: string, argsBuf: string): string {
  if (!argsBuf || argsBuf === '{}') return ''
  let args: Record<string, unknown>
  try {
    args = JSON.parse(argsBuf)
  } catch {
    return shorten(argsBuf.replace(/\s+/g, ' '), 80)
  }

  const pairs: string[] = []

  switch (name) {
    case 'run_script': {
      const code = String(args.code || '')
      const firstLine = code.split('\n').find(l => l.trim()) || ''
      const summary = firstLine.trim().replace(/^\/\/\s*/, '').slice(0, 50)
      pairs.push(`"${summary || shorten(code, 50)}"`)
      break
    }
    case 'page_snapshot': {
      if (args.includeMeta !== undefined) pairs.push(`includeMeta: ${args.includeMeta}`)
      if (args.maxChars !== undefined) pairs.push(`maxChars: ${args.maxChars}`)
      if (args.maxDomDepth !== undefined) pairs.push(`maxDomDepth: ${args.maxDomDepth}`)
      break
    }
    case 'read_text':
    case 'query_element':
    case 'click_element': {
      if (args.selector !== undefined) pairs.push(`selector: "${shorten(String(args.selector), 40)}"`)
      if (args.maxChars !== undefined) pairs.push(`maxChars: ${args.maxChars}`)
      if (args.index !== undefined) pairs.push(`index: ${args.index}`)
      break
    }
    case 'fill_input': {
      if (args.selector !== undefined) pairs.push(`selector: "${shorten(String(args.selector), 30)}"`)
      if (args.value !== undefined) pairs.push(`value: "${shorten(String(args.value), 30)}"`)
      break
    }
    case 'list_network_requests': {
      if (args.maxResults !== undefined) pairs.push(`maxResults: ${args.maxResults}`)
      break
    }
    case 'get_storage': {
      if (args.key !== undefined) pairs.push(`key: "${String(args.key)}"`)
      break
    }
    case 'save_userscript': {
      if (args.filename !== undefined) pairs.push(`filename: "${String(args.filename)}"`)
      break
    }
    default: {
      const entries = Object.entries(args).slice(0, 3)
      for (const [k, v] of entries) {
        const val = typeof v === 'string' ? `"${shorten(v, 30)}"` : String(v)
        pairs.push(`${k}: ${val}`)
      }
    }
  }

  if (pairs.length === 0) return ''
  return `{ ${pairs.join(', ')} }`
}

function statusLabel(s: ToolCallItem['status']): string {
  switch (s) {
    case 'streaming': return '…'
    case 'await_approval': return 'awaiting approval'
    case 'running': return 'running'
    case 'done': return 'done'
    case 'rejected': return 'rejected'
  }
}

function statusColor(s: ToolCallItem['status'], ok?: boolean): string {
  switch (s) {
    case 'done': return ok === false ? 'err' : 'ok'
    case 'await_approval': return 'await'
    case 'running': return 'running'
    case 'rejected': return 'err'
    default: return 'pending'
  }
}

/* ── Collapsible code block (used for run_script code & output) ── */
function CollapsibleCode({
  code,
  label,
  maxLines = MAX_TOOL_LINES,
  lang = 'javascript',
}: {
  code: string
  label?: string
  maxLines?: number
  lang?: string
}) {
  const [expanded, setExpanded] = useState(false)
  const codeRef = useRef<HTMLElement>(null)
  const total = lineCount(code)
  const visible = expanded ? code : truncateLines(code, maxLines).visible
  const truncated = !expanded && lineCount(code) > maxLines

  useEffect(() => {
    const el = codeRef.current
    if (!el) return
    // Reset hljs's "already highlighted" guard so it re-runs every time
    el.removeAttribute('data-highlighted')
    el.textContent = visible
    try {
      el.className = `hljs language-${lang}`
      hljs.highlightElement(el)
    } catch {}
  }, [visible, lang])

  return (
    <div className="agent-script-block">
      {label && <div className="agent-script-label">{label}</div>}
      <div className="agent-script-scroll" data-scrollable="true">
        <pre className="agent-script-pre">
          <code ref={codeRef} />
        </pre>
      </div>
      {truncated && !expanded && (
        <button className="agent-script-expand" onClick={() => setExpanded(true)}>
          Click to expand ({total - maxLines} more lines)
        </button>
      )}
      {expanded && total > maxLines && (
        <button className="agent-script-expand" onClick={() => setExpanded(false)}>
          Collapse
        </button>
      )}
    </div>
  )
}

/* ── run_script 专属展示 ── */
function ScriptToolBody({ item }: { item: ToolCallItem }) {
  let code = ''
  let resultText = ''
  let resultError = ''

  try {
    const args = JSON.parse(item.argsBuf || '{}')
    code = String(args.code || '')
  } catch {
    code = item.argsBuf || ''
  }

  if (item.result) {
    if (item.result.error) {
      resultError = item.result.error
    } else if (item.result.data !== undefined) {
      resultText = typeof item.result.data === 'string'
        ? item.result.data
        : JSON.stringify(item.result.data, null, 2)
    }
  }

  return (
    <div className="agent-tool-body agent-script-body">
      {code && <CollapsibleCode code={code} label="code" />}
      {resultError && (
        <div className="agent-script-block">
          <div className="agent-script-label err">error</div>
          <div className="agent-script-scroll" data-scrollable="true">
            <pre className="agent-script-pre err">
              <code>{resultError}</code>
            </pre>
          </div>
        </div>
      )}
      {resultText && (
        <CollapsibleCode code={resultText} label="output" />
      )}
    </div>
  )
}

/* ── 通用 tool body ── */
function GenericToolBody({ item }: { item: ToolCallItem }) {
  const hasBody = item.argsBuf && item.argsBuf !== '{}' && item.argsBuf !== ''
  const hasResult = item.result !== undefined
  const preview = item.result?.preview || ''
  const error = item.result?.error || ''

  return (
    <div className="agent-tool-body">
      {hasBody && (
        <>
          <div className="agent-tool-section-label">args</div>
          <pre className="agent-tool-json">{prettyJson(item.argsBuf)}</pre>
        </>
      )}

      {hasResult && (
        <>
          <div className="agent-tool-section-label" style={{ marginTop: 10 }}>result</div>
          <pre className="agent-tool-json">
            {item.result!.data !== undefined
              ? prettyJson(JSON.stringify(item.result!.data))
              : '(no data)'}
          </pre>
        </>
      )}

      {preview && (
        <div className="agent-tool-preview">
          <span className="agent-tool-preview-arrow">→</span>
          {preview}
        </div>
      )}
      {error && (
        <div className="agent-tool-err">
          <span className="agent-tool-err-icon">!</span>
          {error}
        </div>
      )}
    </div>
  )
}

export default function ToolCallCard({ item, onApprove, onReject, onToggle }: Props) {
  const [localExpanded, setLocalExpanded] = useState<boolean>(item.expanded)
  const expanded = onToggle ? item.expanded : localExpanded
  const toggle = () => {
    if (onToggle) onToggle(item.id)
    else setLocalExpanded(v => !v)
  }

  const argsSummary = formatToolArgs(item.name, item.argsBuf)
  const hasBody = item.argsBuf && item.argsBuf !== '{}' && item.argsBuf !== ''
  const hasResult = item.result !== undefined
  const preview = item.result?.preview || ''
  const error = item.result?.error || ''
  const canExpand = hasBody || hasResult || !!preview || !!error

  const isPending = item.status === 'streaming' || item.status === 'running'
  const statusClass = statusColor(item.status, item.result?.ok)

  const isScript = item.name === 'run_script'

  return (
    <div className="agent-tool-card">
      <div
        className={`agent-tool-head ${canExpand ? 'expandable' : ''}`}
        onClick={() => canExpand && toggle()}
      >
        <span className="agent-tool-marker">{isPending ? '◌' : '*'}</span>
        <span className="agent-tool-name">{item.name || '(pending)'}</span>
        {argsSummary && (
          <span className="agent-tool-args" title={argsSummary}>{argsSummary}</span>
        )}
        <span className={`agent-tool-status ${statusClass}`}>
          {statusLabel(item.status)}
        </span>
        {canExpand && (
          <span className={`agent-tool-chevron ${expanded ? 'expanded' : ''}`}>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M4.5 2L8 6L4.5 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </span>
        )}
      </div>

      {expanded && canExpand && (
        isScript
          ? <ScriptToolBody item={item} />
          : <GenericToolBody item={item} />
      )}

      {item.status === 'await_approval' && (
        <div className="agent-tool-body" style={{ paddingTop: 0 }}>
          <div className="agent-approval">
            <span className="agent-approval-label">Approve this tool call?</span>
            <button className="agent-approval-btn approve" onClick={() => onApprove?.(item.id)}>
              Approve
            </button>
            <button className="agent-approval-btn reject" onClick={() => onReject?.(item.id)}>
              Reject
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
