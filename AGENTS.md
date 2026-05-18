# AGENTS.md

## 项目概述

Prompt Monkey — 基于 [Plasmo](https://docs.plasmo.com/) v0.90 构建的 Chrome 扩展（Manifest V3），使用 React 18 + TypeScript 5.8。通过 AI 生成兼容 Tampermonkey 的用户脚本，内置基于 File System Access API 的本地脚本管理器。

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
  background/          # Service Worker — 网络监听、导航监听、角标、脚本执行
  contents/            # 注入页面的内容脚本
    ai-assistant.tsx   # React 浮动面板（主 UI）
    script-loader.ts   # 自动匹配并执行本地脚本
  components/          # React UI 组件（AssistantPanel、ElementPicker、NetworkMonitor 等）
  options/             # 选项页 — 完整的脚本管理器，集成 CodeMirror 编辑器
  services/            # AI API（SSE 流式）、消息 RPC、存储封装
  utils/               # File System Access、匹配模式、选择器、缓存
  types/               # 共享 TypeScript 类型定义
  prompts/             # AI 提示词模板（系统提示词 + 用户消息构建）
  styles/              # CSS 文件，通过 Plasmo 的 data-text: 前缀导入
  constants/           # 编译时从环境变量注入的配置
```

## 关键架构要点

- **`network-monitor.js`**（位于 `public/sandbox/`）通过 `chrome.scripting.executeScript` 注入到**主世界（MAIN world）**而非隔离世界，用于拦截 `fetch`/`XMLHttpRequest`。由 background 的 `script-executor.ts` 负责注入。
- **Content ↔ Background 消息通信**同时使用 `@plasmohq/messaging`（类型安全 RPC）和原生 `chrome.runtime.onMessage`。Background 消息处理器位于 `background/messages/`（11 个文件）。
- **路径别名**：`@/*` → `src/*`（在 `tsconfig.json` 中配置）。
- **Content Script 中的 CSS** 必须使用 Plasmo 的 `data-text:` 导入语法（参见 `contents/ai-assistant.tsx`）。
- **无测试、无 Lint 配置、无 CI**。TypeScript 开启了 `strict: true`，但仅通过编辑器 / `tsc --noEmit` 检查。
- **File System Access API** 需要 Chrome 119+。目录句柄持久化在 IndexedDB 中。
- 构建产物输出到 `extension/build/chrome-mv3-dev/`（开发）和 `extension/build/chrome-mv3-prod/`（生产）。

## 开发环境搭建

1. `cd extension && npm install`
2. 将 `.env.example` 复制为 `.env.development` 并填入服务端凭证
3. `npm run dev`
4. 在 `chrome://extensions/` 中加载 `extension/build/chrome-mv3-dev/` 作为未打包的扩展
