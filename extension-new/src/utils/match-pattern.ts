export function parseMatchPatterns(content: string): string[] {
  const patterns: string[] = []
  const matchRegex = /\/\/\s*@(?:match|include)\s+(.+)/gi
  let match: RegExpExecArray | null
  while ((match = matchRegex.exec(content)) !== null) {
    patterns.push(match[1].trim())
  }
  return patterns
}

export function matchUrl(pattern: string, url: string): boolean {
  try {
    const urlWithoutQuery = url.split('?')[0].split('#')[0]
    const regex = pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '\\?')
    const fullRegex = new RegExp('^' + regex + '$', 'i')
    return fullRegex.test(urlWithoutQuery)
  } catch (_e) {
    return false
  }
}

export function shouldRunScript(content: string, currentUrl: string): boolean {
  const patterns = parseMatchPatterns(content)
  if (patterns.length === 0) return true
  for (const pattern of patterns) {
    if (matchUrl(pattern, currentUrl)) return true
  }
  return false
}
