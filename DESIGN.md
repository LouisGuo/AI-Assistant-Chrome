# 脚本管理页面设计文档

## 一、概述

基于 [userscripts](/Users/guoluqiang/Downloads/userscripts-main) 参考项目的脚本管理页面设计，为 Prompt Monkey 扩展新增独立的全页脚本管理界面。用户选择本地磁盘上的文件夹作为脚本来源，所有脚本的增删改查均基于本地文件系统操作。

### 核心决策

| 项 | 方案 |
|---|---|
| 数据来源 | 本地磁盘文件夹（File System Access API） |
| 页面形式 | 独立全页（Plasmo options 页面） |
| UI 风格 | 与参考项目一致（Split-Pane IDE 布局 + CSS 变量系统） |
| 脚本同步 | chrome.storage.local（10MB 以内） |
| 旧远程 API | 移除管理相关调用，AI 生成功能保留 |

### 暂不修改的文件

以下文件暂不动，后续用户自行调整：

- `src/contents/script-loader.ts`
- `src/components/AssistantPanel/index.tsx`
- `src/components/ScriptLibrary/index.tsx`

---

## 二、File System Access API 交互流程

```
用户打开管理页
  → 检查 IndexedDB 是否有已保存的 directoryHandle
  → 如果有：调用 requestPermission({ mode: 'readwrite' })
    → 如果已授权：直接使用该 handle
    → 如果未授权：显示"点击授权"按钮（toast 提示，需用户手势）
  → 如果没有：显示欢迎页面 + "选择脚本文件夹"按钮
    → 调用 showDirectoryPicker({ mode: 'readwrite' })
    → 用户选择文件夹后，将 handle 存入 IndexedDB
  → 枚举文件夹中所有 .user.js / .user.css 文件
  → 解析每个文件的 metadata（@name, @description, @match, @downloadURL 等）
  → 渲染侧边栏列表
```

### 关键点

- 权限在标签页关闭后重置为 `"prompt"`，需在用户手势后调用 `requestPermission()`
- `showDirectoryPicker()` 需要用户手势，不能自动触发
- `directoryHandle` 可序列化存入 IndexedDB，跨会话复用
- 不需要任何 manifest 权限，纯 Web Platform API
- `chrome-extension://` 上下文是安全上下文，File System Access API 可用

---

## 三、文件结构

```
extension/src/
├── options/                              # 新增：独立脚本管理页
│   ├── index.tsx                         # Plasmo options 入口
│   ├── App.tsx                           # 根组件（Split-Pane 布局 + 初始化屏幕）
│   ├── App.css                          # 全局样式 + CSS 变量体系
│   ├── store.ts                          # React Context + useReducer 状态管理
│   ├── filesystem.ts                     # File System Access API 封装
│   ├── us-parser.ts                      # UserScript metadata 解析器
│   ├── utils.ts                          # formatDate、sortBy 等工具函数
│   └── components/
│       ├── Sidebar/
│       │   ├── Sidebar.tsx                # 侧边栏容器（头部 + 列表 + 底部计数）
│       │   ├── Sidebar.css
│       │   ├── SidebarItem.tsx            # 脚本列表项（Tag + 名称 + Toggle + 描述）
│       │   ├── SidebarFilter.tsx          # 搜索输入 + 排序下拉
│       │   └── Dropdown.tsx              # 下拉菜单组件
│       ├── Editor/
│       │   ├── Editor.tsx                # 编辑器容器（头部 + 代码区 + 底部操作栏）
│       │   ├── Editor.css
│       │   ├── CodeMirror.tsx            # CodeMirror 5 封装
│       │   └── codemirror.css            # CodeMirror 主题样式
│       ├── Settings/
│       │   ├── Settings.tsx              # 设置模态框
│       │   └── Settings.css
│       ├── ModalWrapper.tsx              # 模态框封装
│       ├── Notification.tsx              # Toast 通知组件
│       ├── Tag.tsx                        # 类型标签（JS/CSS）
│       ├── Toggle.tsx                     # 开关组件
│       ├── IconButton.tsx                 # 图标按钮组件
│       └── Loader.tsx                     # 加载动画组件
├── ... (现有文件不变)
```

---

## 四、核心模块设计

### 4.1 filesystem.ts — File System Access API 封装

```typescript
interface FileSystemAPI {
  // 选择文件夹（用户手势触发）
  selectDirectory(): Promise<FileSystemDirectoryHandle>

  // 从 IndexedDB 加载已保存的 handle
  loadSavedHandle(): Promise<FileSystemDirectoryHandle | null>

  // 请求权限（用户手势后调用）
  requestPermission(handle: FileSystemDirectoryHandle): Promise<boolean>

  // 枚举目录中所有脚本文件
  listScripts(handle: FileSystemDirectoryHandle): Promise<ScriptItem[]>

  // 读取单个脚本文件内容
  readScript(handle: FileSystemDirectoryHandle, filename: string): Promise<string>

  // 写入脚本文件（保存/更新）
  writeScript(handle: FileSystemDirectoryHandle, filename: string, content: string): Promise<void>

  // 删除脚本文件
  deleteScript(handle: FileSystemDirectoryHandle, filename: string): Promise<void>

  // 创建新脚本文件
  createScript(handle: FileSystemDirectoryHandle, filename: string, content: string): Promise<void>

  // 将 handle 持久化到 IndexedDB
  saveHandleToIDB(handle: FileSystemDirectoryHandle): Promise<void>
}
```

#### IndexedDB 存储 Handle 的实现

```typescript
const DB_NAME = 'PromptMonkeyFS'
const STORE_NAME = 'handles'
const HANDLE_KEY = 'directoryHandle'

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function saveHandleToIDB(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openIDB()
  const tx = db.transaction(STORE_NAME, 'readwrite')
  tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY)
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

async function loadSavedHandle(): Promise<FileSystemDirectoryHandle | null> {
  const db = await openIDB()
  const tx = db.transaction(STORE_NAME, 'readonly')
  const request = tx.objectStore(STORE_NAME).get(HANDLE_KEY)
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result || null)
    request.onerror = () => reject(request.error)
  })
}
```

#### 权限请求

```typescript
async function requestPermission(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<boolean> {
  const options = { mode }
  // 先查询当前权限状态
  if ((await handle.queryPermission(options)) === 'granted') {
    return true
  }
  // 需要用户手势才能请求权限
  if ((await handle.requestPermission(options)) === 'granted') {
    return true
  }
  return false
}
```

#### 枚举脚本文件

```typescript
async function listScripts(dirHandle: FileSystemDirectoryHandle): Promise<ScriptItem[]> {
  const items: ScriptItem[] = []
  for await (const [name, handle] of dirHandle.entries()) {
    if (handle.kind === 'file' && (name.endsWith('.user.js') || name.endsWith('.user.css'))) {
      const file = await handle.getFile()
      const content = await file.text()
      const metadata = parseUserScriptMetadata(content)
      items.push({
        filename: name,
        name: metadata.name || name.replace(/\.(user\.)?(js|css)$/, ''),
        description: metadata.description || '',
        type: name.endsWith('.css') ? 'css' : 'js',
        disabled: metadata.disabled || false,
        active: false,       // UI 状态
        visible: true,        // UI 状态
        temp: false,          // 新建临时标记
        lastModified: file.lastModified,
        content,
        canUpdate: !!metadata.downloadURL,
        remote: metadata.downloadURL || null,
        match: metadata.match || [],
      })
    }
  }
  return items
}
```

### 4.2 us-parser.ts — UserScript Metadata 解析器

```typescript
export interface ScriptMetadata {
  name: string
  description: string
  namespace: string
  version: string
  match: string[]
  include: string[]
  exclude: string[]
  downloadURL: string
  disabled: boolean     // @disabled 标记
}

export function parseUserScriptMetadata(content: string): ScriptMetadata {
  const metadata: ScriptMetadata = {
    name: '',
    description: '',
    namespace: '',
    version: '',
    match: [],
    include: [],
    exclude: [],
    downloadURL: '',
    disabled: false,
  }

  const blockMatch = content.match(/\/\/\s*==UserScript==\s*[\s\S]*?\/\/\s*==\/UserScript==/)
  if (!blockMatch) return metadata

  const block = blockMatch[0]
  const lines = block.split('\n')

  for (const line of lines) {
    const m = line.match(/\/\/\s*@(\w+)\s+(.+)/)
    if (!m) continue
    const key = m[1].trim()
    const value = m[2].trim()

    switch (key) {
      case 'name':        metadata.name = value; break
      case 'description': metadata.description = value; break
      case 'namespace':   metadata.namespace = value; break
      case 'version':     metadata.version = value; break
      case 'match':       metadata.match.push(value); break
      case 'include':     metadata.include.push(value); break
      case 'exclude':     metadata.exclude.push(value); break
      case 'downloadURL': metadata.downloadURL = value; break
      case 'disabled':    metadata.disabled = value.toLowerCase() !== 'false'; break
    }
  }

  return metadata
}

export function generateUserScriptMetadata(metadata: Partial<ScriptMetadata>, type: 'js' | 'css'): string {
  const lines: string[] = []
  if (type === 'js') {
    lines.push('// ==UserScript==')
  } else {
    lines.push('/* ==UserStyle== */')
  }

  if (metadata.name)        lines.push(`// @name        ${metadata.name}`)
  if (metadata.namespace)   lines.push(`// @namespace   ${metadata.namespace}`)
  if (metadata.version)    lines.push(`// @version     ${metadata.version}`)
  if (metadata.description) lines.push(`// @description ${metadata.description}`)
  if (metadata.match) {
    for (const m of metadata.match) {
      lines.push(`// @match       ${m}`)
    }
  }
  if (metadata.include) {
    for (const i of metadata.include) {
      lines.push(`// @include     ${i}`)
    }
  }
  if (metadata.exclude) {
    for (const e of metadata.exclude) {
      lines.push(`// @exclude     ${e}`)
    }
  }
  if (metadata.downloadURL) lines.push(`// @downloadURL ${metadata.downloadURL}`)
  if (metadata.disabled)    lines.push(`// @disabled    true`)

  if (type === 'js') {
    lines.push('// ==/UserScript==')
  } else {
    lines.push('/* ==/UserStyle== */')
  }

  return lines.join('\n')
}
```

### 4.3 store.ts — 状态管理

```typescript
import { createContext, useContext, useReducer, ReactNode } from 'react'

export interface ScriptItem {
  filename: string           // 文件名（含扩展名）
  name: string               // @name 解析值
  description: string        // @description 解析值
  type: 'js' | 'css'        // 从扩展名解析
  disabled: boolean          // @disabled 标记
  active: boolean             // UI 选中状态
  visible: boolean            // 搜索过滤后是否可见
  temp: boolean               // 新建临时项（未保存到磁盘）
  lastModified: number        // 文件 lastModified 时间戳
  content: string             // 文件完整内容
  canUpdate: boolean          // 是否有 @downloadURL
  remote: string | null       // 远程下载 URL
  match: string[]             // @match 模式列表
}

export type SortOrder = 'nameAsc' | 'nameDesc' | 'lastModifiedAsc' | 'lastModifiedDesc'

export interface Settings {
  editor_list_sort: SortOrder
  editor_list_descriptions: boolean
  editor_autoCloseBrackets: boolean
  editor_autoHint: boolean
  editor_javascriptLint: boolean
  editor_showWhitespace: boolean
  editor_tabSize: number
  theme_mode: 'light' | 'dark' | 'auto'
}

export type StateFlag = 'init' | 'init-error' | 'items-loading' | 'saving' | 'fetching' | 'ready' | 'settings'

export interface Notification {
  id: string
  message: string
  type: 'info' | 'warn' | 'error'
  createdAt: number
}

export interface AppState {
  dirHandle: FileSystemDirectoryHandle | null
  items: ScriptItem[]
  settings: Settings
  stateFlags: Set<StateFlag>
  notifications: Notification[]
}

type Action =
  | { type: 'SET_DIR_HANDLE'; handle: FileSystemDirectoryHandle }
  | { type: 'SET_ITEMS'; items: ScriptItem[] }
  | { type: 'UPDATE_ITEM'; index: number; item: Partial<ScriptItem> }
  | { type: 'REMOVE_ITEM'; index: number }
  | { type: 'ADD_ITEM'; item: ScriptItem }
  | { type: 'SET_STATE_FLAG'; flag: StateFlag; add: boolean }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<Settings> }
  | { type: 'ADD_NOTIFICATION'; notification: Notification }
  | { type: 'REMOVE_NOTIFICATION'; id: string }
  | { type: 'RESET' }

const defaultSettings: Settings = {
  editor_list_sort: 'nameAsc',
  editor_list_descriptions: true,
  editor_autoCloseBrackets: true,
  editor_autoHint: true,
  editor_javascriptLint: true,
  editor_showWhitespace: false,
  editor_tabSize: 2,
  theme_mode: 'auto',
}

const initialState: AppState = {
  dirHandle: null,
  items: [],
  settings: defaultSettings,
  stateFlags: new Set(['init']),
  notifications: [],
}

function appReducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_DIR_HANDLE':
      return { ...state, dirHandle: action.handle }
    case 'SET_ITEMS':
      return { ...state, items: action.items }
    case 'UPDATE_ITEM': {
      const items = [...state.items]
      items[action.index] = { ...items[action.index], ...action.item }
      return { ...state, items }
    }
    case 'REMOVE_ITEM': {
      const items = state.items.filter((_, i) => i !== action.index)
      return { ...state, items }
    }
    case 'ADD_ITEM':
      return { ...state, items: [action.item, ...state.items] }
    case 'SET_STATE_FLAG': {
      const flags = new Set(state.stateFlags)
      if (action.add) flags.add(action.flag)
      else flags.delete(action.flag)
      return { ...state, stateFlags: flags }
    }
    case 'UPDATE_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.settings } }
    case 'ADD_NOTIFICATION':
      return { ...state, notifications: [...state.notifications, action.notification] }
    case 'REMOVE_NOTIFICATION':
      return { ...state, notifications: state.notifications.filter(n => n.id !== action.id) }
    case 'RESET':
      return initialState
    default:
      return state
  }
}

// React Context
const AppContext = createContext<{
  state: AppState
  dispatch: React.Dispatch<Action>
} | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialState)
  return (
    <AppContext.Provider value={{ state, dispatch }}>
      {children}
    </AppContext.Provider>
  )
}

export function useAppState() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useAppState must be used within AppProvider')
  return context
}
```

### 4.4 utils.ts — 工具函数

```typescript
export function formatDate(timestamp: number): string {
  const date = new Date(timestamp)
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export type SortOrder = 'nameAsc' | 'nameDesc' | 'lastModifiedAsc' | 'lastModifiedDesc'

export function sortBy(items: ScriptItem[], order: SortOrder): ScriptItem[] {
  const sorted = [...items]
  switch (order) {
    case 'nameAsc':
      return sorted.sort((a, b) => a.name.localeCompare(b.name))
    case 'nameDesc':
      return sorted.sort((a, b) => b.name.localeCompare(a.name))
    case 'lastModifiedAsc':
      return sorted.sort((a, b) => a.lastModified - b.lastModified)
    case 'lastModifiedDesc':
      return sorted.sort((a, b) => b.lastModified - a.lastModified)
    default:
      return sorted
  }
}

export function uniqueId(): string {
  return Math.random().toString(36).substring(2, 8)
}

export function escapeHtml(str: string): string {
  const div = document.createElement('div')
  div.textContent = str
  return div.innerHTML
}

export function downloadToFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function truncate(str: string, maxLen: number): string {
  if (!str) return ''
  if (str.length <= maxLen) return str
  return str.substring(0, maxLen).trim() + '...'
}

export const newScriptDefault = (
  description: string,
  name: string,
  type: 'js' | 'css'
): string => {
  const matchLine = '// @match       *://*/*'
  if (type === 'js') {
    return [
      '// ==UserScript==',
      `// @name        ${name}`,
      `// @description ${description}`,
      matchLine,
      '// ==/UserScript==',
      '',
      'console.log("Hello from ' + name + '")',
    ].join('\n')
  } else {
    return [
      '/* ==UserStyle== */',
      `// @name        ${name}`,
      `// @description ${description}`,
      matchLine,
      '/* ==/UserStyle== */',
      '',
    ].join('\n')
  }
}
```

---

## 五、组件设计

### 5.1 App.tsx — Split-Pane 主布局

完全对标参考项目 `App.svelte` 的布局结构：

```
┌──────────────────────────────────────────────────────┐
│ ← Sidebar          │ █ Splitter █ │         Editor          │
│    (可拖拽宽度)     │              │                         │
│                    │              │                         │
│ ┌──────────────┐  │              │ ┌─────────────────────┐│
│ │█ Toggle  ☰   │  │              │ │[JS] script-name     ││
│ │🔍 filter  ⚙️ +│  │              │ │Last modified: ...    ││
│ ├──────────────┤  │              │ │[🔄] [⬇] [🗑]         ││
│ │ [JS] name1 ● │  │              │ └─────────────────────┘│
│ │  description  │  │              │ ┌─────────────────────┐│
│ ├──────────────┤  │              │ │                     ││
│ │ [JS] name2 ○ │  │              │ │   CodeMirror 5      ││
│ │  description  │  │              │ │   编辑区              ││
│ ├──────────────┤  │              │ │                     ││
│ │ [JS] name3 ● │  │              │ │                     ││
│ │  description  │  │              │ └─────────────────────┘│
│ └──────────────┘  │              │     [Discard]  [Save]  │
│ 3 Items            │              │                         │
└──────────────────────────────────────────────────────┘
```

#### 初始化/欢迎屏幕

当没有保存的 `directoryHandle` 时，显示欢迎屏幕：

```
┌──────────────────────────────────────────────────────┐
│                                                      │
│              🐒 Prompt Monkey                        │
│                                                      │
│        选择一个本地文件夹来管理你的脚本              │
│                                                      │
│          [ 📂 选择脚本文件夹 ]                       │
│                                                      │
│        文件夹中的 .user.js / .user.css 文件          │
│        将自动出现在脚本列表中                         │
│                                                      │
└──────────────────────────────────────────────────────┘
```

当有保存的 handle 但权限失效时：

```
┌──────────────────────────────────────────────────────┐
│              🐒 Prompt Monkey                        │
│                                                      │
│        需要重新授权访问脚本文件夹                     │
│                                                      │
│          [ 🔓 重新授权 ]                              │
│                                                      │
│          选择其他文件夹                                │
│                                                      │
└──────────────────────────────────────────────────────┘
```

### 5.2 Sidebar 组件

#### Sidebar.tsx

```
┌─────────────────────┐
│ [☰] [🔍 filter][▼] [⚙️] [+▼] │   ← 头部
├─────────────────────┤
│ [JS] script-name  [●] │   ← SidebarItem（激活背景高亮）
│   description text     │
├─────────────────────┤
│ [JS] another      [○] │   ← SidebarItem（禁用时降低透明度）
│   another description  │
├─────────────────────┤
│ ...                   │
├─────────────────────┤
│ 3 Items               │   ← 底部计数（滚动时淡入淡出）
└─────────────────────┘
```

- 头部：折叠按钮 + 搜索/排序 + 设置按钮 + 新建下拉
- 列表：可滚动，支持键盘导航
- 底部：项目计数，滚动时透明度变化

#### SidebarItem.tsx

```
┌───────────────────────────────────┐
│ [JS]  脚本名称            [●on]  │   ← Tag + 名称 + Toggle
│  description truncated to 120   │   ← 描述文字
└───────────────────────────────────┘
```

- **Tag**: 类型标签，JS 为黄色边框文字，CSS 为绿色边框文字
- **Toggle**: 开关组件，启用/禁用脚本（修改 `@disabled` metadata）
- **描述**: 截断到 120 字符，超过时显示 tooltip
- **点击行为**: 选中脚本在编辑器中打开
- **激活状态**: `--color-script-highlighted` 背景色
- **禁用状态**: 文字和标签降低透明度 `opacity: 0.65`

#### SidebarFilter.tsx

```
┌──────────────────────────┐
│ 🔍 search...      [▼sort] │
└──────────────────────────┘
```

- 搜索输入框：按文件名过滤
- 排序下拉：名称升降序、修改时间升降序
- 清除按钮：输入内容后显示

#### Dropdown.tsx

```
┌──────────┐
│ ▶ New JS   │
│ ▶ New CSS  │
└──────────┘
```

- 点击按钮展开/收起
- 支持图标 + 文字

### 5.3 Editor 组件

#### Editor.tsx

```
┌──────────────────────────────────────┐
│ [☰] │ [JS] script-name                │   ← 编辑器头部
│     │ Last modified: May 16, 2026     │
│     │ [🔄 Update] [⬇ Download] [🗑 Trash]│
├──────────────────────────────────────┤
│                                      │
│  // ==UserScript==                    │
│  // @name ...                         │   ← CodeMirror 编辑区
│  // ==/UserScript==                   │
│  console.log(...)                     │
│                                      │
├──────────────────────────────────────┤
│                   [Discard]  [Save]    │   ← 底部操作栏（毛玻璃效果）
└──────────────────────────────────────┘
```

- **头部**: 类型 Tag + 脚本名 + 状态信息（最后修改时间/远程获取提示/临时文件提示/保存中/更新中）
- **操作按钮**: 更新（检查远程更新）、下载、删除
- **编辑区**: CodeMirror 5，支持 JS/CSS 语法高亮
- **底部**: 丢弃修改 / 保存按钮，保存时调用 `writeScript()` 写入文件

#### CodeMirror.tsx

功能对标参考项目：

- JS/CSS 语法高亮模式切换
- 行号、括号匹配、自动关闭括号
- 代码折叠
- 搜索/替换（Cmd+F / Cmd+S）
- 脏状态检测（sessionCode vs savedCode）
- 自动补全提示
- JS Lint 检查（可选）
- 元数据 linter（验证 @name, @match 等必填字段）

#### EditorSearch.tsx（集成在 CodeMirror 内）

- 搜索栏：输入框 + 匹配计数 + 上/下导航
- 替换：替换/全部替换按钮

### 5.4 Settings 模态框

```
┌──────────────────────────────┐
│ ✕                            │   ← 关闭按钮
│                              │
│ ═══ Editor ═════════════     │   ← 分组标题
│                              │
│ Sort order        [select ▼]│   ← 设置行
│ List sort method              │
│                              │
│ Show descriptions    [●]     │   ← Toggle 设置
│ Display script descriptions  │
│                              │
│ Auto-close brackets  [●]     │
│ Close brackets automatically │
│                              │
│ ... 更多编辑器设置 ...        │
│                              │
│ ═══ General ═════════════    │
│                              │
│ Script folder  [📂 /path...] │   ← 脚本文件夹路径（只读 + 更换按钮）
│ Local directory for scripts  │
│                              │
│ Theme mode        [select ▼] │
│ light / dark / auto          │
│                              │
│ ═══ Tools ═════════════      │
│                              │
│ [Export Settings] [Import Settings]│
│ [Reset All Settings]         │
│                              │
│ ═══ About ═════════════      │
│ Prompt Monkey v1.0           │
│ [GitHub] | [Docs]            │
└──────────────────────────────┘
```

设置项完整列表：

| 组 | 设置项 | 类型 | 默认值 |
|---|--------|------|--------|
| 编辑器 | 脚本列表排序方式 | select | 名称升序 |
| 编辑器 | 显示脚本描述 | toggle | 开 |
| 编辑器 | 自动关闭括号 | toggle | 开 |
| 编辑器 | 代码提示 | toggle | 开 |
| 编辑器 | JS 语法检查 | toggle | 开 |
| 编辑器 | 显示空白字符 | toggle | 关 |
| 编辑器 | Tab 大小 | select | 2 |
| 通用 | 脚本文件夹 | 只读路径 + 更换按钮 | — |
| 通用 | 主题模式 | select | auto |
| 工具 | 导出设置 / 导入设置 / 重置 | 按钮 | — |

### 5.5 共享组件

#### Tag.tsx

```
┌─────┐   ┌──────┐   ┌─────┐
│ JS  │   │ CSS  │   │ REQ │    ← 边框 + 文字标签
└─────┘   └──────┘   └─────┘
  黄色       绿色       紫色
```

- 尺寸：`min-width: 2rem; max-height: 1rem; font-size: 0.563rem`
- 边框颜色：JS=黄色，CSS=绿色
- 文字大写

#### Toggle.tsx

```
○─────────  ●─────────
  off           on
```

- iOS 风格开关
- 关闭时轨道灰色，圆点在左
- 开启时轨道蓝色，圆点在右
- 过渡动画 175ms

#### Notification.tsx

```
┌──────────────────────────────────┐
│ [i]  脚本已保存成功            ✕ │   ← info 通知（蓝色图标）
└──────────────────────────────────┘
```

- 自动消失（5秒）
- 底部居中固定定位
- 支持 info / warn / error 三种类型
- 进度条动画

#### ModalWrapper.tsx

- 全屏半透明遮罩 + 毛玻璃效果
- 内容卡片 `width: 35rem; max-height: calc(100svh - 5rem)`
- 可滚动内容区

#### Loader.tsx

- CSS 动画旋转图标
- 居中显示 + "Loading..." 文字

---

## 六、CSS 变量体系（对标参考项目）

### 6.1 全局变量

```css
:root {
  color-scheme: light dark;

  /* 布局 */
  --border-radius: 0.188rem;
  --font-family: -apple-system, "Helvetica Neue", "Helvetica", sans-serif;
  --letter-spacing-default: -0.029rem;
  --letter-spacing-large: -0.031rem;
  --letter-spacing-medium: -0.018rem;
  --letter-spacing-small: -0.008rem;
  --opacity-disabled: 0.3;

  /* 排版 */
  --text-default: 1rem/1.5rem var(--font-family);
  --text-large: 1.25rem/1.5rem var(--font-family);
  --text-medium: 0.875rem/1.313rem var(--font-family);
  --text-small: 0.719rem/1rem var(--font-family);

  /* 背景色 */
  --color-bg-primary: light-dark(#fafafa, #323639);
  --color-bg-secondary: light-dark(#f1f1f1, #2f3337);
  --color-bg-theme: light-dark(#fff, #1d2023);
  --color-script-highlighted: light-dark(#e2ebf3, #364049);

  /* 语义色 */
  --color-black: light-dark(#333, #1d2023);
  --color-white: light-dark(#fff, #fff);
  --color-blue: light-dark(#317eff, #74b1eb);
  --color-green: light-dark(#2bb239, #60f36c);
  --color-red: #ff453a;
  --color-yellow: light-dark(#b8722c, #e4f360);
  --color-grey: light-dark(rgb(51 51 51 / 0.15), rgb(255 255 255 / 0.15));

  /* 文字色 */
  --text-color-primary: light-dark(rgb(51 51 51), rgb(255 255 255));
  --text-color-secondary: light-dark(rgb(51 51 51 / 0.65), rgb(255 255 255 / 0.65));
  --text-color-disabled: light-dark(rgb(51 51 51 / 0.35), rgb(255 255 255 / 0.4));

  /* 边框与阴影 */
  --border-color: light-dark(var(--color-grey), var(--color-black));
  --box-shadow: 0 0.5rem 1rem 0 light-dark(rgb(0 0 0 / 0.15), rgb(0 0 0 / 0.25));

  /* 按钮 */
  --button-color: light-dark(var(--color-white), var(--color-black));

  /* 编辑器 */
  --editor-font: monaco, monospace;
  --editor-font-size: 14px;
  --editor-line-height: 24px;

  --editor-active-line: var(--color-bg-secondary);
  --editor-error: var(--color-red);
  --editor-non-matching-bracket: var(--editor-error);
  --editor-selected-bg: rgb(116 178 235 / 0.35);
  --editor-matched-highlight: rgb(116 178 235 / 0.2);
  --editor-search-highlight: rgb(255 166 0 / 0.3);
  --editor-blurred-background: light-dark(rgb(255 255 255 / 0.65), rgb(50 54 57 / 0.65));

  /* 编辑器语法高亮 */
  --editor-invisible: light-dark(rgb(51 51 51 / 0.15), rgb(255 255 255 / 0.15));
  --editor-number: light-dark(var(--color-green), #77e26a);
  --editor-comment: light-dark(var(--text-color-disabled), rgb(255 255 255 / 0.35));
  --editor-def: light-dark(#b86d17, #efc371);
  --editor-default: light-dark(#777, #cdcfd1);
  --editor-keyword: light-dark(#3a68ff, #96c3ed);
  --editor-atom: light-dark(#00adad, #59ebf5);
  --editor-operator: #8c99a7;
  --editor-property: light-dark(#ff453a, #e86c8a);
  --editor-string: light-dark(var(--editor-atom), #f5eea2);
  --editor-string-2: light-dark(#a34fe6, #cdabff);
  --editor-cursor: light-dark(#7e7e7f, #e3e7eb);
  --editor-matching-bracket-color: light-dark(var(--text-color-primary), #fff);
  --editor-matching-bracket-border: light-dark(#ff00ea, var(--editor-number));
}
```

### 6.2 重置样式

```css
*, *::before, *::after { box-sizing: border-box; }
body, p { margin: 0; }
ul { list-style: none; margin: 0; padding: 0; }
button, input, select, textarea { font-family: inherit; font-size: 100%; line-height: inherit; margin: 0; }
button { border: none; cursor: pointer; padding: 0; user-select: none; }
button:disabled { opacity: var(--opacity-disabled); pointer-events: none; }
a, .link { background: none; color: var(--color-blue); cursor: pointer; text-decoration: underline; }
.truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

html {
  font-size: 100%;
  height: 100vh;
  height: 100svh;
  overflow: hidden;
  overscroll-behavior: none;
}

body {
  background-color: var(--color-bg-primary);
  color: var(--text-color-primary);
  font: var(--text-default);
  height: 100%;
  text-rendering: optimizelegibility;
  -webkit-font-smoothing: antialiased;
}

#app { display: flex; flex-direction: column; height: 100%; }
```

### 6.3 关键组件样式

侧边栏：

```css
.sidebar {
  background-color: var(--color-bg-secondary);
  border-right: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  width: var(--sidebar-width);
  min-width: var(--sidebar-min-width);
  position: relative;
}

.sidebar__header {
  align-items: center;
  display: flex;
  flex-shrink: 0;
  padding: 1rem;
  gap: 0.5rem;
}

.sidebar__body {
  background-color: inherit;
  border-top: 1px solid var(--border-color);
  flex-basis: 100%;
  overflow-y: auto;
  position: relative;
}

.sidebar__count {
  backdrop-filter: blur(3px);
  background: var(--editor-blurred-background);
  border-radius: var(--border-radius);
  bottom: 0.25rem;
  color: var(--text-color-secondary);
  font: var(--text-small);
  left: 0.25rem;
  padding: 0.25rem;
  position: absolute;
  z-index: 2;
}
```

脚本项：

```css
.item {
  background-color: var(--color-bg-secondary);
  border-bottom: 1px solid var(--border-color);
  cursor: pointer;
  padding: 1rem 1rem calc(1rem - 1px);
}
.item:hover { background-color: var(--color-bg-primary); }
.item.active { background-color: var(--color-script-highlighted); cursor: default; }

.item__header { align-items: center; display: flex; }
.item__title { flex: 1 0 0; font-weight: 500; letter-spacing: var(--letter-spacing-default); padding-right: 0.25rem; }
.item__description { color: var(--text-color-secondary); font: var(--text-small); }

.disabled .item__title,
.disabled .item__tag,
.disabled .item__description { opacity: 0.65; }
```

编辑器：

```css
.editor {
  background-color: var(--color-bg-primary);
  display: flex;
  flex-direction: column;
  flex-grow: 1;
  overflow: hidden;
  position: relative;
}

.editor__header {
  align-items: center;
  display: flex;
  flex-shrink: 0;
  padding: 1rem;
  gap: 1rem;
}

.editor__footer {
  background: var(--editor-blurred-background);
  backdrop-filter: blur(3px);
  border-radius: var(--border-radius);
  bottom: 0.25rem;
  right: 0.25rem;
  padding: 0.5rem 1rem;
  position: absolute;
  z-index: 2;
}

.editor__footer button {
  background-color: transparent;
  color: var(--text-color-primary);
  font: var(--text-medium);
  font-weight: bold;
}
.editor__footer button:nth-child(2) { color: var(--color-blue); margin-left: 2rem; }
```

分割条：

```css
.splitter {
  --splitter-width: 6px;
  background-color: transparent;
  cursor: col-resize;
  position: fixed;
  width: var(--splitter-width);
  height: 100svh;
  z-index: 21;
  transition: background-color 0.2s ease-in-out;
}
.splitter:hover, .splitter.dragging { background-color: var(--color-blue); }
```

---

## 七、数据流

### 7.1 主数据流（管理页本地文件）

```
用户打开管理页 (options.html)
  → App.tsx onMount:
    → filesystem.loadSavedHandle()
    → 如果有 handle:
      → filesystem.requestPermission(handle)
      → 如果授权成功:
        → 设置 stateFlags: 'items-loading'
        → filesystem.listScripts(handle)
        → 解析每个脚本的 metadata
        → 设置 items 状态
        → 移除 stateFlags: 'items-loading'
        → 设置 stateFlags: 'ready'
      → 如果授权失败:
        → 显示"重新授权"界面
    → 如果没有 handle:
      → 显示欢迎界面 + "选择文件夹"按钮

用户选择文件夹
  → filesystem.selectDirectory()
  → filesystem.saveHandleToIDB(handle)
  → 后续同上：枚举文件 → 渲染列表

用户点击脚本项
  → filesystem.readScript(handle, filename)
  → 在编辑器中打开内容

编辑脚本 → 点击保存
  → filesystem.writeScript(handle, filename, content)
  → 更新 items 状态
  → 显示通知 "脚本已保存"

Toggle 禁用/启用
  → 修改 content 中的 @disabled metadata
  → filesystem.writeScript() 写回文件
  → 更新 items 状态

新建脚本
  → 创建 temp 临时项（内存中）
  → 在编辑器中打开
  → 用户编辑后点保存
  → filesystem.createScript() 创建文件

删除脚本
  → 确认对话框
  → filesystem.deleteScript()
  → 更新 items 状态
  → 显示通知

检查更新
  → 读取 @downloadURL
  → fetch 远程内容
  → 对比本地内容
  → 如果有更新：提示用户覆盖
```

### 7.2 权限管理流程

```
页面加载
  → 从 IndexedDB 加载 handle
  → handle.queryPermission({ mode: 'readwrite' })
    → 'granted': 直接使用
    → 'prompt': 需要用户手势后调用 handle.requestPermission()
      → 在 UI 上显示"授权"按钮
      → 用户点击 → handle.requestPermission({ mode: 'readwrite' })
        → 'granted': 继续
        → 'denied': 提示用户更换文件夹
    → 'denied': 提示用户重新选择文件夹
```

---

## 八、依赖新增

```bash
cd extension
npm install codemirror @types/codemirror
```

CodeMirror 5 运行时插件按需引入：

```javascript
import 'codemirror/mode/javascript/javascript'
import 'codemirror/mode/css/css'
import 'codemirror/addon/edit/closebrackets'
import 'codemirror/addon/edit/matchbrackets'
import 'codemirror/addon/fold/foldcode'
import 'codemirror/addon/fold/foldgutter'
import 'codemirror/addon/fold/brace-fold'
import 'codemirror/addon/search/search'
import 'codemirror/addon/search/searchcursor'
import 'codemirror/addon/dialog/dialog'
import 'codemirror/addon/hint/show-hint'
import 'codemirror/addon/hint/javascript-hint'
import 'codemirror/addon/lint/lint'
import 'codemirror/addon/selection/active-line'
```

---

## 九、与内容脚本的桥接（后续实施）

> 注意：以下内容不在当前实施范围内，记录供后续参考。

### 9.1 脚本同步机制

管理页保存脚本后 → 将脚本列表写入 `chrome.storage.local` → 通过 `chrome.runtime.sendMessage` 广播通知 → 内容脚本 `script-loader.ts` 从 `chrome.storage.local` 读取脚本列表。

### 9.2 script-loader.ts 改写方向

```typescript
// 从 chrome.storage.local 读取脚本列表（替代远程 API）
const scripts = await chrome.storage.local.get('scripts')
// 匹配 @match → 执行脚本
// 不再需要 fetchScriptList / fetchScriptContent
```

### 9.3 AssistantPanel 改写方向

- 移除 ScriptLibrary 组件（由管理页取代）
- 添加"管理脚本"按钮，通过 `chrome.tabs.create({ url: chrome.runtime.getURL('options.html') })` 打开管理页
- 保留 AI 生成功能中的 `saveScriptToServer`（AI 功能独立于脚本管理）

### 9.4 server-api.ts 改写方向

- 移除 `fetchScriptList` 和 `fetchScriptContent`（脚本列表从本地文件获取）
- 保留 `saveScriptToServer`（AI 会话保存功能仍需远程 API）

---

## 十、实施步骤

1. 安装 CodeMirror 5 依赖（`npm install codemirror @types/codemirror`）
2. 创建 `src/options/` 目录结构
3. 实现 `filesystem.ts` — File System Access API 封装
4. 实现 `us-parser.ts` — UserScript metadata 解析器
5. 实现 `utils.ts` — 工具函数
6. 实现 `store.ts` — 状态管理（React Context + useReducer）
7. 实现共享组件（Tag、Toggle、IconButton、Loader、Notification、ModalWrapper、Dropdown）
8. 实现 Sidebar 组件群（Sidebar、SidebarItem、SidebarFilter）
9. 实现 Editor 组件群（Editor、CodeMirror、搜索栏）
10. 实现 Settings 模态框
11. 实现 `App.tsx` — Split-Pane 主布局 + 初始化/欢迎屏幕
12. 实现 `App.css` — 完整 CSS 变量体系 + 全局样式
13. 实现 `index.tsx` — Plasmo options 入口
14. 测试完整流程

---

## 十一、版本历史

| 版本 | 日期 | 说明 |
|------|------|------|
| v1.0 | 2026-05-17 | 初始设计文档，本地文件系统方案 |