import type { RefData } from '@/types/ref'

export function buildRefContextInfo(refs: RefData[]): string {
  if (refs.length === 0) return ''

  let contextInfo = '\n\n## 参考信息：\n'

  refs.forEach((ref, idx) => {
    if (ref.tab === 'network') {
      contextInfo += `\n### 网络请求引用 ${idx + 1}: "${ref.desc}"`
      contextInfo += '\n' + ref.content
      return
    }

    const meta = ref.meta
    contextInfo += `\n### 元素 ${idx + 1}: "${ref.desc}"`
    if (meta) {
      contextInfo += `\n- **推荐选择器**: ${meta.uniqueSelector || meta.simpleSelector}`
      contextInfo += `\n- **XPath**: ${meta.xpath}`
      contextInfo += `\n- **唯一性**: ${meta.isUnique ? '唯一定位' : '有' + meta.matchCount + '个匹配，需要进一步筛选'}`
      contextInfo += `\n- **标签**: ${meta.tagName}`
      contextInfo += `\n- **可见**: ${meta.isVisible ? '是' : '否'}`
      contextInfo += `\n- **可交互**: ${meta.isInteractive ? '是' : '否'}`
      if (meta.textPreview) contextInfo += `\n- **文本预览**: "${meta.textPreview}"`
      if (meta.parentInfo) contextInfo += `\n- **父元素**: ${meta.parentInfo.tag}${meta.parentInfo.id ? '#' + meta.parentInfo.id : ''}`
      if (meta.attrs) {
        const keyAttrs = Object.keys(meta.attrs)
          .filter(a => a.startsWith('data-') || a === 'id' || a === 'name' || a === 'role' || a === 'type' || a === 'href' || a === 'src' || a === 'class')
          .slice(0, 5)
        if (keyAttrs.length > 0) {
          contextInfo += `\n- **关键属性**: ${keyAttrs.map(a => `${a}="${meta.attrs[a].substring(0, 50)}"`).join(', ')}`
        }
      }
    }

    if (ref.tab === 'screenshot' && ref.content.startsWith('data:image')) {
      contextInfo += `\n- **截图**: base64图片，长度: ${ref.content.length}字符`
    } else if (ref.tab === 'locator') {
      contextInfo += `\n- **完整定位信息**: ${ref.content}`
    } else {
      const cleanedContent = (ref.tab === 'outerHTML' || ref.tab === 'innerHTML')
        ? ref.content.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        : ref.content
      contextInfo += `\n- **${ref.tab}**: ${cleanedContent}`
    }
  })

  return contextInfo
}
