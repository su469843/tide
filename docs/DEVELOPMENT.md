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

# 前后端统一校验：gofmt 检查 + go vet + go test + tsc
make check

# 路由有增删时重新生成 docs/API_ROUTES.md
make api-routes

# 仅运行测试 / 静态检查 / 格式化检查
make test
make vet
make fmt-check
make staticcheck   # 需要先 go install staticcheck
make fmt
```

`dist` 是 `go:embed` 的一部分，`make test` 前需有一次 `make web`，否则 `go:embed` 直接编译失败。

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
4. 面向用户的变更写入 `docs/RELEASE_NOTES.md`；涉及版本时同步 `VERSION`（`appVersion` 由 `VERSION` 注入），并跑 `make api-routes` 更新路由清单。
5. 文档改动保持在 `docs/`，新增文档请登记到 `docs/README.md` 索引。

## 校验门槛

- 项目**不提供持续集成**：仓库没有可运行的 CI，不要把 PR 描述当作已检查。
- 发布前必须在本机依次通过：构建 `webui/dist` → `gofmt` → `go vet ./...` → `go test ./...` → `npx tsc -b`。
- 一次跑完用 `make check`；发布前再跑 `scripts/preflight.sh`，包含同样的检查。
- 前端不先构建，Go 侧 `go:embed all:dist` 会直接编译失败。
- 若以后有人提供 runner，再加工作流；不要提交从不执行的工作流制造“已检查”的错觉。

## 数据库迁移

- 建表与加列仍由 `store.Migrate` 里的 `AutoMigrate` 负责；需要回填、修正或拆分旧数据时，在 `internal/store/migrations.go` 的 `migrations()` **末尾追加**一条 `{version, name, up}`。
- 版本号一旦发布就不能改、不能复用；已应用的迁移不会重复执行，失败的重试时从原版本继续。
- 迁移写进 `schema_migrations`，用 `store.AppliedMigrations(db)` 查看已应用版本；不提供反向迁移，回滚靠升级前的数据库备份。
- 迁移也要有测试：`internal/store/migrations_test.go` 覆盖顺序、幂等、失败回滚与条目校验。

## 版本与发布

- 版本号采用语义化，补丁修复升 `x.y.z+1`，功能升级升次版本。
- 发布顺序：`make check` → `./scripts/release.sh --bump <patch|minor> --yes`（改 VERSION、插发布说明骨架）→ 补写说明并提交 → `./scripts/release.sh --tag-only --yes`（预检、构建、打 tag）→ 备份生产二进制与数据库 → 原子替换 → 重启 → 冒烟验证 → 推送 main 与 tag。
- 回滚包只保留最近 5 份二进制、10 份数据库快照；旧的 `tide.pre-*` 会被清理，最新一份永远是当前版本的回滚点。
- 完整步骤见 [RELEASE_PROCESS.md](RELEASE_PROCESS.md)。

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
