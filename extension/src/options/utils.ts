import type { ScriptItem, SortOrder } from './store'

export function formatDate(timestamp: number): string {
  const date = new Date(timestamp)
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function sortBy(items: ScriptItem[], order: SortOrder): ScriptItem[] {
  const sorted = [...items]
  switch (order) {
    case 'nameAsc':
      return sorted.sort((a, b) => a.name.localeCompare(b.name))
    case 'nameDesc':
      return sorted.sort((a, b) => b.name.localeCompare(a.name))
    case 'lastModifiedAsc':
      return sorted.sort((a, b) => a.lastModified - b.lastModified)
    case 'lastModifiedDesc':
      return sorted.sort((a, b) => b.lastModified - a.lastModified)
    default:
      return sorted
  }
}

export function uniqueId(): string {
  return Math.random().toString(36).substring(2, 8)
}

export function truncate(str: string, maxLen: number): string {
  if (!str) return ''
  if (str.length <= maxLen) return str
  return str.substring(0, maxLen).trim() + '...'
}

export function nameToFilename(name: string, type: 'js' | 'css'): string {
  const sanitized = name
    .replace(/[/\\:*?"<>|]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  if (!sanitized) return ''
  return type === 'js' ? `${sanitized}.user.js` : `${sanitized}.user.css`
}

export function downloadFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}