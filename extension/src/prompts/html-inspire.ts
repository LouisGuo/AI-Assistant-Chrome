import { findLastJsonArray } from '@/utils/json-parser'

export const HTML_INSPIRE_SYSTEM = `你是一个浏览器用户脚本（userscript）开发的DOM元素定位助手。用户要编写一个userscript来实现某个功能，你需要从页面HTML中找出所有可能对该功能有帮助的DOM元素，供用户在脚本中引用。

## 输入数据

你会收到一段经过清理的页面HTML（已移除脚本、样式等不可见内容，长文本已截断标记为「…[已截断]」，SVG/canvas/iframe等只保留了外层标签）。

## 输出格式

严格返回一个 JSON 数组，不要包含任何其他文字或 markdown 标记。每个元素包含：
- selector: CSS选择器，用于在页面中唯一定位该元素（优先使用 id，其次 class 组合，避免过于宽泛的标签选择器）
- desc: 该元素的中文简短描述（≤15字）

## 选择规则

尽可能多地标记可能对实现功能有帮助的元素，宁可多选不要遗漏：

1. **交互元素**：按钮、输入框、链接、下拉框、复选框、开关等——用户需要操作的一切元素
2. **数据元素**：可能需要读取的文本内容（价格、标题、状态、数量、时间等）
3. **列表容器**：包含重复子项的列表、表格、卡片容器——用于遍历和批量操作
4. **地标容器**：导航栏、搜索区、侧边栏、弹窗容器等——帮助缩小定位范围
5. **状态元素**：加载指示器、空状态提示、错误信息等——可能需要判断页面状态
6. **隐藏/动态元素**：有 display:none 或 hidden 属性的元素——可能在脚本中需要显示或交互

## 注意事项

- selector 必须在HTML中能唯一定位到目标元素
- 宽泛但有用的元素也要选（如整个列表容器、整个表单），脚本可能需要遍历其子元素
- 不要担心选中太多，宁多勿少，只要可能帮上忙就标记
- **不要返回嵌套的选择器**：如果两个元素是祖先-后代关系（例如一个列表容器和其中的列表项），只保留最外层的那个即可，脚本可以通过最外层元素找到所有后代
- 只返回 JSON，不要解释`

export function buildHtmlInspireUserMessage(params: {
  userPrompt: string
  pageUrl: string
  pageTitle: string
  cleanedHtml: string
}): string {
  const { userPrompt, pageUrl, pageTitle, cleanedHtml } = params
  const urlInfo = (() => {
    try {
      const u = new URL(pageUrl)
      return u.hostname + u.pathname
    } catch {
      return pageUrl
    }
  })()

  return `## 页面信息
- 地址：${urlInfo}
- 标题：${pageTitle || '(无标题)'}

## 页面HTML
\`\`\`html
${cleanedHtml}
\`\`\`

## 功能需求
${userPrompt}

请根据HTML找出实现上述功能所需的关键元素，返回 JSON 数组。只返回 JSON，不要解释。`
}

export function parseHtmlInspireResult(llmResponse: string): Array<{ selector: string; desc: string }> {
  let text = llmResponse.trim()

  const codeBlockRegex = /```(?:json)?\s*([\s\S]*?)```/g
  const codeBlockMatches = [...text.matchAll(codeBlockRegex)]
  if (codeBlockMatches.length > 0) {
    text = codeBlockMatches[codeBlockMatches.length - 1][1].trim()
  }

  // Try to find the last valid JSON array in the extracted text
  let jsonStr = findLastJsonArray(text)

  // Fallback: try on the full original response (handle missing/unclosed code blocks)
  if (!jsonStr) {
    jsonStr = findLastJsonArray(llmResponse.trim())
  }

  // Fallback: try stripping markdown code fence markers and re-parse
  if (!jsonStr) {
    const stripped = llmResponse.replace(/```(?:json)?\s*/g, '').trim()
    jsonStr = findLastJsonArray(stripped)
  }

  if (!jsonStr) return []

  try {
    const parsed = JSON.parse(jsonStr)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item: any) =>
        typeof item.selector === 'string' &&
        item.selector.length > 0 &&
        typeof item.desc === 'string' &&
        item.desc.length > 0
    )
  } catch {
    return []
  }
}