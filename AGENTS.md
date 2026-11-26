# AGENTS.md

## 项目概述

提示猴 — 基于 [Plasmo](https://docs.plasmo.com/) v0.90 构建的 Chrome 扩展（Manifest V3），使用 React 18 + TypeScript 5.8。通过 AI 生成兼容 Tampermonkey 的用户脚本，内置基于 File System Access API 的本地脚本管理器。

## 常用命令

所有命令在 `extension/` 目录下执行：

```bash
npm run dev       # plasmo dev — 热更新开发构建
npm run build     # plasmo build + 构建后处理脚本
npm run package   # plasmo package（打包为 zip）
```

## 关键：构建后处理脚本

`npm run build` 实际执行 `plasmo build && node scripts/post-build.js`。后处理脚本会：

1. 将 `public/sandbox/network-monitor.js` 复制到每个 `build/chrome-mv3-*/sandbox/` 目录
2. 在 `manifest.json` 的 `web_accessible_resources` 中注册该文件

如果跳过此步骤，主世界的 Fetch/XHR 拦截会静默失效。

## 环境变量

Plasmo 在构建时将 `PLASMO_PUBLIC_*` 变量编译到 `src/constants/config.ts` 中：

| 变量 | 用途 |
|---|---|
| `PLASMO_PUBLIC_SERVER_URL` | OpenCode AI 后端地址 |
| `PLASMO_PUBLIC_SERVER_USER` | Basic Auth 用户名 |
| `PLASMO_PUBLIC_SERVER_PASS` | Basic Auth 密码 |
| `PLASMO_PUBLIC_NGROK_SKIP_WARNING` | 跳过 ngrok 浏览器警告（默认 `true`） |

将 `.env.example` 复制为 `.env.development` / `.env.production`。只有带 `PLASMO_PUBLIC_` 前缀的变量在运行时可见。

## 架构

```
extension/src/
  background/            # Service Worker — 网络监听、导航监听、角标、脚本执行、LLM fetch 桥
    messages/            # 12 个 plasmo messaging 消息处理器
    llm-fetch-bridge.ts  # 通过 chrome.runtime.connect 端口转发 LLM fetch 流
  contents/              # 注入页面的内容脚本
    ai-assistant.tsx     # React 浮动面板（主 UI）
    script-loader.ts     # 自动匹配并执行本地脚本
  components/            # React UI 组件
    AssistantPanel/      # 普通模式浮窗（OpenCode 后端）
    AgentPanel/          # AI 高级模式浮窗（opencode terminal 风格）
      AskUserCard/ HistoryDrawer/ InitialView/ InputBar/
      MarkdownRenderer/ MessageBlock/ StatusBar/ TerminalView/
      ToolCallCard/ types.ts useAgentSettings.ts
    ElementPicker/       # DOM 元素详情面板
    NetworkMonitor/      # 网络请求监控 + 页面存储预览
    RefTag/              # 引用标签、历史标签页
    ScriptLibrary/       # 面板内脚本库
  hooks/                 # 自定义 React Hooks (8 个)
    useDraggable.ts      # 面板拖拽
    useElementIndexer.ts # Agent 工具的元素编号覆盖层
    useElementPicker.ts  # DOM 元素选取模式
    useNetworkMonitor.ts # 网络监控注入与数据收集
    usePacedValue.ts     # 流式文本打字机效果
    useRefMarkers.ts     # 引用元素浮动标记
    useScriptActions.ts  # AI 生成、运行、保存、修改、下载脚本
    useAgentSettings.ts  # Agent 模式配置状态管理
  options/               # 选项页 — 脚本管理器 + CodeMirror 编辑器 + Settings
  services/              # 服务层
    ai-api.ts            # OpenCode AI API（创建会话 → SSE 流式接收）
    network-buffer.ts    # 全局网络请求缓冲区单例
    message.ts           # Content ↔ Background 类型安全消息通信
    message-hooks.ts     # chrome.runtime.onMessage 的 React Hook 封装
    server-api.ts        # 服务端脚本列表 / 内容获取
    storage.ts           # chrome.storage.local 脚本库 CRUD
  agent/                 # AI 高级模式（Agent Mode）
    providers/           # LLMProvider 抽象（OpenAI 兼容实现、Anthropic/Gemini stub）
      types.ts           # 统一接口定义（chat/ping/listModels）、StreamChunk 类型
      openai.ts          # OpenAI 兼容 provider（OpenCode Go/GPT/DeepSeek/Kimi/SiliconFlow/智谱/vLLM 等，含模型发现）
      anthropic.ts       # Anthropic stub
      gemini.ts          # Gemini stub
      transport.ts       # 统一流式 HTTP 传输（direct fetch / background 端口转发）
      index.ts           # Provider 工厂 createProvider()
    tools/               # 通用工具基础设施（types / registry）
    agent-mode/          # Agent 模式专属封装
      presets.ts         # runAgentMode() 配置入口
      system-prompt.ts   # Agent 系统提示词
      tools/             # 11 个 Agent 工具（含快照缓存）
    loop.ts              # 通用中性化 ReAct 循环（未来普通模式可复用）
    session.ts           # 纯数据 AgentSession
    token-budget.ts      # token 估算与压缩
    history.ts           # chrome.storage.local 会话持久化
  storage/               # 敏感配置存储（API Key 经 XOR+base64 混淆写入 chrome.storage.local）
  utils/                 # 工具函数 (16 个)
    dom-walker.ts        # DOM 遍历器 — 交互元素编号索引（page_snapshot 工具核心）
    script-fs.ts         # File System Access API 封装
    element-meta.ts      # DOM 元素元数据提取
    highlight.ts         # highlight.js 导入封装
    html-cleaner.ts      # HTML 清洁（减小 LLM 上下文体积）
    json-parser.ts       # JSON 解析辅助
    session-history.ts   # Agent 会话历史管理
  types/                 # 共享 TypeScript 类型 (5 个)
  prompts/               # 提示词模板 (8 个)
    dom-explore.ts       # DOM 探索提示词
    html-inspire.ts      # HTML 灵感提示词
  styles/                # CSS 文件，通过 Plasmo 的 data-text: 前缀导入 (7 个)
  constants/             # 编译时从环境变量注入的配置
```

## 关键架构要点

- **`network-monitor.js`**（位于 `public/sandbox/`）通过 `chrome.scripting.executeScript` 注入到**主世界（MAIN world）**而非隔离世界，用于拦截 `fetch`/`XMLHttpRequest`。由 background 的 `script-executor.ts` 负责注入。
- **Content ↔ Background 消息通信**同时使用 `@plasmohq/messaging`（类型安全 RPC）和原生 `chrome.runtime.onMessage`。Background 消息处理器位于 `background/messages/`。
- **LLM fetch 长连接桥**：`background/llm-fetch-bridge.ts` 通过 `chrome.runtime.onConnect` 监听 `llm-fetch` 端口，把 fetch body 以 base64 chunk 流回 content。仅在用户切到 `agent_transport: 'background'` 时使用；默认 `direct` 由 content/options 端直接 fetch。
- **路径别名**：`@/*` → `src/*`（在 `tsconfig.json` 中配置）。
- **Content Script 中的 CSS** 必须使用 Plasmo 的 `data-text:` 导入语法（参见 `contents/ai-assistant.tsx`）。
- **`network-buffer.ts`**：全局单例存储最近 200 条网络请求，供 Agent Mode 的 `list_network_requests` 工具查询。
- **`dom-walker.ts`**：遍历页面 DOM 树，为可交互元素编号生成形如 `[42] button "登录"` 的索引，是 `page_snapshot` 工具的核心实现。通过 `ua-id` 属性标记已索引元素。
- **新增依赖**：`marked`（Markdown → HTML 渲染）、`dompurify`（HTML 安全净化）、`highlight.js`（ToolCallCard 代码高亮）。
- **无测试、无 Lint 配置、无 CI**。TypeScript 开启了 `strict: true`，但仅通过编辑器 / `tsc --noEmit` 检查。
- **File System Access API** 需要 Chrome 119+。目录句柄持久化在 IndexedDB 中。
- 构建产物输出到 `extension/build/chrome-mv3-dev/`（开发）和 `extension/build/chrome-mv3-prod/`（生产）。

## AI 高级模式（Agent Mode）

浏览器端 ReAct Agent，**不依赖 OpenCode 后端**。用户在选项页"AI 高级模式"配置自己的 OpenAI 兼容供应商即可使用。

入口：AssistantPanel 顶栏「高级模式」按钮 → 打开 AgentPanel（opencode terminal 风格浮窗）。

设计要点：

- **LLM Provider 抽象**：`agent/providers/types.ts` 定义统一接口（流式 `chat()` + `ping()` + 可选 `listModels()`），目前仅实现 OpenAI 兼容（`openai.ts`，覆盖 OpenCode Go/GPT/DeepSeek/Kimi/SiliconFlow/智谱兼容/自托管 vLLM 等）。`anthropic.ts` / `gemini.ts` 留 stub。
- **OpenCode Go**：Settings 内置官方端点 `https://opencode.ai/inference/go/openai/v1`，选择后自动切换 `background` 传输；模型目录走 `https://opencode.ai/inference/go/v1/models`，对话请求携带稳定的 `x-opencode-session`。OpenAI 兼容端点的模型列表在 Settings 自动加载，以 `datalist` 提供下拉选择并保留手动输入。
- **传输模式**：默认 `direct`（content script 直接 fetch，零延迟、不受 worker 30s 回收影响）。`background` 经端口转发（origin 干净，但长流可能被 worker 回收切断）。两种模式在 Settings 暴露开关。
- **工具集**（`agent/agent-mode/tools/`）：page_snapshot / query_element / read_text（支持分页）/ grep_in_page（页面文本搜索）/ list_network_requests / get_storage（**只读，默认免批**），click_element / fill_input / run_script（**写，必批**），ask_user / save_userscript（**控制工具**）。
- **审批 UX**：写工具在 ToolCallCard 内**原地** Approve/Reject，不弹模态框。
- **终止规则**：通过 `agent/loop.ts` 的 `terminalTools` 参数决定（Agent 模式传 `['save_userscript']`），loop 不硬编码工具名。
- **AgentLoop 中性化**：`agent/loop.ts` / `agent/session.ts` / `agent/providers/*` 全部为通用底座，未来普通模式可复用（最小调用 `runAgentLoop({ session, provider, ctx, signal })` 即降级为单轮无工具对话）。Agent 模式专属配置封装在 `agent/agent-mode/presets.ts` 的 `runAgentMode()`。
- **API Key 存储**：仅写入 `chrome.storage.local`（经 `storage/secure.ts` 的 base64 + XOR 混淆，**非真正加密**），明确告知用户。`localStorage` 中的 Settings 持久化前自动 sanitize 剥离 apiKey。
- **历史会话**：`agent/history.ts` 维护 chrome.storage.local 中的 `pm_agent_history`，AgentPanel 左侧抽屉可恢复任意历史会话继续对话（最多 50 条 / 1.5MB）。
- **DOM 工具运行环境**：page_snapshot / query_element / read_text（支持分页）/ grep_in_page（页面文本搜索）/ click_element / fill_input 直接在内容脚本隔离世界操作共享 DOM；run_script 通过 `background/script-executor.ts` 的 `evaluateInMainWorld()` 在主世界 AsyncFunction 中执行并回传 JSON。
- **快照索引缓存**：`agent/agent-mode/tools/snapshot-cache.ts` 模块级 Map，记录最近一次 page_snapshot 的 `[N] → Element` 映射，让 click/query/read 等工具能直接按编号操作。每次新的 page_snapshot 会覆盖。

## 开发环境搭建

1. `cd extension && npm install`
2. 将 `.env.example` 复制为 `.env.development` 并填入服务端凭证
3. `npm run dev`
4. 在 `chrome://extensions/` 中加载 `extension/build/chrome-mv3-dev/` 作为未打包的扩展
