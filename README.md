# Prompt Monkey

Prompt Monkey 是一个面向普通用户的浏览器扩展，用自然语言就能生成 Tampermonkey 用户脚本——无需编程基础。内置本地脚本管理器，支持编辑、保存、自动运行，完全取代 Tampermonkey。

## 功能特性

### AI 脚本生成
- **自然语言生成脚本** — 用中文描述需求，AI 通过 SSE 流式生成完整的 `.user.js` 用户脚本
- **多轮迭代调整** — 基于已有脚本持续对话调整，AI 先总结脚本功能再接受修改指令
- **一键运行** — 生成的脚本可在当前页面即时执行，即时生效

### 上下文引用
- **DOM 元素选取** — 内置元素选择器，可选取页面元素。弹出的详情面板支持查看 outerHTML、innerHTML、文本、属性、定位信息（CSS Selector / XPath），以及基于 html2canvas 的元素截图，支持导航到父元素
- **网络请求监控** — 双层拦截机制：`chrome.webRequest` 捕获页面资源请求 + 注入 MAIN world 的沙盒脚本拦截 Fetch/XHR。按资源类型（12 类）Tab 筛选，查看请求/响应头和正文摘要，勾选后引用给 AI
- **页面存储数据** — 读取当前页面的 Cookie、localStorage、sessionStorage，支持逐项勾选包含到 AI 上下文

### 本地脚本管理 (Options Page)
- **File System Access API** — 选择一个本地文件夹，`.user.js` 和 `.user.css` 脚本存放在本地文件系统，通过 IndexedDB 持久化目录句柄
- **脚本编辑器** — 集成 CodeMirror 5 代码编辑器，支持 JS/CSS 语法高亮、自动闭合括号、代码折叠、Cmd+S 保存
- **创建与重命名** — 新建脚本可指定 JS 或 CSS 类型；修改 `@name` 元数据后自动重命名文件
- **启用/禁用** — 点击切换开关，自动修改 `@disabled` 元数据
- **排序与搜索** — 侧边栏支持按名称 / 修改时间排序、关键词搜索
- **设置面板** — 支持编辑器偏好（Tab 大小、代码检查、空白符显示、描述显示）、主题模式（自动 / 明亮 / 暗黑）、脚本文件夹切换
- **下载脚本** — 可将脚本下载为 `.user.js` / `.user.css` 文件

### 自动执行
- **页面加载自动运行** — 解析脚本 `@match` / `@include` 规则，自动在匹配的页面执行，已执行脚本去重防止重复运行
- **SPA 支持** — 监听 `onHistoryStateUpdated` / `onReferenceFragmentUpdated`，检测单页应用路由变化后重新执行
- **角标计数** — 扩展图标角标显示当前页面匹配的脚本数量；未配置脚本文件夹时显示橙色 `!`

### 助手面板
- **可拖拽浮动面板** — 点击扩展图标或页面右侧按钮打开/关闭面板
- **历史记录** — 标签页栏展示生成历史，含状态指示（生成中 / 成功 / 失败），可恢复历史会话
- **视觉引用标记** — 被引用的 DOM 元素显示浮动标签，通过 requestAnimationFrame 实时跟踪位置
- **输出区域全屏** — 双击代码输出区域可全屏查看

## 项目结构

```
.
├── extension/                     # Chrome 扩展源码
│   ├── package.json               # 项目配置与依赖
│   ├── tsconfig.json              # TypeScript 配置
│   ├── plasmo.config.ts           # Plasmo 框架配置
│   ├── .env.example               # 环境变量模板
│   ├── .env.development           # 开发环境变量
│   ├── .env.production            # 生产环境变量
│   ├── assets/                    # 扩展图标
│   ├── public/sandbox/
│   │   └── network-monitor.js     # 注入 MAIN world 的 Fetch/XHR 拦截脚本
│   ├── scripts/
│   │   └── post-build.js          # 构建后处理：复制 sandbox 脚本并更新 manifest
│   └── src/
│       ├── background/            # Service Worker (后台)
│       │   ├── index.ts           # 初始化入口
│       │   ├── network-listener.ts    # chrome.webRequest 资源请求监控
│       │   ├── navigation-listener.ts # SPA 路由变化检测
│       │   ├── badge-manager.ts       # 扩展角标管理
│       │   ├── script-executor.ts     # MAIN world 脚本执行、网络监控注入
│       │   └── messages/             # 11 个 Background 消息处理器
│       ├── contents/              # Content Scripts (页面注入)
│       │   ├── ai-assistant.tsx   # React 助手浮窗主入口
│       │   └── script-loader.ts   # 页面加载时自动匹配并执行本地脚本
│       ├── components/            # React UI 组件
│       │   ├── AssistantPanel/    # 主面板：输入、生成、输出、操作按钮
│       │   ├── ElementPicker/     # DOM 元素详情面板 (outerHTML/innerHTML/文本/属性/定位/截图)
│       │   ├── NetworkMonitor/    # 网络请求监控对话框 + 页面存储数据预览
│       │   ├── ScriptLibrary/     # 面板内脚本库 (当前页面匹配脚本)
│       │   └── RefTag/            # 引用标签、引用命名对话框、历史标签页
│       ├── hooks/                 # 自定义 React Hooks
│       │   ├── useScriptActions.ts    # AI 生成、运行、保存、修改、下载脚本
│       │   ├── useElementPicker.ts    # DOM 元素选取模式
│       │   ├── useNetworkMonitor.ts   # 网络监控注入与数据收集
│       │   ├── useRefMarkers.ts       # 引用元素浮动标记
│       │   └── useDraggable.ts        # 面板拖拽
│       ├── options/               # Options Page (本地脚本管理器)
│       │   ├── App.tsx            # 主应用：启动序列、状态管理
│       │   ├── index.tsx          # 入口组件
│       │   ├── store.ts           # 应用状态 (useReducer + Context)
│       │   ├── filesystem.ts      # FS 操作封装
│       │   ├── us-parser.ts       # UserScript 元数据解析 / 生成
│       │   ├── utils.ts           # 日期格式化、排序、下载等
│       │   └── components/        # 子组件
│       │       ├── Sidebar/       # 脚本列表侧边栏 (搜索、排序、新建、启用/禁用)
│       │       ├── Editor/        # CodeMirror 编辑器 + 保存/删除/下载操作
│       │       ├── Settings/      # 设置面板 (编辑器偏好、主题、文件夹选择)
│       │       ├── Notification.tsx   # Toast 通知
│       │       └── ...            # ModalWrapper, Dropdown, Toggle, IconButton 等
│       ├── services/              # 服务层
│       │   ├── ai-api.ts          # OpenCode AI API (创建会话 → SSE 流式接收)
│       │   ├── message.ts         # Content ↔ Background 类型安全消息通信
│       │   ├── message-hooks.ts   # chrome.runtime.onMessage 的 React Hook 封装
│       │   ├── storage.ts         # @plasmohq/storage 本地键值存储
│       │   └── server-api.ts      # 服务端脚本列表 / 内容获取
│       ├── prompts/               # AI 提示词模板
│       │   ├── script-system.ts   # 脚本生成系统提示词
│       │   ├── script-create.ts   # 新建脚本用户消息构建
│       │   ├── script-modify.ts   # 修改脚本系统提示词 + 用户消息构建
│       │   ├── script-summary.ts  # 脚本功能总结消息构建
│       │   └── utils.ts           # 引用上下文格式化
│       ├── utils/                 # 工具函数 (11 个)
│       │   ├── script-fs.ts       # File System Access API 封装 (目录选择、读写、删除)
│       │   ├── script-cache.ts    # 本地脚本列表缓存
│       │   ├── script-helpers.ts  # 脚本提取与解析
│       │   ├── match-pattern.ts   # @match / @include URL 匹配
│       │   ├── element-meta.ts    # DOM 元素元数据提取 (唯一选择器、XPath)
│       │   ├── selector.ts        # CSS 选择器生成
│       │   ├── resource-classify.ts  # 网络请求资源类型分类
│       │   ├── fs-cache.ts        # 文件系统句柄缓存
│       │   ├── request-dedup.ts   # 并发请求去重
│       │   ├── escape.ts          # HTML 转义
│       │   └── format.ts          # 字节/时间格式化
│       ├── types/                 # TypeScript 类型定义
│       │   ├── script.ts          # ScriptEntry, ScriptFile
│       │   ├── message.ts         # 消息类型联合
│       │   ├── ref.ts             # 引用数据、元素元数据、历史记录
│       │   ├── network.ts         # 网络请求、资源类型
│       │   └── storage.ts         # Cookie / Storage 数据
│       ├── styles/                # CSS 样式 (panel, network, element-picker, storage)
│       └── constants/             # 常量配置
├── site/                          # 产品介绍网站
│   ├── index.html                 # 主页面 (TailwindCSS)
│   ├── index_dist.html            # 合并资源后的单文件版本
│   ├── AI-Assistant-Chrome.zip    # 扩展打包文件
│   └── example/                   # 示例截图
├── merge_html.py                  # HTML 资源内联为单文件
├── pack_zip.py                    # 打包 extension 为 zip
├── resize_logo.py                 # 图标缩放工具
└── README.md
```

## 技术栈

| 层面 | 技术 |
|------|------|
| 扩展框架 | [Plasmo](https://docs.plasmo.com/) v0.90.5 (React + TypeScript) |
| UI | React 18 + 自定义 CSS + CodeMirror 5 |
| 语言 | TypeScript 5.8 |
| 浏览器 API | Chrome Manifest V3 (Service Worker + Content Script + Options Page) |
| 消息通信 | `@plasmohq/messaging` (类型安全 RPC) + `chrome.runtime.onMessage` |
| 本地存储 | `@plasmohq/storage` + Chrome Storage API + IndexedDB (目录句柄持久化) + File System Access API |
| AI 后端 | 自定义 OpenCode 服务 (HTTP Basic Auth + SSE 流式响应) |
| 构建 | Plasmo + Post-build 脚本 |

## 安装方法

1. 下载 `site/AI-Assistant-Chrome.zip` 并解压
2. 打开 Chrome，进入 `chrome://extensions/`
3. 开启右上角**开发者模式**
4. 点击**加载已解压的扩展程序**，选择解压后的目录
5. 扩展图标出现在工具栏，**右键扩展图标 → 选项** 进入脚本管理页面
6. 在设置中选择一个本地文件夹作为脚本目录（需要 Chrome 119+）
7. 点击扩展图标开始使用

> 支持 Chrome 119+、Edge、360 极速浏览器等所有 Chromium 内核浏览器。

## 使用方法

### 生成脚本

1. 点击浏览器工具栏中的 Prompt Monkey 图标，打开助手面板
2. 在输入框中用中文描述需求，例如：`帮我自动计算链家房源的得房率`
3. 点击**一键生成**，等待 AI 流式生成脚本代码
4. 生成完成后点击**运行**在当前页面运行，点击**保存**存入本地脚本文件夹

### 引用页面元素

1. 点击输入框旁的**眼睛图标**（第一次点击进入元素选取模式）
2. 鼠标悬停到目标元素上，页面出现高亮框和选择器提示，点击选取
3. 在弹出的详情面板中查看 outerHTML、innerHTML、文本、属性、CSS Selector / XPath 定位、截图
4. 点击**引用**按钮，输入引用名称，元素信息以彩色标签形式添加到输入框下方
5. 被引用的元素会在页面上显示浮动标记，实时跟踪位置

### 监控网络请求

1. 再次点击**眼睛图标**切换到网络监控模式
2. 面板切换为网络请求列表，按资源类型分 Tab 展示（Fetch/XHR、Doc、CSS、JS、Font、Img 等 12 类）
3. 点击请求行查看请求/响应头和正文摘要，拖拽分隔条调整详情区域大小
4. 勾选需要引用的请求，可选附带 Cookie、localStorage、sessionStorage 数据
5. 点击**引用**将请求信息作为 AI 上下文

### 调整脚本

首次生成后，输入框切换为调整模式，可输入修改需求继续迭代，例如：`请把显示的时间差改为小时格式`。点击历史标签页可恢复之前的生成结果。

### 管理脚本 (Options Page)

右键扩展图标 → **选项**，或面板中点击设置图标进入脚本管理器：

- **新建脚本**：点击侧边栏 `+` 按钮，选择 JS 或 CSS 类型，自动生成骨架代码
- **编辑脚本**：CodeMirror 编辑器支持语法高亮、Cmd+S 保存；修改 `@name` 后自动重命名文件
- **启用/禁用**：点击侧边栏开关切换脚本是否生效
- **搜索排序**：搜索框快速定位脚本，下拉菜单按名称 / 修改时间排序
- **设置**：齿轮图标进入设置，可调整编辑器偏好、主题模式（自动/明亮/暗黑）、切换脚本文件夹
- **下载/删除**：编辑器工具栏提供下载和删除按钮

### 面板内脚本库

- 点击**脚本库**查看匹配当前页面的本地脚本
- 绿色圆点表示脚本匹配当前页面，灰色不匹配
- 支持一键运行、修改已保存的脚本、下载为 `.user.js` 文件
- 点击**查看全部**跳转到 Options Page

## 开发

### 环境要求

- Node.js >= 18
- npm

### 环境变量配置

复制 `.env.example` 为 `.env.development`（开发）和 `.env.production`（生产），配置以下变量：

| 变量 | 说明 |
|------|------|
| `PLASMO_PUBLIC_SERVER_URL` | OpenCode AI 服务端地址 |
| `PLASMO_PUBLIC_SERVER_USER` | 服务端 Basic Auth 用户名 |
| `PLASMO_PUBLIC_SERVER_PASS` | 服务端 Basic Auth 密码 |
| `PLASMO_PUBLIC_NGROK_SKIP_WARNING` | 跳过 ngrok 浏览器警告页 (默认 `true`) |

环境变量通过 Plasmo 编译时注入到 `src/constants/config.ts`。

### 本地开发

```bash
cd extension
npm install
npm run dev          # 启动开发模式，支持热更新
```

开发模式构建产物在 `extension/build/chrome-mv3-dev/`，需要在 `chrome://extensions/` 中加载此目录。

### 生产构建

```bash
cd extension
npm run build        # plasmo build + 后处理脚本
npm run package      # 打包为 zip
```

构建产物在 `extension/build/`，post-build 脚本自动将 `public/sandbox/network-monitor.js` 复制到各构建输出并更新 `web_accessible_resources` 清单。

### 打包发布

```bash
python pack_zip.py
```

将 `extension/build/chrome-mv3-prod/` 打包为 `site/AI-Assistant-Chrome.zip`。

### 合并网站资源

```bash
python merge_html.py
```

将 `site/index.html` 中的外部 CSS、JS、图片资源内联为 base64，输出到 `site/index_dist.html`。

## 服务端部署

### 启动 OpenCode 服务

```bash
OPENCODE_SERVER_USERNAME=oword OPENCODE_SERVER_PASSWORD=1qaz2wsx@E opencode serve --hostname 0.0.0.0 --port 6904
```

建议使用 systemd 或 supervisor 管理进程，确保异常退出后自动重启。

### Nginx 代理

配置 Nginx 将 36904 端口流量转发到 6904 端口，支持跨域并添加 `ngrok-skip-browser-warning` 头：

```nginx
server {
    listen 36904;
    server_name _;

    add_header Access-Control-Allow-Origin * always;
    add_header Access-Control-Allow-Methods * always;
    add_header Access-Control-Allow-Headers * always;
    add_header Access-Control-Expose-Headers * always;

    proxy_set_header ngrok-skip-browser-warning "true";
    proxy_set_header Host "";

    if ($request_method = 'OPTIONS') {
        return 204;
    }

    location / {
        proxy_pass http://127.0.0.1:6904;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 86400s;
        proxy_buffering off;
    }
}
```

### Ngrok 隧道

```bash
snap install ngrok
ngrok config add-authtoken <your-authtoken>
ngrok http --url=improve-bath-unmanned.ngrok-free.dev 36904
```

建议使用 systemd 或 supervisor 管理 ngrok 进程，确保服务重启后自动启动。

## 许可证

© 2026 Prompt Monkey. All rights reserved.
