# Plasmo 重构方案：Prompt Monkey Chrome Extension

## 一、现有代码分析

### 当前文件结构

```
extension/
├── manifest.json           (42行) - Manifest V3 配置
├── background.js           (283行) - Service Worker
├── content_script_loader.js (218行) - 自动脚本加载器
├── content_ai_assistant.js  (3627行) - 核心UI+逻辑（巨型单文件）
├── network_monitor.js      (239行) - MAIN world 网络拦截
└── icons
```

### 核心问题

1. **content_ai_assistant.js 是3627行的巨型单文件**，包含：
   - CSS 样式（~700行内联）
   - HTML 模板（~100行字符串拼接）
   - 元素选取器（elementPicker）
   - 网络监听（startNetworkMonitoring + 请求对话框）
   - 存储预览对话框
   - 脚本生成/运行/保存逻辑
   - AI API 调用（SSE 流式）
   - 历史记录管理
   - 引用管理（DOM引用、网络引用）
   - 脚本库管理
   - 拖拽功能
   - 通知系统
   - 工具函数

2. **代码重复**：`parseMatchPatterns`、`matchUrl`、`shouldRunScript`、`executeInMainWorld` 在多个文件中重复定义

3. **无类型安全**：纯 JavaScript，无 TypeScript

4. **无模块化**：所有功能在一个 IIFE 中，无法独立测试

5. **样式硬编码**：所有 CSS 以内联字符串形式存在，无法复用和维护

6. **配置散落**：服务器地址、认证信息硬编码在多处

## 二、Plasmo 新项目结构

```
extension-new/
├── package.json
├── tsconfig.json
├── plasmo.config.ts
├── assets/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── src/
│   ├── background/
│   │   ├── index.ts                  # Service Worker 入口
│   │   ├── message-handlers.ts       # 消息处理分发
│   │   ├── network-listener.ts       # webRequest 监听
│   │   ├── navigation-listener.ts    # 导航事件监听
│   │   ├── badge-manager.ts          # 徽章管理
│   │   └── script-executor.ts        # MAIN world 脚本执行
│   ├── contents/
│   │   ├── ai-assistant.tsx          # AI 助手 Content Script 入口
│   │   └── script-loader.ts          # 自动脚本加载器
│   ├── components/
│   │   ├── AssistantPanel/
│   │   │   ├── index.tsx             # 主面板
│   │   │   ├── Header.tsx            # 面板头部（可拖拽）
│   │   │   ├── InputArea.tsx         # 输入框+引用标签
│   │   │   ├── OutputArea.tsx        # 输出区（代码展示+全屏）
│   │   │   ├── ScriptFile.tsx        # 脚本文件卡片
│   │   │   ├── ActionBar.tsx         # 运行/保存/查看脚本库按钮
│   │   │   └── HistoryTabs.tsx       # 多轮对话历史标签
│   │   ├── ElementPicker/
│   │   │   ├── index.tsx             # DOM 元素选取器
│   │   │   └── ElementPanel.tsx      # 元素详情面板（6个tab）
│   │   ├── NetworkMonitor/
│   │   │   ├── index.tsx             # 网络监听控制
│   │   │   ├── NetworkDialog.tsx     # 网络请求全屏对话框
│   │   │   ├── RequestList.tsx       # 请求列表
│   │   │   ├── RequestDetail.tsx     # 请求详情面板
│   │   │   └── StoragePreview.tsx    # 存储(Cookie/LS/SS)预览
│   │   ├── ScriptLibrary/
│   │   │   ├── index.tsx             # 脚本库列表
│   │   │   └── ScriptItem.tsx        # 单个脚本条目
│   │   ├── RefTag/
│   │   │   ├── index.tsx             # 引用标签组件
│   │   │   └── RefContentDialog.tsx  # 引用内容查看弹窗
│   │   ├── RefNameDialog.tsx         # 网络引用命名对话框
│   │   └── Notification.tsx          # 通知提示组件
│   ├── hooks/
│   │   ├── useDraggable.ts           # 拖拽 hook
│   │   ├── useNetworkMonitor.ts      # 网络监听 hook
│   │   ├── useElementPicker.ts       # 元素选取 hook
│   │   ├── useScriptGeneration.ts    # 脚本生成流程 hook
│   │   ├── useRefManager.ts          # 引用管理 hook
│   │   └── useHistory.ts            # 历史记录 hook
│   ├── services/
│   │   ├── ai-api.ts                 # OpenCode API 调用（SSE 流式）
│   │   ├── server-api.ts             # 服务端文件API（脚本CRUD）
│   │   ├── script-execution.ts       # 脚本执行（MAIN world 注入）
│   │   ├── storage.ts                # chrome.storage 封装
│   │   └── message.ts               # chrome.runtime 消息通信封装
│   ├── utils/
│   │   ├── match-pattern.ts          # @match 模式匹配（去重）
│   │   ├── resource-classify.ts      # 资源类型分类（去重）
│   │   ├── selector.ts               # CSS选择器/XPath 生成
│   │   ├── format.ts                 # 格式化（size、duration）
│   │   ├── escape.ts                 # HTML 转义
│   │   └── dom-helpers.ts            # DOM 操作工具
│   ├── types/
│   │   ├── message.ts                # 消息类型定义
│   │   ├── network.ts                # 网络请求类型
│   │   ├── script.ts                 # 脚本类型
│   │   ├── ref.ts                    # 引用类型
│   │   └── storage.ts               # 存储类型
│   ├── constants/
│   │   └── config.ts                 # 服务器地址、认证等配置
│   └── styles/
│       ├── global.css                # 全局样式
│       ├── panel.css                 # 面板样式
│       ├── network.css               # 网络对话框样式
│       ├── element-picker.css        # 元素选取器样式
│       └── storage.css               # 存储预览样式
├── sandbox/
│   └── network-monitor.ts            # MAIN world 注入脚本（独立编译）
└── README.md
```

## 三、模块职责划分

### 1. Background 层

| 模块 | 职责 | 对应旧代码 |
|------|------|-----------|
| `index.ts` | Service Worker 入口，注册所有监听器 | `background.js` |
| `message-handlers.ts` | 统一消息处理分发 | `background.js:169-283` |
| `network-listener.ts` | webRequest 事件监听 | `background.js:42-118` |
| `navigation-listener.ts` | 导航事件监听 | `background.js:120-140` |
| `badge-manager.ts` | 角标管理 | `background.js:1-3,151-167` |
| `script-executor.ts` | executeInMainWorld + 注入脚本 | `background.js:142-149,180-232` |

### 2. Content Scripts 层

| 模块 | 职责 | 对应旧代码 |
|------|------|-----------|
| `ai-assistant.tsx` | AI 助手面板入口，挂载 React 组件 | `content_ai_assistant.js` |
| `script-loader.ts` | 自动加载匹配脚本 | `content_script_loader.js` |

### 3. Components 层

| 组件 | 职责 | 对应旧代码行数 |
|------|------|---------------|
| `AssistantPanel` | 主面板容器 | 113-854 |
| `ElementPicker` | DOM 选取+详情面板 | 1838-2563 |
| `NetworkMonitor` | 网络监听+请求对话框 | 2567-3431 |
| `ScriptLibrary` | 脚本库列表 | 1683-1836 |
| `RefTag` | 引用标签管理 | 59-111,962-1124 |
| `HistoryTabs` | 多轮对话历史 | 889-960 |

### 4. Services 层

| 服务 | 职责 | 对应旧代码 |
|------|------|-----------|
| `ai-api.ts` | SSE 流式 API 调用 | `3485-3610` |
| `server-api.ts` | 服务端脚本 CRUD | `1537-1566,1683-1836` |
| `script-execution.ts` | 脚本执行封装 | `43-57,1483-1509` |
| `storage.ts` | chrome.storage/localStorage 封装 | `13-37` |
| `message.ts` | 类型安全的消息通信 | 散布各处 |

### 5. Utils 层（去重）

| 工具 | 旧代码位置（重复） |
|------|-------------------|
| `match-pattern.ts` | `content_script_loader.js:28-59` + `content_ai_assistant.js:1650-1681` |
| `resource-classify.ts` | `background.js:4-40` + `network_monitor.js:10-34` |
| `selector.ts` | `content_ai_assistant.js:2038-2113` |

## 四、技术选型

| 技术 | 用途 | 原因 |
|------|------|------|
| **Plasmo** | 扩展框架 | 自动处理 Manifest V3、HMR、构建 |
| **React** | UI 组件 | 组件化拆分，状态管理 |
| **TypeScript** | 类型安全 | 消除运行时类型错误 |
| **CSS Modules** | 样式隔离 | 替代内联字符串样式 |
| **Zustand** | 状态管理 | 轻量级，适合扩展场景 |

## 五、关键设计决策

### 1. 网络监听器（MAIN world 脚本）

Plasmo 的 `sandbox/` 目录用于 MAIN world 注入。`network_monitor.js` 保持为独立脚本，通过 Plasmo 的 `sandbox` 配置编译输出。

### 2. 消息通信类型安全

```typescript
// types/message.ts
type MessageMap = {
  executeInMainWorld: { code: string } => { success: boolean; error?: string }
  injectNetworkMonitor: {} => { success: boolean }
  removeNetworkMonitor: {} => { success: boolean }
  updateBadge: { count: number } => void
  getCookies: {} => { success: boolean; cookies: Cookie[] }
  getPageStorage: { storageType: 'local' | 'session' } => { success: boolean; data: Record<string, string> }
}

// services/message.ts - 类型安全的 sendMessage
export async function sendMessage<K extends keyof MessageMap>(
  type: K, data: MessageMap[K]['request']
): Promise<MessageMap[K]['response']>
```

### 3. 配置集中管理

```typescript
// constants/config.ts
export const SERVER_CONFIG = {
  url: 'https://improve-bath-unmanned.ngrok-free.dev',
  auth: { user: 'oword', pass: '1qaz2wsx@E' },
  headers: { 'ngrok-skip-browser-warning': 'true' }
}
```

### 4. AI 面板挂载方式

Plasmo content script 使用 React，通过 `createRoot` 挂载到 Shadow DOM，天然隔离样式，避免与页面冲突。

### 5. 状态管理

```typescript
// stores/assistant-store.ts (Zustand)
interface AssistantStore {
  isGenerating: boolean
  currentScript: string | null
  sessionId: string | null
  historyItems: HistoryItem[]
  refs: RefData[]
  isFirstGeneration: boolean
  // actions
  generateScript: (prompt: string, refs: RefData[]) => Promise<void>
  runScript: (code: string) => Promise<void>
  addRef: (ref: RefData) => void
  removeRef: (refId: string) => void
  resetGeneration: () => void
}
```

## 六、重构步骤

| 阶段 | 内容 | 预估工作量 |
|------|------|-----------|
| **P1** | 初始化 Plasmo 项目，配置 TypeScript，迁移 manifest | 0.5天 |
| **P2** | 迁移 background 层（拆分6个模块） | 1天 |
| **P3** | 迁移 script-loader content script | 0.5天 |
| **P4** | 搭建组件框架，迁移 AssistantPanel 基础 UI | 1天 |
| **P5** | 迁移 AI API 调用 + 脚本生成/运行逻辑 | 1天 |
| **P6** | 迁移 ElementPicker 组件 | 1天 |
| **P7** | 迁移 NetworkMonitor 组件 | 1.5天 |
| **P8** | 迁移 ScriptLibrary + RefTag + HistoryTabs | 1天 |
| **P9** | 迁移 network_monitor.ts (sandbox) | 0.5天 |
| **P10** | 集成测试 + UI 对比验证 | 1天 |

**总计约 9天**

## 七、重构红线要求

1. **功能完全一致**：新版本必须严格参考 `extension/` 目录下已有插件的功能逻辑，逐行对照迁移，不得捏造不存在的逻辑，不得遗漏已有功能，不得擅自新增功能
2. **UI 样式完全一致**：新版本的所有 UI 样式必须严格参考已有插件中定义的样式（内联样式、CSS 字符串），像素级还原，不得随意发挥或改变样式风格、颜色、间距、字体、动画等
3. **操作方式完全一致**：所有交互操作（3态按钮、双击全屏、ESC关闭、拖拽面板、快捷键等）必须与原版行为完全一致
4. **遇到疑问以原版为准**：如果对某个功能或样式的理解有歧义，以 `extension/` 目录下的原始代码为唯一参考标准，不得凭主观推测实现

## 八、验证标准

1. **UI 一致性**：截图对比，3个截图界面（主面板、网络对话框、DOM选择器）完全还原，样式严格对照原版代码
2. **功能一致性**：严格对照 `extension/` 原始代码逐项验证
   - 点击图标打开/关闭面板
   - 输入需求 → 一键生成 → 流式输出
   - DOM选取 → 6个tab → 引用
   - 网络监听 → 请求列表 → 选中引用
   - 运行/保存/下载脚本
   - 脚本库查看/运行/修改
   - 多轮对话（历史标签）
   - 角标显示脚本数
   - 自动加载脚本
3. **操作方式一致**：3态按钮（选择/监听/停止）、双击全屏、ESC关闭、拖拽面板
