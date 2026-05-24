# AgentPanel AI 文本展示优化方案

> 目标：将 AgentPanel 的 AI 滚动回答 UI 从"裸终端 dump"升级为 opencode 风格的优雅 Markdown 终端。

---

## 一、核心差距分析

对比 opencode UI 源码与当前项目 AgentPanel 代码，差距集中在 **5 个层面**：

### 1. Markdown 渲染缺失（最严重）
- **当前**：`MessageBlock.tsx` 仅用正则匹配 ` ``` ` 代码块，其余全部 plain text 输出。截图里 `**房源基本信息**` 的 `**` 没有被渲染成粗体，ASCII 表格也没有被渲染成 HTML table。
- **opencode**：使用 `marked` + `marked-shiki` + `marked-katex` 完整解析 Markdown，配合 `markdown.css` 做专业的 typography 排版（heading 统一 14px 但带间距、列表缩进、blockquote 左边框、table 边框等）。

### 2. 流式显示动画（Paced Rendering）
- **当前**：文本是整块直接 append 到 DOM，视觉上是"跳变"的，没有书写感。
- **opencode**：`createPacedValue` 每 **24ms** 按**词边界**（空格/标点）逐步 reveal 文字。这样既不卡顿又有"AI 正在书写"的流畅感，且避免逐字符重排的性能问题。

### 3. 智能自动滚动
- **当前**：`TerminalView.tsx` 只是 `scrollTop = scrollHeight`，用户一旦滚动上去就会被打断拉回。
- **opencode**：`createAutoScroll` 有完整的状态机：
  - 用 `ResizeObserver` 在内容变化时**同一帧**锁定底部，避免"跳上去再 catch up"的闪烁
  - 检测用户滚动/选择文本后**暂停跟随**
  - 区分程序滚动和用户滚动，避免误判
  - 支持 `overflow-anchor` 控制

### 4. 代码块体验
- **当前**：代码块只是裸 `<pre>`，无复制按钮、无语法高亮、无圆角边框。
- **opencode**：每个代码块有 hover 才显示的 **Copy 按钮**（带 tooltip）、shiki 语法高亮、精致边框。

### 5. 排版与字体系统
- **当前**：所有文本统一等宽字体 + `pre-wrap`，像个 raw terminal dump。
- **opencode**：Markdown 正文用 **sans-serif**（清晰优雅），代码块用 **monospace**（带语法高亮），有系统的间距规范（段落 12px、heading 24px、列表 8px 等）。

---

## 二、改进计划

按 **4 个阶段**实施，从视觉提升最大到细节打磨：

---

### Phase 1：Markdown 解析 + 排版重置

| 步骤 | 文件 | 说明 |
|------|------|------|
| 1.1 | `package.json` | 新增依赖 `marked` `dompurify` `highlight.js` + `@types/dompurify` |
| 1.2 | 新建 `MarkdownRenderer.tsx` | 用 `marked.parse()` 生成 HTML → `DOMPurify.sanitize()` 消毒 → `dangerouslySetInnerHTML` 渲染；在 `useEffect` 中对 `<pre><code>` 调用 `hljs.highlightElement()`；对 code block 动态插入 Copy 按钮 |
| 1.3 | 修改 `MessageBlock.tsx` | `AssistantMessage` 直接渲染 `<MarkdownRenderer text={item.text} streaming={item.streaming} />`，移除简陋的正则 split |
| 1.4 | 新建 `markdown.css` | 参考 opencode `markdown.css` 的排版系统：heading 14px 统一 + 24px 上间距、paragraph 12px 下间距、列表 disc/decimal + 32px 缩进、blockquote 左边框 + 弱化色、table 边框、inline code 变色、pre 圆角边框 |
| 1.5 | 修改 `ai-assistant.tsx` | `import markdownStyle from "data-text:../styles/markdown.css"` 并追加到 style tag |
| 1.6 | 修改 `agent-panel.css` | 移除旧的 `.agent-msg-assistant pre/code` 样式，避免与 `markdown.css` 冲突 |

**关键细节：**
- DOMPurify 配置：`FORBID_TAGS: ["style"]`，允许 `pre`, `code`, `table`, `a[target="_blank"]` 等
- Copy 按钮：每个 code block 右上角，hover/focus 时才显示，带 tooltip

---

### Phase 2：流式逐词显示（Paced Streaming）

| 步骤 | 文件 | 说明 |
|------|------|------|
| 2.1 | 新建 `usePacedValue.ts` | React Hook，实现 opencode `createPacedValue` 的逐词 reveal：每 **24ms** 按词边界（空格/标点/换行）推进；`streaming=false` 时立即显示全部；文本被截断时立即 sync |
| 2.2 | 修改 `MessageBlock.tsx` | `AssistantMessage` 中 `const paced = usePacedValue(item.text, item.streaming)`，将 `paced` 传给 `MarkdownRenderer`；streaming cursor `▍` 放在组件最外层 |

**关键细节：**
- `marked` 对不完整的 markdown（如未闭合的 `**bold`）会优雅降级为纯文本，等闭合后才渲染为粗体。这与 opencode 行为一致。

---

### Phase 3：智能自动滚动

| 步骤 | 文件 | 说明 |
|------|------|------|
| 3.1 | 重写 `TerminalView.tsx` | 引入完整的 auto-scroll 状态机： |
| | | ① `userScrolled` ref：用户向上滚动/选择文本/Wheel 向上时设为 `true` |
| | | ② `ResizeObserver`：监听内容变化，若 `!userScrolled` 同一帧 `scrollTop = scrollHeight`（避免跳变） |
| | | ③ `onScroll`：计算 `distanceFromBottom`，> 60px 时设 `userScrolled = true`；< threshold 时恢复 `false` |
| | | ④ 程序滚动后 1500ms 内忽略 scroll 事件（避免误判） |
| | | ⑤ `selectionchange`：用户选中文本时暂停跟随 |
| 3.2 | 修改 `agent-panel.css` | `#ai-agent-terminal` 添加 `overflow-anchor: none`（或 dynamic） |

---

### Phase 4：代码块增强 + 细节打磨

| 步骤 | 文件 | 说明 |
|------|------|------|
| 4.1 | `MarkdownRenderer.tsx` | post-processing：DOM mount 后遍历 `pre`，创建 Copy 按钮并绑定 `document.execCommand('copy')` / `navigator.clipboard.writeText` |
| 4.2 | `markdown.css` | Copy 按钮样式：绝对定位 top-right、默认 opacity 0、hover/focus 时 opacity 1、tooltip |
| 4.3 | 字体调整 | `markdown.css` 中 `[data-component="markdown"]` 使用 `system-ui, sans-serif`（正文清晰）；代码块保持 `ui-monospace, Menlo, Consolas`；`#ai-agent-container` 默认字体可保留 monospace |
| 4.4 | 性能优化 | `.agent-msg` 添加 `content-visibility: auto; contain: content;`（长对话性能提升） |

---

## 三、新增/修改文件汇总

| 文件路径 | 操作 |
|----------|------|
| `extension/package.json` | 修改 |
| `extension/src/components/AgentPanel/MarkdownRenderer.tsx` | **新建** |
| `extension/src/hooks/usePacedValue.ts` | **新建** |
| `extension/src/styles/markdown.css` | **新建** |
| `extension/src/components/AgentPanel/MessageBlock.tsx` | 修改 |
| `extension/src/components/AgentPanel/TerminalView.tsx` | 修改 |
| `extension/src/styles/agent-panel.css` | 修改 |
| `extension/src/contents/ai-assistant.tsx` | 修改 |

---

## 四、体积影响估算

| 依赖 | gzip 体积 |
|------|-----------|
| `marked` | ~20KB |
| `dompurify` | ~15KB |
| `highlight.js` (core + common) | ~30KB |
| **总计增加** | **≈ 65KB gzip** |

对 Chrome 扩展而言可接受。

---

## 五、设计决策记录

| # | 决策 | 选择 |
|---|------|------|
| 1 | 是否引入 Markdown 解析依赖 | **是** — 引入 `marked` + `dompurify` |
| 2 | 语法高亮方案 | **`highlight.js`**（比 shiki 轻量，适合扩展） |
| 3 | 改进范围 | **仅 AgentPanel**，不改动普通 AssistantPanel |

---

*文档生成时间：2026-05-24*
