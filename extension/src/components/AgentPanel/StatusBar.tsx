interface Props {
  url: string
  toolsCount: number
  totalTokens: number
}

function shortHostPath(url: string): string {
  try {
    const u = new URL(url)
    let p = u.hostname + u.pathname.replace(/\/$/, '')
    if (p.length > 60) p = p.slice(0, 57) + '…'
    return '~/' + p
  } catch {
    return url || '~/unknown'
  }
}

export default function StatusBar({ url, toolsCount, totalTokens }: Props) {
  const tokenLabel = totalTokens > 0
    ? `${(totalTokens / 1000).toFixed(1)}k tokens`
    : '0 tokens'
  return (
    <div id="ai-agent-statusbar">
      <span className="agent-status-path" title={url}>{shortHostPath(url)}</span>
      <span className="agent-status-tools">{toolsCount} tools</span>
      <span>{tokenLabel}</span>
      <span className="agent-status-version">v1.0 alpha</span>
    </div>
  )
}
