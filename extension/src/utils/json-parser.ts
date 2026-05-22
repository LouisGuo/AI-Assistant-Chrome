export function findLastJsonArray(text: string): string | null {
  const lastBracket = text.lastIndexOf(']')
  if (lastBracket === -1) return null

  let startPos = lastBracket - 1
  while (startPos >= 0) {
    startPos = text.lastIndexOf('[', startPos)
    if (startPos === -1) return null

    const candidate = text.slice(startPos, lastBracket + 1)
    try {
      JSON.parse(candidate)
      return candidate
    } catch {
      startPos--
    }
  }

  return null
}
