# 奕者月生

这是「奕者月生」的个人博客源码，基于 Nuxt、Nuxt Content 和 Clarity 博客主题改造而来，用来记录技术、生活、随笔，以及希望长期保存下来的文字。

[![Nuxt](https://img.shields.io/badge/Nuxt-00DC82?logo=nuxt.js&logoColor=white)](https://nuxt.com/)
[![Nuxt Content](https://img.shields.io/badge/Nuxt%20Content-00DC82?logo=nuxt.js&logoColor=white)](https://content.nuxt.com/)
[![pnpm](https://img.shields.io/badge/pnpm-11.x-F69220?logo=pnpm&logoColor=white)](https://pnpm.io/)
[![License](https://img.shields.io/badge/license-MIT%20%2F%20CC--BY--NC--SA-blue)](#许可证)

## 项目简介

本项目是一个静态优先的内容站点。文章内容放在 `content/posts` 中，站点配置集中在 `blog.config.ts` 和 `app/app.config.ts`，静态资源放在 `public` 中。

当前站点信息：

- 站点名称：奕者月生
- 建站时间：2026-12-27
- 主要内容：技术、生活、随笔
- 主题来源：[L33Z22L11/blog-v3](https://github.com/L33Z22L11/blog-v3)

## 技术栈

- [Nuxt](https://nuxt.com/)：应用框架
- [Nuxt Content](https://content.nuxt.com/)：Markdown 内容管理
- [Vue](https://vuejs.org/)：前端界面
- [Pinia](https://pinia.vuejs.org/)：状态管理
- [Shiki](https://shiki.style/)：代码高亮
- [pnpm](https://pnpm.io/)：包管理器

## 目录结构

```text
.
├── app/                  # 前端页面、组件、样式和组合式函数
├── content/              # 博客内容
│   ├── posts/            # 正式文章
│   └── link.md           # 友链页面内容
├── modules/              # 自定义 Nuxt 模块
├── public/               # 头像、图标、字体等静态资源
├── remark-plugins/       # Markdown / HTML 内容处理插件
├── scripts/              # 项目脚本
├── server/               # 服务端接口与订阅源路由
├── blog.config.ts        # 博客标题、作者、分类、订阅源等配置
├── content.config.ts     # Nuxt Content 配置
├── nuxt.config.ts        # Nuxt 配置
├── package.json          # 脚本与依赖
└── redirects.json        # 旧链接重定向配置
```

## 本地开发

环境要求：

- Node.js `^22.5 || ^23.6 || >=24`
- pnpm `>=10`

安装依赖：

```sh
pnpm i
```

启动开发服务器：

```sh
pnpm dev
```

局域网访问开发服务器：

```sh
pnpm dev:host
```

新建文章：

```sh
pnpm new
```

检查代码风格：

```sh
pnpm lint
```

自动修复代码风格：

```sh
pnpm lint:fix
```

## 构建与预览

生成静态站点：

```sh
pnpm generate
```

本地预览生成结果：

```sh
pnpm preview
```

静态部署时常用配置：

- 安装命令：`pnpm i`
- 构建命令：`pnpm generate`
- 输出目录：`dist`

## 内容维护

常用配置文件：

- `blog.config.ts`：站点标题、副标题、作者、头像、分类、版权、订阅源等。
- `app/app.config.ts`：导航、页脚和部分前端展示配置。
- `content/posts`：博客文章。
- `public`：头像、图标和其他公开静态资源。
- `redirects.json`：旧文章路径到新路径的重定向规则。

友链检查：

```sh
pnpm check:feed
pnpm check:feed/all
```

## 部署说明

项目支持 Vercel、Cloudflare Pages、Netlify、EdgeOne Pages / Makers 等静态托管平台。建议优先使用 SSG 静态部署，访问速度更稳定，也更适合个人博客。

如果托管平台选择 Nuxt 的 SSR 预设，可能会变成服务端渲染模式；除非确实需要动态服务端能力，否则推荐使用 `pnpm generate` 输出静态文件。

## 许可证

- 项目代码遵循 [MIT License](LICENSE)。
- 博客文章和原创内容遵循 [CC BY-NC-SA 4.0](LICENCE-CC-BY-NC-SA)。
- Clarity 主题来自 [L33Z22L11/blog-v3](https://github.com/L33Z22L11/blog-v3)，请尊重原项目许可与署名。
