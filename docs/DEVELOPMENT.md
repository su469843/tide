# 开发流程

> 文档索引：[全部文档](README.md) · [部署](DEPLOYMENT.md) · [API](API.md) · [插件](PLUGINS.md)

本文约定本地开发、校验、构建与发布的标准流程。

## 环境

- Go 1.25+（`GOTOOLCHAIN=local`），Node.js 20+
- 前端位于 `webui/`，构建产物 `webui/dist` 由 Go `embed` 打入二进制

## 常用命令

```bash
# 安装前端依赖并构建，随后编译二进制
make all

# 仅编译后端（读取已构建的前端 dist）
make build

# 带官方插件构建
make build-official

# 前后端统一校验：go vet + go test + tsc
make check

# 仅运行测试 / 静态检查 / 格式化
make test
make vet
make fmt
```

前端单独开发：

```bash
cd webui
npm install
npx tsc -b        # 类型检查
npm run build     # 产出 dist
npm run dev       # 本地开发服务器
```

## 改动流程

1. 修改代码，遵循现有结构：核心能力放 `internal/`，前端页面放 `webui/src/pages`，后台模块放 `webui/src/pages/admin`。
2. 涉及字段或接口时同步更新：`internal/store` 模型、`internal/api` 路由、`webui/src/lib/types.ts`。
3. 提交前运行 `make check`，确保 Go 测试与前端类型检查通过。
4. 面向用户的变更写入 `docs/RELEASE_NOTES.md`；涉及版本时同步 `VERSION` 与 `internal/api/forum.go` 的 `appVersion`。
5. 文档改动保持在 `docs/`，新增文档请登记到 `docs/README.md` 索引。

## 版本与发布

- 版本号采用语义化，补丁修复升 `x.y.z+1`，功能升级升次版本。
- 发布顺序：`make check` → `make build`（或 `build-official`）→ 备份生产二进制与数据库 → 原子替换 → 重启 → 冒烟验证 → 推送仓库。

## 目录速览

| 路径 | 作用 |
| --- | --- |
| `internal/api` | HTTP 路由与处理器 |
| `internal/store` | GORM 模型、迁移与数据层事务 |
| `internal/plugin` | 官方插件注册表与 JS 运行时引擎 |
| `webui/src/pages` | 前台页面 |
| `webui/src/pages/admin` | 管理后台模块 |
| `webui/src/components` | 共享组件 |
| `docs/` | 使用与接口文档 |
