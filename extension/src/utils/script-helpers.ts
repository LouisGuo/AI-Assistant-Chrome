export function extractScriptFromContent(content: string | null): string | null {
  if (!content) return content
  const codeBlockRegex = /```(?:javascript|js)?\s*([\s\S]*?)```/gi
  const matches: string[] = []
  let match: RegExpExecArray | null
  while ((match = codeBlockRegex.exec(content)) !== null) {
    const code = match[1].trim()
    if (code) matches.push(code)
  }
  if (matches.length > 0) {
    return matches[matches.length - 1]
  }
  return content.trim()
}

export function extractScriptName(content: string | null): string {
  if (!content) return 'script.user.js'
  const nameMatch = content.match(/\/\/\s*@name\s+(.+)/i)
  if (nameMatch && nameMatch[1]) {
    let name = nameMatch[1].trim()
    if (!name.endsWith('.user.js')) {
      name = name + '.user.js'
    }
    return name
  }
  return 'script.user.js'
}

export function cleanStyleTags(html: string): string {
  return html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
}
