# AI Assistant Chrome 产品介绍网站

这是一个现代化的单页产品介绍网站，展示 AI Assistant Chrome 扩展的功能和使用方法。

## 如何查看网站

### 方法 1: 直接打开
双击 `index.html` 文件，在浏览器中打开即可查看

### 方法 2: 使用本地服务器
如果需要使用本地服务器（推荐）：

```bash
# 使用 Python
cd site
python -m http.server 8000

# 或使用 Node.js (需要先安装 http-server)
npx http-server -p 8000
```

然后在浏览器访问 `http://localhost:8000`

## 网站结构

- `index.html` - 主页面
- `style.css` - 样式文件
- 图片资源引用自 `../extension/` 目录下的图标文件

## 网站特点

- 响应式设计，支持移动端
- 现代化UI设计
- 平滑滚动导航
- 详细的功能介绍
- 清晰的安装步骤
- 纯HTML/CSS，无需构建工具