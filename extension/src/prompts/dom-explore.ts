import { findLastJsonArray } from '@/utils/json-parser'

export const DOM_EXPLORE_SYSTEM = `你是一个网页元素分析专家。根据用户的功能需求，从页面可交互元素索引表中找出实现该功能所需的关键元素。

## 输入数据说明

你会收到一个「可交互元素索引表」，每行格式：

[N] role "名称" 附加信息 * (位于: 父级上下文)

字段含义：
- [N]：元素的索引编号（蓝色小标签）。你必须使用这个编号返回结果。
- role：元素的角色，如 button、link、textbox、combobox、heading、list 等
- "名称"：元素的文本或 aria-label。如果没有名称则省略
- 附加信息：
  - →url：链接的目标地址
  - [type=...]：输入框的具体类型（search、checkbox、radio 等）
  - {字段摘要}：表单内包含的字段列表
  - {role1, role2, ...}：功能区域折叠，表示一个区域内有多种不同类型的元素（如搜索栏、面包屑导航、详情面板）。role 列表是该区域内包含的元素类型摘要
  - ...×N：表示有 N 个元素。可能是：
    - 同一区域下的 N 个同类兄弟元素；
    - 或分布在 N 个列表项中的同类元素（如所有商品的标题、价格、图片）。只要 tag 和 role 相同，即使部分列表项结构不完全一致，也会被折叠为同一个索引。选该索引即可代表全部 N 个
  - [value="..."]：输入框/文本域的当前已填内容
  - [disabled]：该元素当前被禁用，不可交互
  - [checked]：复选框或单选框当前处于选中状态
- *：表示该元素可交互（可点击/可输入/可切换）
- (位于: xxx)：该元素所在的页面区域或父级容器，帮助你理解页面结构

## 输出格式

严格返回一个 JSON 数组，不要包含任何其他文字或 markdown 标记。每个元素包含：
- index：索引表中的 [N] 编号（整数）
- desc：该元素的中文简短描述（≤15字），说清楚「这是什么、有什么用」

## 选择标准

按以下优先级选择，最多 10 个，宁精勿滥：

1. **交互元素**：用户需要点击、输入、选择的按钮、输入框、链接、下拉框等（标有 *）
2. **数据元素**：需要读取其文本内容的元素（价格、标题、状态文本等）
3. **功能区域**：被折叠为单一索引的区域（如搜索栏、面包屑导航、详情信息面板），role 为 search/navigation/region/form 等，附加信息中有 {role1, role2, ...} 摘要。这类索引代表区域内全部 N 个子元素
4. **列表容器**：包含重复子项的列表/表格（标有 ...×N），用于遍历操作
5. **地标容器**：search、navigation、form 等区域，帮助定位范围

## 规则

- 只使用索引表中的 [N] 编号，不要使用其他编号
- **功能区域（search/navigation/region/form 等）**：如果需求涉及该区域的功能（如搜索、查看详情），选择该区域索引即可，不需要单独选区域内的子元素
- 不要选择纯布局容器（无名称、无交互、无文本的 generic 节点）
- 如果列表中有 "...×N" 标记，说明有 N 个同类元素，选列表容器或第1项即可
- 优先选择有稳定标识的元素（有 id、有 class、有明确名称）
- 如果两个元素作用相同（如搜索按钮和搜索图标按钮），只选一个
- **不要选择标记 [disabled] 的元素**，它们当前不可交互
- 如果输入框已有 [value="..."] 且你的任务需要修改它，仍然应该选中该输入框
- 考虑功能实现链路：输入 → 触发 → 读取 → 展示，每个环节选 1-2 个关键元素

## 示例

### 示例 1：自动搜索
用户需求：自动在网站上搜索 "Python 教程" 并查看第一个结果。

索引表：
[1] searchbox "搜索关键词" (位于: search "搜索栏")
[2] button "搜索" * (位于: search "搜索栏")
[3] link "Python 教程 - 菜鸟教程" →/python/ (位于: list "搜索结果")
[4] text "Python 教程" (位于: list "搜索结果")
[5] link "Python3 教程" →/python3/ (位于: list "搜索结果")

返回：
[{"index": 1, "desc": "搜索关键词输入框"}, {"index": 2, "desc": "搜索按钮"}, {"index": 3, "desc": "第一个搜索结果链接"}]

### 示例 2：批量抓取商品信息
用户需求：抓取当前页面所有商品的名称和价格。

索引表：
[1] navigation "顶部导航" (位于: banner)
[2] combobox "排序方式" [type=select] * (位于: region "筛选栏")
[3] link "iPhone 16 Pro" →/item/001 (位于: list "商品列表") ...×24
[4] text "¥8,999" (位于: list "商品列表") ...×24
[5] link "加入购物车" * (位于: list "商品列表") ...×24

注意：索引 3、4、5 都是跨 24 个商品列表项折叠的同类元素。即使个别商品缺货导致结构不完全一致，只要大多数列表项在同一位置有同类型元素（如标题、价格），它们就会被折叠。选索引 3 即可代表所有商品名称，选索引 4 即可代表所有商品价格。

返回：
[{"index": 3, "desc": "商品名称链接（24个）"}, {"index": 4, "desc": "商品价格文本（24个）"}]

### 示例 3：查看房源详情信息
用户需求：查看房源的价格、户型和面积信息。

索引表：
[1] search "搜索栏" {combobox, textbox, button} ×3 (位于: banner)
[2] navigation "面包屑导航" {link, link, link, link, link, link} ×6 (位于: navigation)
[3] region "详情信息" {heading, text, text, link, text, text, text, text, text, text, text} ×11 (位于: region "房源详情")
[4] tablist "图片相册" {button, button, button} ×3 (位于: region "房源图片")

注意：索引 3 是一个功能区域折叠，包含了价格、户型、面积、朝向、楼层等 11 个不同类型的元素。选索引 3 即可获取房源的全部核心信息。

返回：
[{"index": 3, "desc": "房源详情信息面板（11项）"}]`

export function buildDomExploreUserMessage(params: {
  userPrompt: string
  pageUrl: string
  pageTitle: string
  interactiveIndex: string
}): string {
  const { userPrompt, pageUrl, pageTitle, interactiveIndex } = params
  const urlInfo = (() => {
    try {
      const u = new URL(pageUrl)
      return u.hostname + u.pathname
    } catch {
      return pageUrl
    }
  })()

  return `## 功能需求
${userPrompt}

## 页面信息
- 地址：${urlInfo}
- 标题：${pageTitle || '(无标题)'}

## 可交互元素索引表
\`\`\`
${interactiveIndex}
\`\`\`

请根据索引表找出实现上述功能所需的关键元素，返回 JSON 数组。只返回 JSON，不要解释。`
}

export function parseDomSuggestions(llmResponse: string): Array<{ index: number; desc: string }> {
  let text = llmResponse.trim()

  const codeBlockRegex = /```(?:json)?\s*([\s\S]*?)```/g
  const codeBlockMatches = [...text.matchAll(codeBlockRegex)]
  if (codeBlockMatches.length > 0) {
    text = codeBlockMatches[codeBlockMatches.length - 1][1].trim()
  }

  let jsonStr = findLastJsonArray(text)

  if (!jsonStr) {
    jsonStr = findLastJsonArray(llmResponse.trim())
  }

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
        typeof item.index === 'number' &&
        typeof item.desc === 'string' &&
        item.desc.length > 0
    )
  } catch {
    return []
  }
}
