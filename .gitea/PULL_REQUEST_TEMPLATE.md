# Pull Request

感谢你的贡献！提交前请确认已阅读[贡献指南](CONTRIBUTING.md)与[行为准则](CODE_OF_CONDUCT.md)。

## 改了什么

<!-- 简要说明本 PR 的目的与主要改动 -->

## 如何验证

<!-- 复现/验证步骤，或说明对应的测试；涉及前后端请注明 -->
- [ ] 已在本地运行 `make check` 并通过
- [ ] 路由有增删时已运行 `make api-routes` 并提交 `docs/API_ROUTES.md`

## 是否涉及权限 / 迁移 / 插件接口

<!-- 勾选并说明受影响的部分；无则写「无」 -->
- [ ] 权限 / 鉴权变更
- [ ] 数据库迁移（`internal/store/migrations.go`）
- [ ] 插件接口 / 宿主能力变更

## 文档是否更新

- [ ] 新增文档已登记到 [`docs/README.md`](docs/README.md)
- [ ] 已更新相关文档 / `docs/RELEASE_NOTES.md`
- [ ] 本次无需更新文档

## 其他

<!-- 关联 issue、截图、注意事项等 -->
