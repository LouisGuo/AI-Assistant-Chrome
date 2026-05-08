# AI Assistant Chrome

用自然语言生成浏览器用户脚本的 Chrome 扩展插件。无需编程基础，只需描述你想要的功能，AI 助手就能生成完整可运行的用户脚本，一键增强浏览器能力。

## 功能特性

- **自然语言生成脚本** - 用中文描述需求，AI 自动生成完整的用户脚本代码
- **DOM 元素选取与引用** - 内置元素选择器，可选取页面元素并将 outerHTML、文本、属性、截图等信息作为上下文引用给 AI
- **一键运行** - 生成的脚本可直接在当前页面运行，即时生效
- **脚本迭代调整** - 支持多轮对话，基于已有脚本持续调整优化
- **脚本库管理** - 保存脚本到服务端，支持查看、运行、修改已保存的脚本
- **自动加载脚本** - 页面加载时自动匹配 `@match` 规则并执行对应脚本，角标显示已执行脚本数量
- **脚本下载** - 点击脚本文件名即可下载 `.user.js` 文件

## 项目结构

```
.
├── extension/                  # Chrome 扩展核心代码
│   ├── manifest.json           # 扩展清单文件 (Manifest V3)
│   ├── background.js           # Service Worker，处理脚本执行和角标更新
│   ├── content_script_loader.js # 内容脚本，页面加载时自动拉取并执行匹配的脚本
│   ├── content_ai_assistant.js # AI 助手面板，脚本生成/运行/管理的核心逻辑
│   ├── icon16.png              # 图标
│   ├── icon48.png
│   └── icon128.png
├── site/                       # 产品介绍网站
│   ├── index.html              # 主页面
│   ├── index_dist.html         # 合并资源后的单文件版本
│   ├── AI-Assistant-Chrome.zip # 扩展打包文件
│   └── example/                # 示例截图
├── bak/                        # 历史版本备份
├── merge_html.py               # 将 HTML 中的 CSS/JS/图片资源内联为单文件
├── pack.py                     # 将 extension 目录打包为 zip
├── icon128.png                 # 项目图标
└── README.md
```

## 安装方法

1. 下载 `site/AI-Assistant-Chrome.zip` 并解压
2. 打开 Chrome，进入 `chrome://extensions/`
3. 开启右上角 **开发者模式**
4. 点击 **加载已解压的扩展程序**，选择解压后的 `extension` 目录
5. 扩展图标出现在工具栏，点击即可使用

> 支持 Chrome、Edge、360 极速浏览器等所有 Chromium 内核浏览器。

## 使用方法

### 生成脚本

1. 点击浏览器工具栏中的 AI Assistant 图标，打开助手面板
2. 在输入框中用中文描述需求，例如：`帮我自动计算链家房源的得房率`
3. 点击 **一键生成**，等待 AI 生成脚本代码
4. 生成完成后可点击 **运行脚本** 在当前页面运行

### 引用页面元素

1. 点击输入框旁的 **眼睛图标** 进入元素选取模式
2. 鼠标悬停到目标元素上，点击选取
3. 在弹出的面板中查看元素的 outerHTML、innerHTML、文本、属性、定位信息、截图
4. 点击 **引用** 按钮，将元素信息添加到输入框下方作为 AI 上下文
5. 生成脚本时 AI 会结合引用的元素信息生成更精准的代码

### 调整脚本

首次生成后，输入框切换为调整模式，可输入修改需求继续迭代，例如：`请把显示的时间差改为小时格式`。

### 脚本库

- 点击 **查看脚本库** 查看所有已保存的脚本
- 脚本列表显示当前页面是否匹配（绿色/灰色状态点）
- 支持一键运行、AI 修改已保存的脚本

## 开发工具

### 打包扩展

```bash
python pack.py
```

将 `extension/` 目录打包为 `site/AI-Assistant-Chrome.zip`。

### 合并网站资源

```bash
python merge_html.py
```

将 `site/index.html` 中的外部 CSS、JS、图片资源内联为 base64，输出到 `site/index_dist.html`，生成可独立分发的单文件。



## 启动opencode服务
OPENCODE_SERVER_USERNAME=oword OPENCODE_SERVER_PASSWORD=1qaz2wsx@E opencode serve --hostname 0.0.0.0  --port 6904
帮我把这个命令做到开机自启动中去，确保opencode服务在服务器重启后能够自动启动。另外如何确保这个进程一直存在，异常退出时能够自动重启。


## 配置nginx代理
nginx 36904
帮忙配置一个nginx代理，将36904端口的流量转发到6904端口，所有请求都支持所有域名的跨域， 除了允许的常用header外，要特别加上ngrok-skip-browser-warning头。并且在转发给下游时，移除所有来源Host的头信息。


## 配置ngrok

snap install ngrok
ngrok config add-authtoken 3DAPKEcjmfCVxEK7vvGSlvIwJDQ_4o7XswGfsnkGPwrS3z9rR
ngrok http --url=improve-bath-unmanned.ngrok-free.dev 36904
帮我把这个命令做到开机自启动中去，确保ngrok服务在服务器重启后能够自动启动。另外如何确保这个进程一直存在，异常退出时能够自动重启。



## 技术架构

- **Manifest V3** - 使用 Chrome 最新的扩展清单版本
- **Service Worker** - background.js 负责在 MAIN world 中执行脚本代码，绕过 CSP 限制
- **Content Script** - 页面加载时自动拉取服务端脚本并按 `@match` 规则执行
- **SSE 流式响应** - AI 生成过程实时流式显示输出内容
- **会话管理** - 支持多轮对话，通过 sessionId 保持上下文连续性

## 许可证

© 2024 AI Assistant Chrome. All rights reserved.
