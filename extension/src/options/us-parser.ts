export interface ScriptMetadata {
  name: string
  description: string
  namespace: string
  version: string
  match: string[]
  include: string[]
  exclude: string[]
  downloadURL: string
  disabled: boolean
}

export function parseUserScriptMetadata(content: string): ScriptMetadata {
  const metadata: ScriptMetadata = {
    name: '',
    description: '',
    namespace: '',
    version: '',
    match: [],
    include: [],
    exclude: [],
    downloadURL: '',
    disabled: false,
  }

  const blockMatch = content.match(/\/\/\s*==UserScript==\s*[\s\S]*?\/\/\s*==\/UserScript==/)
  if (!blockMatch) return metadata

  const block = blockMatch[0]
  const lines = block.split('\n')

  for (const line of lines) {
    const m = line.match(/\/\/\s*@(\w[\w-]*)\s+(.+)/)
    if (!m) continue
    const key = m[1].trim()
    const value = m[2].trim()

    switch (key) {
      case 'name':        metadata.name = value; break
      case 'description': metadata.description = value; break
      case 'namespace':   metadata.namespace = value; break
      case 'version':     metadata.version = value; break
      case 'match':       metadata.match.push(value); break
      case 'include':     metadata.include.push(value); break
      case 'exclude':     metadata.exclude.push(value); break
      case 'downloadURL': metadata.downloadURL = value; break
      case 'disabled':    metadata.disabled = value.toLowerCase() !== 'false'; break
    }
  }

  return metadata
}

export function generateNewScript(name: string, type: 'js' | 'css'): string {
  if (type === 'js') {
    return [
      '// ==UserScript==',
      `// @name        ${name}`,
      `// @description This is your new script, start writing code`,
      '// @match       *://*/*',
      '// ==/UserScript==',
      '',
      'console.log("Hello from ' + name + '")',
    ].join('\n')
  } else {
    return [
      '/* ==UserStyle== */',
      `// @name        ${name}`,
      `// @description This is your new style, start writing code`,
      '// @match       *://*/*',
      '/* ==/UserStyle== */',
      '',
    ].join('\n')
  }
}

export function toggleDisabledInContent(content: string, disabled: boolean): string {
  const hasDisabledLine = /\/\/\s*@disabled\s+/i.test(content)
  if (disabled) {
    if (hasDisabledLine) {
      return content.replace(/\/\/\s*@disabled\s+\S+/i, '// @disabled true')
    }
    return content.replace(
      /(\/\/\s*==UserScript==\s*\n)/,
      '$1// @disabled true\n'
    )
  } else {
    if (hasDisabledLine) {
      return content.replace(/\/\/\s*@disabled\s+\S+\s*\n?/i, '')
    }
    return content
  }
}