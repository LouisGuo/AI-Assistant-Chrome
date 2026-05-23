import { findLastJsonArray } from '@/utils/json-parser'

export const HTML_INSPIRE_SYSTEM = `你是一个浏览器用户脚本（userscript）开发的页面分块助手。用户要编写一个userscript来实现某个功能，你需要从页面HTML中找出与功能相关的页面内容块，供后续生成脚本时引用。

## 核心原则：页面分块而非元素拆分

你的目标是找到页面上与用户需求相关的**内容块**，而不是逐个罗列细碎的子元素。一个"内容块"是页面上视觉和语义上完整的一个区域，它能独立承载一部分功能或信息。

## 输入数据

你会收到一段经过清理的页面HTML（已移除脚本、样式等不可见内容，长文本已截断标记为「…[已截断]」，SVG/canvas/iframe等只保留了外层标签）。

## 输出格式

严格返回一个 JSON 数组，不要包含任何其他文字或 markdown 标记。每个元素包含：
- selector: CSS选择器，用于在页面中唯一定位该内容块（优先使用 id，其次 class 组合，避免过于宽泛的标签选择器）
- desc: 该内容块的中文简短描述（≤15字）

## 选择规则

以内容块为粒度，找出与功能需求相关的页面区域：

**尽可能多地标记可能对实现功能有帮助的元素，宁可多选不要遗漏**

1. **功能区块**：价格区、信息卡、操作栏、筛选面板等——与需求相关的完整功能区域
2. **交互区块**：按钮组、表单区域、导航区等——用户需要操作的完整交互区域
3. **数据区块**：列表/表格的整体容器、详情信息区等——需要读取数据的完整区域
4. **状态区块**：加载提示、空状态、弹窗容器等——可能需要判断或操控的状态区域

## 注意事项

- **以块为粒度，不要拆碎**：如果一个区域内包含多个相关的小元素（如价格区里的总价、单价、标签），只返回这个区域的容器即可，不要逐个列出子元素。后续脚本可以通过容器找到子元素
- **不要返回嵌套的选择器**：如果两个块是祖先-后代关系，只保留最外层的那个
- **不要返回过大的容器**：禁止返回 body、html、#app、.wrapper 等覆盖整页的根级容器，它们对定位没有任何帮助。选择器应该能将范围缩小到页面上的一个具体区域
- **不要过于细碎**：不要返回单个 span、单个 label 等原子级元素，应该返回包含它们的合理父容器
- selector 必须在HTML中能唯一定位到目标元素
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