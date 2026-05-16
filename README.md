# Prompt Monkey

用自然语言生成浏览器用户脚本的 Chrome 扩展。无需编程基础，只需描述你想要的功能，AI 助手就能生成完整可运行的用户脚本，一键增强浏览器能力。

## 功能特性

- **自然语言生成脚本** — 用中文描述需求，AI 自动生成完整的用户脚本代码
- **DOM 元素选取与引用** — 内置元素选择器，可选取页面元素并将 outerHTML、innerHTML、文本、属性、截图等信息作为上下文引用给 AI
- **网络请求监控** — 拦截页面的 Fetch/XHR 和资源请求，查看请求/响应详情，支持勾选请求并作为上下文引用给 AI
- **页面存储数据引用** — 可附带当前页面的 Cookie、localStorage、sessionStorage 数据作为 AI 上下文
- **一键运行** — 生成的脚本可直接在当前页面运行，即时生效
- **脚本迭代调整** — 支持多轮对话，基于已有脚本持续调整优化
- **脚本库管理** — 保存脚本到服务端，支持查看、运行、修改、下载已保存的脚本
- **自动加载脚本** — 页面加载时自动匹配 `@match` 规则并执行对应脚本，角标显示已执行脚本数量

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
│   │   └── network-monitor.js     # 注入 MAIN world 的网络拦截脚本
│   ├── scripts/
│   │   └── post-build.js          # 构建后处理脚本
│   └── src/
│       ├── background/            # Service Worker
│       │   ├── index.ts           # 初始化各模块
│       │   ├── network-listener.ts    # 监控 webRequest
│       │   ├── navigation-listener.ts # 检测 SPA 路由变化
│       │   ├── badge-manager.ts       # 角标管理
│       │   ├── script-executor.ts     # 在 MAIN world 执行脚本
│       │   └── messages/             # 消息处理器
│       ├── contents/              # Content Scripts
│       │   ├── ai-assistant.tsx   # AI 助手主面板
│       │   └── script-loader.ts   # 页面加载时自动执行匹配脚本
│       ├── components/            # React UI 组件
│       │   ├── AssistantPanel/    # 主面板：输入、生成、引用、输出、操作
│       │   ├── ElementPicker/     # DOM 元素详情面板
│       │   ├── NetworkMonitor/    # 网络请求监控对话框 + 存储数据预览
│       │   ├── ScriptLibrary/     # 脚本库浏览器
│       │   └── RefTag/            # 引用标签 + 历史记录
│       ├── hooks/                 # 自定义 React Hooks
│       │   ├── useScriptActions.ts    # 脚本生成/运行/保存/修改
│       │   ├── useElementPicker.ts    # DOM 元素选取
│       │   ├── useNetworkMonitor.ts   # 网络请求捕获
│       │   ├── useRefMarkers.ts       # 引用元素视觉标记
│       │   └── useDraggable.ts        # 面板拖拽
│       ├── services/              # 服务层
│       │   ├── ai-api.ts          # OpenCode AI API (SSE 流式)
│       │   ├── server-api.ts      # 服务端脚本列表/内容获取
│       │   ├── storage.ts         # 本地存储
│       │   └── message.ts         # Content ↔ Background 消息通信
│       ├── prompts/               # AI 提示词模板
│       ├── types/                 # TypeScript 类型定义
│       ├── utils/                 # 工具函数
│       ├── styles/                # CSS 样式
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
| 扩展框架 | [Plasmo](https://docs.plasmo.com/) v0.90 (React + TypeScript) |
| UI | React 18 + 自定义 CSS |
| 语言 | TypeScript 5.8 |
| 浏览器 API | Chrome Manifest V3 (Service Worker + Content Script) |
| 消息通信 | `@plasmohq/messaging` (类型安全 RPC) |
| 本地存储 | `@plasmohq/storage` + Chrome Storage API |
| AI 后端 | 自定义 OpenCode 服务 (流式 SSE) |

## 安装方法

1. 下载 `site/AI-Assistant-Chrome.zip` 并解压
2. 打开 Chrome，进入 `chrome://extensions/`
3. 开启右上角**开发者模式**
4. 点击**加载已解压的扩展程序**，选择解压后的 `extension` 目录
5. 扩展图标出现在工具栏，点击即可使用

> 支持 Chrome、Edge、360 极速浏览器等所有 Chromium 内核浏览器。

## 使用方法

### 生成脚本

1. 点击浏览器工具栏中的 Prompt Monkey 图标，打开助手面板
2. 在输入框中用中文描述需求，例如：`帮我自动计算链家房源的得房率`
3. 点击**一键生成**，等待 AI 流式生成脚本代码
4. 生成完成后可点击**运行**在当前页面运行

### 引用页面元素

1. 点击输入框旁的**眼睛图标**进入元素选取模式
2. 鼠标悬停到目标元素上，点击选取
3. 在弹出的面板中查看元素的 outerHTML、innerHTML、文本、属性、定位信息、截图
4. 点击**引用**按钮，输入引用名称，将元素信息添加到输入框下方作为 AI 上下文
5. 生成脚本时 AI 会结合引用的元素信息生成更精准的代码

### 监控网络请求

1. 再次点击**眼睛图标**切换到网络监控模式
2. 面板切换为网络请求列表，按资源类型分 Tab 展示
3. 勾选需要引用的网络请求，可选附带 Cookie、localStorage、sessionStorage 数据
4. 点击**引用**将请求信息作为 AI 上下文

### 调整脚本

首次生成后，输入框切换为调整模式，可输入修改需求继续迭代，例如：`请把显示的时间差改为小时格式`。

### 脚本库

- 点击**脚本库**查看所有已保存的脚本
- 绿色圆点表示脚本匹配当前页面，灰色不匹配
- 支持一键运行、修改已保存的脚本、下载为 `.user.js` 文件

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

### 打包发布

```bash
python pack_zip.py
```

将 `extension/` 目录打包为 `site/AI-Assistant-Chrome.zip`。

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
