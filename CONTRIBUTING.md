# 贡献指南

> 文档索引：[全部文档](docs/README.md) · [开发流程](docs/DEVELOPMENT.md) · [安全政策](SECURITY.md) · [行为准则](CODE_OF_CONDUCT.md)

感谢你愿意为 Tide 做出贡献。本文说明开发环境、分支与提交规范，以及提交前需要完成的自检。开始之前，请先阅读并遵守[行为准则](CODE_OF_CONDUCT.md)。

## 开发环境

- **Go 1.25+**（建议 `GOTOOLCHAIN=local`）
- **Node.js 20+**（前端位于 `webui/`，构建产物 `webui/dist` 由 Go `embed` 打入二进制）
- 提交前必须通过统一校验命令：

```bash
make check
```

`make check` 依次执行 `gofmt` 检查、`go vet`、`go test` 与前端 `tsc`。首次运行前请先构建一次前端（`make web`），否则 `go:embed all:dist` 会编译失败。

## 分支与提交规范

- **`main`**：稳定分支，随时可发布。
- **`next`**：下一个版本的开发分支，较大改动与功能先进入这里。
- 功能与修复请从对应分支切出短生命周期的特性分支，通过 Pull Request 合并，不要直接向 `main` 推送。
- **提交信息使用前缀**，格式建议 `type(scope): 摘要`，`type` 取自：

| 前缀 | 用途 |
| --- | --- |
| `feat` | 新功能 |
| `fix` | 缺陷修复 |
| `docs` | 文档变更 |
| `refactor` | 重构（不改变外部行为） |
| `perf` | 性能优化 |
| `test` | 测试相关 |
| `build` | 构建、依赖与工具链 |
| `chore` | 杂项维护 |
| `style` | 格式调整（不影响逻辑） |

示例：`fix(captcha): 点选容差随图形半径`、`docs: 补充安全政策`。

## 提交前自检

- **必须运行 `make check`**，确保 Go 测试与前端类型检查全部通过。
- **路由有增删时，必须运行 `make api-routes`**，重新生成 `docs/API_ROUTES.md`（该文件由测试生成，请勿手改）。
- 涉及字段或接口变更时，同步更新 `internal/store` 模型、`internal/api` 路由与 `webui/src/lib/types.ts`。
- 面向用户的变更写入 `docs/RELEASE_NOTES.md`。

## 文档

- 新增文档请放在 `docs/` 下，并**登记到 [`docs/README.md`](docs/README.md) 索引**，方便他人按场景查找。
- 文档中的链接一律使用仓库内相对路径，确保在 Gitea 中可直接点击跳转。
- 涉及权限、数据库迁移、插件接口等影响面较大的改动，请在 PR 描述中明确说明。

## 版本号

- 版本号**只改仓库根目录的 `VERSION` 文件**，不要在其他地方手写或硬编码版本号。`appVersion` 由 `VERSION` 在构建时注入。
- 不要再另建版本常量或写死版本字符串。

## 插件与主题贡献

- 插件与主题请通过 `examples/`（`examples/plugins`、`examples/themes`）与相关文档（[扩展与插件](docs/PLUGINS.md)、[主题开发](docs/THEMES.md)）贡献，**不要直接修改内核**（`internal/`、`webui/` 等）。
- 插件以受控 JS 运行时脚本运行，不得改写核心表结构；主题通过设计令牌定制视觉。
- 插件与主题的授权由各自作者决定，与内核协议无关。

## 行为准则

参与本项目即表示你同意遵守[行为准则](CODE_OF_CONDUCT.md)。请保持尊重与建设性的讨论氛围。

## 许可

向本仓库提交贡献即表示你同意以 [MIT 协议](LICENSE) 授权你的贡献。
