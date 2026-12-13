# 潮汐 Tide

一个用 Go 编写的轻量开源社区论坛。单二进制部署，前端资源内嵌其中。界面采用极简的黑白阅读流：单列 720px 版心、发丝线分隔、顶部固定导航与移动端底部 dock，完整适配手机与桌面。

- 演示站：https://bbs.hk0.cc
- 仓库：https://gitea.com/xkd/bbs

## 特性

- 版块、主题、回复、点赞、收藏、通知与两级楼中楼，支持 Markdown（goldmark 渲染 + bluemonday 过滤）
- 会话登录（bcrypt 密码哈希、HttpOnly Cookie）、每日签到与本地位图行为验证
- 管理后台：内容、版块、成员、互动、主题、应用中心、行为验证、缓存、URL 跳转与系统设置
- 首装向导 `/install`，支持 SQLite / MySQL / PostgreSQL
- 单文件部署：前端构建产物通过 `//go:embed` 打进二进制
- 内置主题库（潮汐）与 JS 运行时插件（单 ZIP 热安装），默认无外部服务依赖
- 服务端 SEO 与 SPA 路由级 title、description、canonical、Open Graph、JSON-LD
- 明暗双主题，极简黑白排版与响应式布局，SQLite 开箱即用

## 技术栈

| 层 | 选型 |
| --- | --- |
| 后端 | Go 1.25、chi、GORM |
| 数据库 | SQLite（默认）/ MySQL / PostgreSQL |
| 渲染 | goldmark + bluemonday |
| 前端 | React 19、Vite 6、Tailwind CSS v4、shadcn/ui |
| 部署 | 单个静态二进制 + 反向代理 |

## 快速开始

```bash
# 1. 构建前端
cd webui
npm install
npm run build

# 2. 构建二进制（会把 webui/dist 一起打包）
cd ..
go build -o tide .

# 3. 运行
./tide
```

首次启动后访问 `http://localhost:3910`，会自动跳转到 `/install` 完成初始化。

可用参数：

```bash
./tide -port 8080
```

## 无人值守安装

适合容器或自动化部署，设置环境变量后启动即可：

```bash
export TIDE_AUTO_INSTALL=1
export TIDE_SITE_NAME="潮汐 Tide"
export TIDE_TAGLINE="让每一次讨论都泛起涟漪"
export TIDE_ADMIN_USER=admin
export TIDE_ADMIN_EMAIL=admin@example.com
export TIDE_ADMIN_PASSWORD='请替换为强密码'
./tide
```

未提供 `TIDE_ADMIN_PASSWORD` 时会生成临时密码并写入日志。

## 目录结构

```
.
├── main.go                     # 入口：加载配置、连接数据库、启动 HTTP
├── internal/
│   ├── config/                 # data/config.json 的读写与默认值
│   ├── store/                  # GORM 模型、连接、迁移、种子数据
│   ├── render/                 # Markdown 渲染与 XSS 过滤
│   ├── theme/                  # 内置主题注册表与设计令牌
│   ├── plugin/                 # 编译期插件注册表与官方应用
│   └── api/                    # 路由、中间件、JSON 接口
├── webui/
│   ├── embed.go                # //go:embed all:dist
│   └── src/                    # React 前端源码
└── data/                       # 运行时生成：config.json、数据库、上传文件
```

## 文档

- [文档索引](docs/README.md) 按场景查找全部文档
- [开发流程](docs/DEVELOPMENT.md) 环境、命令与发布流程
- [安装教程](docs/INSTALL.md) 带真实截图的可视化安装
- [架构说明](docs/ARCHITECTURE.md) 架构与数据模型
- [API 说明](docs/API.md) HTTP 接口
- [部署运维](docs/DEPLOYMENT.md) 部署、反向代理与升级
- [主题开发](docs/THEMES.md) 主题与设计令牌
- [扩展与插件](docs/PLUGINS.md) JS 运行时插件与官方应用开发
- [应用中心](docs/APPS.md) 开发者认证、发布审核与分发设置
- [迁移指南](docs/MIGRATION.md) 旧社区账号、内容与链接迁移
- [路线图](docs/ROADMAP.md) 版本节奏与方向
- [管理后台规划](docs/ADMIN_PLAN.md) 信息架构与建设计划
- [更新说明](docs/RELEASE_NOTES.md) 各版本变更

## 许可与参与

- 项目协议：**MIT**，详见 [LICENSE](LICENSE)。
- 参与贡献：请阅读 [贡献指南](CONTRIBUTING.md)。
- 安全报告：见 [安全政策](SECURITY.md)。
- 社区规范：[行为准则](CODE_OF_CONDUCT.md)。

插件与主题的授权由各自作者决定，与内核协议无关。
