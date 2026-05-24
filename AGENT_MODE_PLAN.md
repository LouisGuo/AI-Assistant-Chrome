# AI 高级模式（Agent Mode）实施方案

> 状态：已确认 · 起草日期：2026-05-24 · 末次更新：2026-05-24
>
> 目标：在 Prompt Monkey 现有"自然语言生成 userscript"流程之上，新增一个**纯浏览器端、不依赖后端服务**的 AI Agent 高级模式。用户在 options 中配置自己的大模型供应商 API Key 即可使用，由 AI 自主探索页面、调用工具、多轮编写并最终保存 userscript。UI 借鉴 [opencode](https://opencode.ai) 的 terminal 风格。

---

## 1. 总体目标与边界

### 1.1 要做什么
- 新增一个由 AI 主导的"高级模式"，从 AssistantPanel 顶栏入口进入
- Agent 在浏览器内直接调用用户配置的 LLM（OpenAI 兼容协议优先）
- 通过多轮 ReAct 循环（思考 → 工具调用 → 观察）自主探索页面
- 最终产出 userscript 并保存到用户本地脚本目录
- 提供仿 opencode terminal 的 UI（暗色、等宽字体、消息流式渲染）
- 为将来"完全移除 OpenCode 后端、普通模式也走浏览器端 LLM"预留通用底座

### 1.2 不做什么（首版边界）
- 不实现 MCP、子 Agent、变体（variant）、commands 等高级功能
- 不替换现有"普通模式"——两套流程并存，互不侵扰（但底座为未来迁移预留接口）
- 不实现真正的 API Key 加密（仅 base64 混淆，明确告知用户）
- 不实现 background service worker 的 keep-alive 机制（默认 content script 直发即可）
- **不为 OpenCode 后端做任何兼容**：OpenCode 后端属于即将废弃的旧通道，Provider 接口纯净，仅服务于第三方 LLM

### 1.3 背景：OpenCode 后端的处置

OpenCode 后端（`extension/src/services/ai-api.ts`）作为遗留通道**将在未来彻底移除**。本期方案做出如下取舍：

- ✅ 本期 Agent 模式与 OpenCode 后端**完全平行**，零耦合
- ✅ Provider 抽象**不为 OpenCode 协议做妥协**（OpenCode 把 system+user 拼一条消息的奇葩做法不进入新接口）
- ✅ AgentLoop / Session / Provider 接口**按通用化设计**，未来普通模式迁移时可零成本接入
- ❌ 本期**不动**现有 `callOpenCodeAPI` 及其 4 处调用点
- ❌ 本期**不实现** OpencodeProvider，等普通模式正式迁移时直接删除 `services/ai-api.ts`

---

## 2. 现状盘点（基于代码调研）

### 2.1 现有能力可复用清单
| 能力 | 位置 | Agent 模式如何复用 |
|---|---|---|
| 脚本生成提示词（userscript 规范） | `extension/src/prompts/script-system.ts` | Agent system prompt 借鉴其 userscript 规范 |
| 页面索引表（已就绪未启用） | `extension/src/utils/dom-walker.ts:159-558` | 直接作为 `page_snapshot` 工具底层实现 |
| 元素 metadata | `extension/src/utils/element-meta.ts:4-41` | 作为 `query_element` 工具实现 |
| 选择器生成 | `extension/src/utils/selector.ts` | 工具内部使用 |
| HTML 清洗 | `extension/src/utils/html-cleaner.ts` | 工具内部使用 |
| 网络监听 | `extension/src/hooks/useNetworkMonitor.ts` | buffer 抽到 service 供 `list_network_requests` 工具用 |
| 主世界执行 | `extension/src/background/script-executor.ts` + `messages/executeInMainWorld.ts` | `click_element` / `fill_input` / `run_script` 工具基础 |
| Cookie / Storage 读取 | `messages/getCookies.ts` / `messages/getPageStorage.ts` | `get_storage` 工具 |
| File System Access | `extension/src/utils/script-fs.ts` + `messages/saveLocalScript.ts` | `save_userscript` 工具 |
| Settings 持久化 | `extension/src/options/store.ts:42-166` | 扩展 `agent_*` 字段 |
| Settings UI | `extension/src/options/components/Settings/Settings.tsx` | 新增"AI 高级模式" Section |
| CodeMirror 编辑器 | `extension/src/options/components/Editor/` | Agent 产出脚本一键转入 |
| 浮窗拖拽 | `extension/src/hooks/useDraggable.ts` | AgentPanel 复用 |
| 脚本提取 | `extension/src/utils/script-helpers.ts` | 从 Agent 最终文本中兜底提取（Agent 主流程通过 `save_userscript` 工具，不依赖正则） |

### 2.2 已为本方案预留的空目录
```
extension/src/agent/providers/    # 多模型 Provider 抽象
extension/src/agent/tools/        # Agent 工具集
extension/src/storage/            # 安全存储封装
extension/src/components/AgentPanel/   # Agent UI 容器
extension/src/components/ScriptEditor/ # 内嵌脚本编辑器（本期暂不实现）
```

### 2.3 现有普通模式流程时序（保留不变）
```
用户输入 prompt + refs
  → useScriptActions.handleGenerate
  → buildCreateUserMessage / buildModifyUserMessage
  → callOpenCodeAPI(system, user, sessionId, onChunk)  // SSE，将来移除
  → extractScriptFromContent → currentScript
  → 用户点"保存脚本" → sendSaveLocalScript
```

---

## 3. 核心架构决策

### 3.1 关键决策（已与产品方确认）

| 维度 | 决策 | 备注 |
|---|---|---|
| **首发 Provider** | 仅 OpenAI 兼容（覆盖 GPT / DeepSeek / Kimi / SiliconFlow / 智谱兼容 / 自托管 vLLM 等） | Anthropic / Gemini 留接口 stub |
| **OpenCode 后端** | **不兼容、不接入** Provider 体系 | 接口纯净，等普通模式迁移时直接删除旧通道 |
| **审批策略** | 只读工具免批，写工具必批 | 工具卡片原地 `[Approve]/[Reject]`，不弹模态框 |
| **UI 入口** | AssistantPanel 顶栏 ⚡按钮切换 | 普通模式与 Agent 模式互斥显示 |
| **页面感知** | 可交互元素索引表为主 + 按 [N] 编号查询详情 | 复用 `dom-walker.indexInteractiveElements` |
| **API Key 存储** | `chrome.storage.local` + base64 混淆 | 明确告知用户非真正加密 |
| **首发范围** | P1-P5 全量交付 | 含 save_userscript 闭环 + 历史会话 + token 预算 |
| **AgentLoop 复用性** | 接口中性化，预留普通模式迁移空间 | 本期不实际迁移普通模式 |

### 3.2 LLM fetch 传输路径决策

**最终决策：content script 直连为默认，background 转发为兜底方案。**

理由：
1. Service worker 默认空闲 30s 后被回收，长流式响应（Agent 单轮回答常 10-60s）会被切断
2. Chrome MV3 中 host_permissions 内的域，content script fetch 同样可以跨域（行为：不带页面 cookies，origin 为宿主页面）
3. Background 转发的优势是 origin 永远是 `chrome-extension://<id>`（最干净），代价是需要 port 转发 + keep-alive

**两种 transport 都实现**，Settings 中暴露开关：
- 默认 `direct` —— content script 直发，零延迟、不受 worker 回收影响
- `background` —— 仅在用户遇到极少数 CORS 边角配置时手动切换
- 不实现 keep-alive 机制（用户切到 background 时接受可能的 worker 回收风险）

### 3.3 通用化设计原则（为未来迁移铺路）

为了让 `agent/loop.ts` / `agent/session.ts` / `agent/providers/*` 未来能被普通模式直接复用，本期遵循以下设计原则：

1. **Provider 接口纯净**：只接受标准 `ChatMessage[]` + 可选 `tools[]`，不为任何具体场景做特殊处理
2. **AgentLoop 中性化**：所有"Agent 模式专属"的行为（多步循环、审批、ask_user、token 压缩、终止工具）通过参数与默认值控制，可降级为"无工具单轮对话"
3. **配置与机制分离**：Agent 模式专属的 system prompt、工具集、终止规则、maxSteps 等放在 `agent/agent-mode/` 子目录，loop 自身不假设这些内容
4. **Session 是纯数据**：仅承载 messages / usage / step 计数，UI 状态（pendingApproval、askUserPromise）由调用方通过 callback 传入

### 3.4 工程纪律
- AgentPanel CSS 使用 Plasmo `data-text:` 导入语法（与 `contents/ai-assistant.tsx` 保持一致）
- 复用 `dom-walker` / `element-meta` / `selector` / `html-cleaner` / `script-fs`，不重复造轮子
- apiKey 在 localStorage 持久化时通过 sanitize 函数剔除，只走 `chrome.storage.local`
- 主世界 monitor 脚本沿用已有 tab 标记机制避免重复注入
- 严格遵守 `npm run build` 包含 `scripts/post-build.js` 的构建链路，不破坏 sandbox 注入流程
- 所有 Agent 相关代码集中在新目录，对现有文件改动最小化（仅 AssistantPanel 顶栏 + Settings 扩展）
- **不修改 `services/ai-api.ts`**，避免对普通模式产生副作用

---

## 4. 目录结构

```
extension/src/
├── agent/
│   ├── loop.ts                  # 通用 ReAct 循环（中性化设计）
│   ├── session.ts               # 通用 session 数据结构 + push/pop 方法
│   ├── token-budget.ts          # 通用 token 估算与历史压缩
│   ├── providers/               # 通用 Provider 抽象（仅服务第三方 LLM）
│   │   ├── types.ts             # LLMProvider、ChatMessage、ToolSchema、StreamChunk
│   │   ├── openai.ts            # OpenAI 兼容协议（含 tool calling 流式解析）
│   │   ├── anthropic.ts         # stub，后续扩展
│   │   ├── gemini.ts            # stub，后续扩展
│   │   └── index.ts             # createProvider(settings) 工厂
│   ├── tools/                   # 通用工具基础设施
│   │   ├── types.ts             # Tool 接口、JSONSchema、ToolResult、ToolContext
│   │   └── registry.ts          # 工具注册中心 + 转 OpenAI tools 规范
│   └── agent-mode/              # ← Agent 模式专属配置与工具实现
│       ├── system-prompt.ts     # Agent 系统提示词
│       ├── presets.ts           # 调用 loop 的 Agent 模式预设参数包装
│       └── tools/               # Agent 模式具体工具实现
│           ├── page-snapshot.ts    # 页面索引表（只读，免批）
│           ├── query-element.ts    # 按 [N] 或 selector 查询元素详情（只读，免批）
│           ├── read-text.ts        # 读取 selector 匹配元素的 innerText / outerHTML（只读，免批）
│           ├── list-network.ts     # 列出最近 N 条网络请求（只读，免批）
│           ├── get-storage.ts      # 读取 cookie / localStorage / sessionStorage（只读，免批）
│           ├── click-element.ts    # 模拟点击（写操作，必批）
│           ├── fill-input.ts       # 填写输入框 + dispatchEvent（写操作，必批）
│           ├── run-script.ts       # 主世界临时执行 JS（写操作，必批）
│           ├── ask-user.ts         # 反问用户，暂停循环等待回答（控制工具）
│           ├── save-userscript.ts  # 保存脚本到本地（写操作，必批，终止工具）
│           └── index.ts            # 导出 Agent 模式工具集合
├── storage/
│   └── secure.ts                # chrome.storage.local + base64 混淆封装
├── services/
│   └── network-buffer.ts        # 从 useNetworkMonitor 抽出的全局 buffer
├── components/
│   ├── AgentPanel/
│   │   ├── index.tsx            # 容器：连接 session/loop，渲染 TerminalView + InputBar + StatusBar
│   │   ├── TerminalView.tsx     # 滚动消息流
│   │   ├── MessageBlock.tsx     # 单条消息（user / assistant / tool_call / tool_result / ask_user）
│   │   ├── ToolCallCard.tsx     # 工具调用折叠卡 + 原地 Approve/Reject 按钮
│   │   ├── InputBar.tsx         # 多行输入（Enter 发送 / Shift+Enter 换行 / esc abort）
│   │   ├── ProviderPicker.tsx   # 仿 "Build · Claude Opus 4.5 · OpenCode" 三段式
│   │   ├── StatusBar.tsx        # 底部状态栏（~/host/path · ⊙ N tools · cost · vX.Y.Z）
│   │   ├── HistoryDrawer.tsx    # 历史会话切换
│   │   └── AgentPanel.css       # 等宽字体 + 暗色 terminal 配色
│   └── AssistantPanel/
│       └── index.tsx            # 仅修改：顶栏加 ⚡按钮，挂载/卸载 AgentPanel
└── background/
    └── messages/
        └── llmFetch.ts          # 兜底：background 转发 LLM fetch（port 流式回传）
```

### 目录分层说明

| 层级 | 复用性 | 说明 |
|---|---|---|
| `agent/loop.ts`、`session.ts`、`token-budget.ts` | 🟢 通用 | 不绑定任何具体场景，未来普通模式可直接 import |
| `agent/providers/*` | 🟢 通用 | 纯 LLM 协议适配，不为任何调用方做特殊处理 |
| `agent/tools/{types,registry}.ts` | 🟢 通用 | 工具基础设施，普通模式有需要也可复用 |
| `agent/agent-mode/*` | 🔴 专属 | Agent 模式专属的 system prompt、工具实现、预设参数 |
| `components/AgentPanel/*` | 🔴 专属 | Agent 模式 UI |
| `storage/secure.ts` | 🟢 通用 | 任何敏感配置都可用 |
| `services/network-buffer.ts` | 🟢 通用 | 现有 hook 抽出来，可被任意模块订阅 |

---

## 5. 核心模块详细设计

### 5.1 Provider 抽象（`agent/providers/types.ts`）

```ts
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: ToolCallSpec[]      // assistant 消息携带
  tool_call_id?: string            // tool 消息携带
  name?: string                    // tool 消息携带
}

export interface ToolSchema {
  name: string
  description: string
  parameters: JSONSchema           // JSON Schema Draft-07
}

export interface ToolCallSpec {
  id: string
  type: 'function'
  function: { name: string; arguments: string }  // arguments 为 JSON string
}

export type StreamChunk =
  | { type: 'text'; delta: string }
  | { type: 'tool_call_start'; id: string; name: string }
  | { type: 'tool_call_args'; id: string; argsDelta: string }
  | { type: 'tool_call_end'; id: string }
  | { type: 'usage'; promptTokens: number; completionTokens: number }
  | { type: 'done'; finishReason: 'stop' | 'tool_calls' | 'length' | 'error'; error?: string }

export interface ChatRequest {
  messages: ChatMessage[]
  tools?: ToolSchema[]             // 可选，纯对话场景为空
  model: string
  temperature?: number
  stream: true
  signal: AbortSignal
}

export interface LLMProvider {
  id: 'openai' | 'anthropic' | 'gemini' | 'custom'
  chat(req: ChatRequest): AsyncIterable<StreamChunk>
  /** 用于 Settings 的"测试连通性"按钮，发一条 'Hi' 验证 */
  ping(): Promise<{ ok: boolean; message?: string }>
}
```

**设计要点**：
- 接口纯净，**完全不为 OpenCode 协议妥协**
- 接受标准的 `ChatMessage[]`（含 role / content / tool_calls / tool_call_id）
- 输出统一 `StreamChunk` 序列，调用方无需关心底层协议差异
- `tools` 可选 → 纯对话场景也能复用（为普通模式迁移铺路）

### 5.2 OpenAI 兼容实现要点
- 端点：`{baseURL}/chat/completions`，body 含 `stream: true` + `tools` + `tool_choice: 'auto'`
- 解析 SSE：`data: {choices: [{delta: {content, tool_calls}}], usage}` → 拆分成 StreamChunk
- 累积 tool_call：tool_calls 的 `arguments` 是分块流式增量，需按 `index` 累加
- 错误处理：HTTP 非 2xx → yield `{ type: 'done', finishReason: 'error', error }`
- transport 切换：构造时根据 settings 决定调 `fetch` 还是 `chrome.runtime.connect` + `messages/llmFetch.ts`

### 5.3 工具接口（`agent/tools/types.ts`）

```ts
export interface ToolContext {
  tabId: number
  pageUrl: string
  pageTitle: string
  abortSignal: AbortSignal
}

export interface ToolResult {
  ok: boolean
  /** 给 LLM 看的结构化数据（会被 JSON.stringify 后作为 tool message content） */
  data?: unknown
  /** 给用户看的预览（在 ToolCallCard 折叠后显示，如 "Read 45 elements"） */
  preview?: string
  error?: string
}

export interface Tool {
  name: string
  description: string
  parameters: JSONSchema
  /** 默认是否需要用户审批 */
  defaultRequireApproval: boolean
  execute(args: any, ctx: ToolContext): Promise<ToolResult>
}
```

**设计要点**：
- Tool 自身**不持有**"是否终止循环"的语义，终止由 Loop 通过 `terminalTools` 参数决定
- `defaultRequireApproval` 仅是默认值，最终是否要审批由 Loop 综合 `autoApproveSet` 决定
- 工具实现纯函数化，不依赖任何 UI 状态

### 5.4 Agent 模式工具清单（MVP 11 个）

| 工具 | 类型 | 默认审批 | 是否终止 | 复用现有能力 |
|---|---|---|---|---|
| `page_snapshot` | 只读 | 免批 | 否 | `dom-walker.indexInteractiveElements` + `formatIndexedList` |
| `query_element` | 只读 | 免批 | 否 | `getElementMeta` + `getUniqueSelector` |
| `read_text` | 只读 | 免批 | 否 | `sendExecuteInMainWorld` |
| `list_network_requests` | 只读 | 免批 | 否 | `services/network-buffer.ts` |
| `get_storage` | 只读 | 免批 | 否 | `sendGetCookies` / `sendGetPageStorage` |
| `click_element` | 写 | **必批** | 否 | `sendExecuteInMainWorld` |
| `fill_input` | 写 | **必批** | 否 | 主世界 input + dispatchEvent |
| `run_script` | 写 | **必批** | 否 | `sendExecuteInMainWorld` |
| `ask_user` | 控制 | n/a | 否（暂停） | UI 输入卡片 + Promise |
| `save_userscript` | 写 | **必批** | ✅ 是 | `sendSaveLocalScript` |

> "是否终止"由 `agent/agent-mode/presets.ts` 中调用 loop 时传入 `terminalTools: ['save_userscript']` 配置，工具本身不感知。

### 5.5 AgentLoop（`agent/loop.ts`，中性化设计）

```ts
export interface LoopOptions {
  session: AgentSession
  provider: LLMProvider
  tools?: Tool[]                                            // 默认 []
  ctx: ToolContext
  signal: AbortSignal
  maxSteps?: number                                         // 默认 1（纯对话）
  autoApproveSet?: Set<string>                              // 默认空集
  /** 写工具调用前的审批回调；未提供时默认放行 */
  approvalCallback?: (call: ToolCallSpec) => Promise<'approve' | 'reject'>
  /** ask_user 工具被调用时的回调；未提供时该工具返回错误 */
  askUserCallback?: (question: string) => Promise<string>
  /** 调用后立即终止循环的工具名（默认空数组） */
  terminalTools?: string[]
  /** 是否启用 token 预算压缩（默认 false） */
  enableCompression?: boolean
  /** 完成或异常终止前的回调 */
  onFinish?: (reason: 'stop' | 'tool_terminal' | 'step_limit' | 'abort' | 'error') => void
}

export type LoopEvent =
  | { type: 'step_start'; step: number }
  | { type: 'chunk'; chunk: StreamChunk }
  | { type: 'await_approval'; toolCallId: string; name: string; argsBuf: string }
  | { type: 'tool_start'; toolCallId: string; name: string; args: any }
  | { type: 'tool_end'; toolCallId: string; result: ToolResult }
  | { type: 'step_limit'; maxSteps: number }
  | { type: 'saved'; filename: string }     // 仅当 save_userscript 在 terminalTools 中

export async function* runAgentLoop(opts: LoopOptions): AsyncIterable<LoopEvent> {
  const {
    session, provider, ctx, signal,
    tools = [],
    maxSteps = 1,
    autoApproveSet = new Set(),
    approvalCallback,
    askUserCallback,
    terminalTools = [],
    enableCompression = false,
    onFinish,
  } = opts

  while (session.step < maxSteps && !session.finished && !signal.aborted) {
    session.step++
    yield { type: 'step_start', step: session.step }

    const stream = provider.chat({
      messages: session.messages,
      tools: tools.length > 0 ? tools.map(toolToSchema) : undefined,
      model: session.model,
      temperature: session.temperature,
      stream: true,
      signal,
    })

    const pendingCalls = new Map<string, { name: string; argsBuf: string }>()
    let finishReason: string | undefined
    let assistantText = ''

    for await (const chunk of stream) {
      yield { type: 'chunk', chunk }
      // 累积 text / tool_call / usage
      if (chunk.type === 'done') finishReason = chunk.finishReason
    }

    session.pushAssistantMessage({ content: assistantText, toolCalls: [...pendingCalls.values()] })

    // 无 tool_call → assistant 给出 final text，结束
    if (pendingCalls.size === 0) {
      session.finished = true
      onFinish?.('stop')
      return
    }

    // 依次执行 tool_calls
    let shouldTerminate = false
    for (const [id, { name, argsBuf }] of pendingCalls) {
      const tool = tools.find(t => t.name === name)
      if (!tool) {
        session.pushToolMessage(id, name, { ok: false, error: `Unknown tool: ${name}` })
        continue
      }

      // 审批判定
      const requireApproval = tool.defaultRequireApproval && !autoApproveSet.has(name)
      if (requireApproval) {
        yield { type: 'await_approval', toolCallId: id, name, argsBuf }
        const decision = approvalCallback
          ? await approvalCallback({ id, type: 'function', function: { name, arguments: argsBuf } })
          : 'approve'  // 未提供 callback → 默认放行
        if (decision === 'reject') {
          session.pushToolMessage(id, name, { ok: false, error: 'Rejected by user' })
          continue
        }
      }

      let args: any
      try { args = JSON.parse(argsBuf || '{}') } catch { args = {} }

      yield { type: 'tool_start', toolCallId: id, name, args }
      const result = await tool.execute(args, ctx).catch(e => ({ ok: false, error: String(e) }))
      yield { type: 'tool_end', toolCallId: id, result }
      session.pushToolMessage(id, name, result)

      // 终止工具：由调用方通过 terminalTools 配置，loop 自身不硬编码
      if (terminalTools.includes(name) && result.ok) {
        shouldTerminate = true
        if (name === 'save_userscript') {
          yield { type: 'saved', filename: (result.data as any)?.filename }
        }
        break
      }
    }

    if (shouldTerminate) {
      session.finished = true
      onFinish?.('tool_terminal')
      return
    }

    // token 预算检查
    if (enableCompression && session.estimatedTokens > session.tokenBudget) {
      await compressHistory(session, provider)
    }
  }

  if (signal.aborted) {
    onFinish?.('abort')
  } else if (session.step >= maxSteps) {
    yield { type: 'step_limit', maxSteps }
    onFinish?.('step_limit')
  }
}
```

**中性化设计要点**：
- 所有 Agent 专属参数均为可选 + 默认值，最小调用形如 `runAgentLoop({ session, provider, ctx, signal })` 即可降级为"单轮无工具对话"
- 终止工具 `terminalTools` 由调用方决定，loop 不硬编码 `save_userscript`
- 审批/ask_user 回调可不传，loop 行为退化为"默认放行 / ask_user 直接报错"
- token 压缩、ask_user 等 Agent 特性默认关闭

### 5.6 Agent 模式预设包装（`agent/agent-mode/presets.ts`）

```ts
import { runAgentLoop, type LoopOptions } from '../loop'
import { agentModeTools } from './tools'
import { AGENT_SYSTEM_PROMPT } from './system-prompt'

/** Agent 模式的默认参数包装：调用方只需传 provider、session、callbacks 即可 */
export function runAgentMode(opts: {
  session: AgentSession
  provider: LLMProvider
  ctx: ToolContext
  signal: AbortSignal
  approvalCallback: NonNullable<LoopOptions['approvalCallback']>
  askUserCallback: NonNullable<LoopOptions['askUserCallback']>
  autoApproveSet?: Set<string>
  maxSteps?: number                       // 默认 25
  enableCompression?: boolean             // 默认 true
  onFinish?: LoopOptions['onFinish']
}) {
  return runAgentLoop({
    ...opts,
    tools: agentModeTools,
    terminalTools: ['save_userscript'],
    maxSteps: opts.maxSteps ?? 25,
    enableCompression: opts.enableCompression ?? true,
  })
}
```

这样 AgentPanel 直接调 `runAgentMode(...)`，所有 Agent 模式专属配置封装在 `agent-mode/`，而通用 `agent/loop.ts` 不受污染。

### 5.7 Session（`agent/session.ts`）

```ts
export interface SessionUsage {
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

export class AgentSession {
  id: string
  model: string
  temperature: number
  tokenBudget: number
  messages: ChatMessage[]
  usage: SessionUsage
  step: number
  finished: boolean

  constructor(opts: { systemPrompt: string; model: string; temperature: number; tokenBudget: number }) { ... }

  pushUserMessage(text: string): void
  pushAssistantMessage(args: { content: string | null; toolCalls?: ToolCallSpec[] }): void
  pushToolMessage(toolCallId: string, name: string, result: ToolResult): void
  get estimatedTokens(): number  // 简易估算：messages 总字数 / 3
  snapshot(): SessionSnapshot     // 用于持久化
  static restore(snap: SessionSnapshot): AgentSession
}
```

**设计要点**：
- 纯数据 + push 方法，不含 UI 状态、不含 callback
- snapshot/restore 用于 chrome.storage.local 持久化

### 5.8 Settings 扩展（`options/store.ts`）

新增字段（追加到 `Settings` 接口）：
```ts
agent_enabled: boolean                  // 是否在 AssistantPanel 显示入口
agent_provider: 'openai' | 'anthropic' | 'gemini' | 'custom'
agent_transport: 'direct' | 'background'
agent_providers: {
  openai: { baseURL: string; apiKey: string; model: string }
  anthropic: { baseURL: string; apiKey: string; model: string }
  gemini: { baseURL: string; apiKey: string; model: string }
  custom: { baseURL: string; apiKey: string; model: string }
}
agent_max_steps: number                 // 默认 25
agent_temperature: number               // 默认 0.2
agent_auto_approve: string[]            // 用户白名单（在默认免批之外额外免批）
agent_token_budget: number              // 默认 80000
```

**敏感字段处理**：
- `Settings` 通过 `localStorage['pm_options_settings']` 持久化时，调用 `sanitizeSettingsForLocalStorage()` 把 `agent_providers[*].apiKey` 全部置空
- apiKey 单独走 `chrome.storage.local`（key: `pm_agent_keys`），通过 `storage/secure.ts` 封装的 `getSecure(provider)` / `setSecure(provider, key)` 读写
- 读取时合并两者

### 5.9 Settings UI（"AI 高级模式" Section）

字段：
1. **启用高级模式** —— Switch
2. **传输方式** —— `direct` / `background`，默认 direct，附说明文字
3. **当前 Provider** —— Select（OpenAI 兼容 / Anthropic / Gemini / 自定义）
4. **Base URL** —— Input
5. **API Key** —— Input type=password + 显示/隐藏切换
6. **Model** —— Input（带常见模型快捷填充）
7. **测试连通性** —— Button（点击后调用 provider.ping()，显示结果）
8. **最大步数** —— Number input，默认 25
9. **Temperature** —— Slider 0 - 1，默认 0.2
10. **Token 预算** —— Number input，默认 80000
11. **额外免批工具** —— Multi-select（默认免批集合之外，用户可追加 click/fill/run_script 中的某些）

保存时若用户首次启用 → 触发 `chrome.permissions.request({ origins: [baseURL 域名] })`。

### 5.10 AgentPanel UI 规格（仿 opencode terminal）

**配色（暗色）**：
- 面板背景 `#0d0d0d`
- 内容区背景 `#141414`
- 主文本 `#e4e4e7`
- 次文本 `#71717a`
- 蓝色强调（用户消息左侧竖条 + `Build` 字样）`#3b82f6`
- 工具调用前缀色 `#a1a1aa`
- 工具结果前缀（→）色 `#10b981`
- 错误色 `#ef4444`

**字体**：`ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace`

**布局**：
```
┌─────────────────────────────────────────────────┐
│ # 会话标题（首条用户消息前 20 字）  tokens  ($cost) │ ← 顶栏
├─────────────────────────────────────────────────┤
│ ▍ 用户消息（左侧蓝色竖条）                       │
│                                                  │
│ assistant 输出（markdown 渲染）                  │
│                                                  │
│ * page_snapshot                                  │ ← 工具调用（折叠默认）
│ → Indexed 45 interactive elements                │ ← 工具结果预览
│                                                  │
│ * click_element { "index": 12 }                  │
│   [Approve] [Reject]                             │ ← 写工具原地审批
│                                                  │
│ ~ ask_user: "请确认要抓取的列表是否是商品列表？"│ ← ask_user 卡片
│   [输入答案...] [发送]                           │
├─────────────────────────────────────────────────┤
│ ▍▌                                               │ ← 输入框（多行）
│ Build · gpt-4o-mini · OpenAI                     │ ← Provider 标
├─────────────────────────────────────────────────┤
│ ~/example.com/page  ⊙ 3 tools  /status  v1.0.0   │ ← 状态栏
│                          esc interrupt           │
└─────────────────────────────────────────────────┘
```

**关键交互**：
- 面板大小默认 `560×680`，可拖拽（复用 `useDraggable`）
- 工具调用卡片默认折叠，点击展开看到完整 args 与 result
- 写工具的 `[Approve]/[Reject]` 内嵌在卡片内，不阻塞页面
- `ask_user` 卡片直接显示输入框，用户提交后通过 Promise resolve 给 loop
- esc 键触发 abort signal
- 顶栏右侧显示 `tokens / cost`（cost 仅当 provider 提供 usage 时显示）
- 历史会话列表通过左侧抽屉打开

### 5.11 Background fetch 转发兜底（`background/messages/llmFetch.ts`）

```ts
// 不使用 sendToBackground，改用 chrome.runtime.connect 长连接
// content 端：const port = chrome.runtime.connect({ name: 'llm-fetch' })
//             port.postMessage({ url, init })
//             port.onMessage: { type: 'chunk' | 'done' | 'error', ... }
// background 端：chrome.runtime.onConnect 监听 'llm-fetch'
//             fetch(url, init) → 读 body.getReader() → 每个 chunk port.postMessage
// 不实现 keep-alive，长任务下 worker 被回收即失败
```

---

## 6. 分阶段交付计划

### P1 · 配置 & Provider 抽象（基础）
- [ ] `extension/src/storage/secure.ts`
- [ ] `extension/src/options/store.ts` — Settings 扩展 + sanitize
- [ ] `extension/src/agent/providers/types.ts`
- [ ] `extension/src/agent/providers/openai.ts`（含 direct + background 两种 transport）
- [ ] `extension/src/agent/providers/anthropic.ts` / `gemini.ts` — stub
- [ ] `extension/src/agent/providers/index.ts` — createProvider 工厂
- [ ] `extension/src/background/messages/llmFetch.ts` — port 转发
- [ ] `extension/src/options/components/Settings/Settings.tsx` — "AI 高级模式" Section
- [ ] `extension/package.json` 或 `manifest.json` —  `optional_host_permissions`
- [ ] 验证：Settings 中"测试连通性"按钮可成功 ping 通配置的 LLM

### P2 · 工具集 & Agent 循环
- [ ] `extension/src/services/network-buffer.ts` — 从 useNetworkMonitor 抽出
- [ ] `extension/src/agent/tools/types.ts` + `registry.ts`
- [ ] `extension/src/agent/session.ts`（通用）
- [ ] `extension/src/agent/loop.ts`（通用，中性化设计）
- [ ] `extension/src/agent/token-budget.ts`（通用）
- [ ] `extension/src/agent/agent-mode/system-prompt.ts`
- [ ] `extension/src/agent/agent-mode/tools/` — 11 个工具
- [ ] `extension/src/agent/agent-mode/presets.ts` — `runAgentMode` 包装
- [ ] 验证：用 console.log 跑通最小循环（无 UI，仅打印事件）

### P3 · UI（terminal 风格）
- [ ] `extension/src/components/AgentPanel/AgentPanel.css`
- [ ] `MessageBlock.tsx` / `ToolCallCard.tsx` / `TerminalView.tsx`
- [ ] `InputBar.tsx` / `ProviderPicker.tsx` / `StatusBar.tsx`
- [ ] `AgentPanel/index.tsx` — 容器，绑定 session/loop
- [ ] `AssistantPanel/index.tsx` — 顶栏 ⚡按钮 + 切换逻辑
- [ ] 验证：在测试页面上用 Agent 模式问"列出页面所有按钮"，能看到 page_snapshot 调用与结果

### P4 · 闭环 & 持久化
- [ ] `save_userscript` 工具实装：保存成功后展示卡片 + 跳转 options 编辑
- [ ] `extension/src/agent/history.ts` — chrome.storage.local 会话持久化
- [ ] `HistoryDrawer.tsx` — 历史会话切换 UI
- [ ] 验证：完整跑通"打开页面 → Agent 自主探索 → 生成脚本 → 保存"全链路

### P5 · 打磨
- [ ] Token 预算超限自动压缩历史
- [ ] 错误处理：API 错误 / 网络中断 / 工具异常 友好提示 + 重试
- [ ] "将 Agent 产出脚本转入普通模式继续微调"按钮
- [ ] `AGENTS.md` 更新 Agent 模式使用文档
- [ ] 验证：故意触发各种错误，UI 均能正确反馈

---

## 7. 风险与应对

| 风险 | 应对 |
|---|---|
| **CORS / Host 权限**：直连 LLM API 需要扩展申请目标域权限 | `optional_host_permissions: ["<all_urls>"]`，保存 Settings 时 `chrome.permissions.request` |
| **Service Worker 不稳定**：长 SSE 流式 | 默认 content script 直发，避开 worker |
| **Tool calling 协议差异**：OpenAI vs Anthropic | Provider 层抽象，统一 StreamChunk 输出 |
| **Token 成本失控** | maxSteps + token 估算 + UI 显示用量 + esc interrupt |
| **Agent 失控执行 JS** | 写工具默认必批；只读工具默认免批；用户可在 Settings 调整 |
| **API Key 安全** | 仅 chrome.storage.local；UI password 框；导出/同步设置时剔除 |
| **历史长度爆炸** | tokenBudget + 自动压缩（保留 system + 最近 K 轮 + LLM 总结早期） |
| **流式被打断** | abort signal 全链路传递；UI 提示并支持"继续"重试 |
| **同时打开多个 tab** | session 与 tabId 绑定，存储 key 含 tabId |
| **接口中性化设计成本** | Provider / Loop / Session 已按通用接口设计，新增几个可选参数与默认值即可，预估额外成本 < 30 分钟 |

---

## 8. 验收标准

### 8.1 功能验收
- ✅ 用户在 options 中配置 OpenAI 兼容 Provider，能成功"测试连通性"
- ✅ 从 AssistantPanel 顶栏点击 ⚡，进入 AgentPanel（terminal 风格 UI 正确渲染）
- ✅ 输入"帮我把当前页面所有红色按钮变成蓝色"，Agent 能：
  - 调用 page_snapshot 获取页面元素
  - 调用 query_element / read_text 确认目标按钮
  - 生成 userscript 并调用 save_userscript（弹出审批）
  - 用户 Approve 后脚本写入本地目录
- ✅ 普通模式（现有功能）不受任何影响
- ✅ 历史会话可在左侧抽屉查看与切换

### 8.2 工程验收
- ✅ `npm run build` 成功，包含 post-build.js 处理
- ✅ TypeScript `strict: true` 下无报错
- ✅ 现有 `npm run dev` 流程不变
- ✅ 加载到 Chrome 后 manifest 中正确包含 `optional_host_permissions`
- ✅ apiKey 仅出现在 `chrome.storage.local`，不在 `localStorage`
- ✅ `agent/loop.ts` / `agent/session.ts` / `agent/providers/*` 不包含 Agent 模式专属逻辑（terminalTools 等通过参数传入）

### 8.3 体验验收
- ✅ 工具调用卡片折叠/展开流畅，审批按钮原地响应
- ✅ 流式 chunk 渲染无明显卡顿
- ✅ esc 可立即中断 loop
- ✅ Token / cost 实时显示

---

## 9. 待确认事项

无（所有关键决策已确认）。

---

## 10. 未来普通模式迁移路径（参考，本期不实施）

OpenCode 后端将完全移除。届时普通模式按以下方式接入本期建立的通用底座：

1. 普通模式直接调用 `runAgentLoop({ provider, session, ctx, signal })` —— 最小参数，自动降级为"单轮无工具对话"
2. system 消息：现有 `SCRIPT_CREATION_SYSTEM` / `SCRIPT_MODIFY_SYSTEM`
3. user 消息：现有 `buildCreateUserMessage` / `buildModifyUserMessage` 的产物
4. 结束后从 `session.messages` 取最后一条 assistant text，过 `extractScriptFromContent` 提取脚本
5. "调整一下"：复用同一个 session，追加新 user message 后再次调用 `runAgentLoop`
6. 删除 `extension/src/services/ai-api.ts`、删除 `callOpenCodeAPI` 的所有引用点
7. 移除 `SERVER_CONFIG` 相关环境变量与 `constants/config.ts` 中的旧字段
8. （可选）将"灵感按钮"、"脚本总结"等功能一并切换到 Provider

预计迁移改动量：~200 行新增 + 现有 4 处 `callOpenCodeAPI` 调用点替换 + 旧文件删除。

---

## 11. 参考资料

- opencode UI 源码：`/Users/guoluqiang/Downloads/opencode-dev/packages/ui/src`
- opencode 截图：`opencode-home.png` / `opencode-session.png`
- 现有项目说明：`AGENTS.md`
- 项目根：`/Users/guoluqiang/Documents/GitHub/AI-Assistant-Chrome`
