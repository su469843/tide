# 发布检查清单

每次发布（改版本号、改代码、改文档）都按此清单逐项完成，避免遗漏。

## 版本号唯一来源

站点版本号只来自仓库根目录的 `VERSION` 文件：

- `main.go` 通过 `//go:embed VERSION` 在编译期嵌入，启动时调用 `api.SetAppVersion()` 注入。
- 关于页、后台「系统版本」、`/api/site`、后台「系统更新」检查全部读取同一个注入值。
- **不要再在任何地方硬编码版本号**。历史问题：`internal/api/forum.go` 曾有一份独立的
  `const appVersion`，改 `VERSION` 时漏改它，导致线上显示旧版本、更新检查误报可升级。

发版只需改一处：

```bash
echo 0.30.0 > VERSION
grep -rn "0\.29\.0" --include=*.go --include=*.md --include=*.yml . | grep -v node_modules | grep -v /dist/
```

第二条命令用于核对 Docker 示例等文档里的版本标签是否需要一并更新（这些不是运行时来源，但应与发版号一致）。

发布还必须做三件现在容易漏的事：

1. 打 tag：`git tag -a v<version> -m "<version>"` 并 `git push origin v<version>`；
2. 建 Release：上传 `dist/tide` 与 `dist/SHA256SUMS`，说明从 `docs/RELEASE_NOTES.md` 摘取；
3. 清理回滚：`/opt/tide/tide.pre-*` 只留最近 5 份，`data/tide.db.pre-*` 留最近 10 份。

`./scripts/release.sh` 会检查工作区、跑 preflight、构建并在 `--yes` 时打 tag；具体用法见 `docs/RELEASE_PROCESS.md`。

## 发布步骤

1. **改版本号**：只改 `VERSION`；需要时同步 `docs/INSTALL.md`、`docker-compose.yml` 的镜像标签。
2. **全量校验**：
   ```bash
   cd /workspace/tide
   ./scripts/preflight.sh            # 版本/文档/硬编码扫描 + go vet + go test + tsc
   ```
3. **编译**：
   ```bash
   go build -trimpath -ldflags "-s -w" -o /tmp/tide-new .
   ```
4. **部署（生产 `bbs.hk0.cc`，端口 3910）**：
   ```bash
   TIDE_HOST=root@103.236.84.161 ./scripts/deploy-remote.sh
   ```
   脚本会在替换前调用 `scripts/backup.sh` 做数据库快照（失败即中止），健康检查通过后核对
   `/api/site` 版本与 `VERSION`，不一致自动回滚。手动部署时仍需备份 `data/tide.db` 与旧二进制。
5. **验证**：
   ```bash
   curl -s http://127.0.0.1:3910/api/readyz              # 200，checks 含 db/uploads/cache
   curl -s https://bbs.hk0.cc/api/site | python3 -m json.tool | grep version
   curl -s https://bbs.hk0.cc/ | grep -oE "index-[A-Za-z0-9_-]+\.js" | head -1   # 与本地 dist 一致
   pgrep -af "/opt/tide/tide -port 3910"                 # 进程唯一
   ```
   UI 改动需用服务器 chromium 截图核对手机与桌面。
6. **推送与同步**：
   - `git push origin main`（Gitea 密钥 `/root/.ssh/gitea_deploy`）
   - 打标签：`git tag -a v$VERSION -m "$VERSION" && git push origin v$VERSION`
   - 服务器源码 `/opt/tide-build` 执行 `git fetch && git reset --hard origin/main`
7. **文档与帖子**：
   - 更新 `docs/RELEASE_NOTES.md`
   - 同步站点版本日志帖（topic id=10）对应版本条目
8. **清理**：删除所有临时管理员会话（`token like 'xxx_%'`）与临时脚本。

## 常见坑

| 坑 | 规避 |
|---|---|
| 只改 `VERSION` 不改运行时常量 | 已改为 embed 单源，不再有第二处 |
| 前端忘了重新构建 | 有 `webui/` 改动就跑 `npm run build`，并核对入口 JS 哈希 |
| 服务器 `git reset` 到旧版 | 确认 `/opt/tide-build` 能用 `gitea_deploy` 正常 fetch |
| 旧进程未退出导致端口占用 | 先 `kill` 并等待退出，再启动；确认进程唯一 |
| 临时会话残留 | 发布末尾统一删除 |
| 升级后 `/api/site` 仍返回旧版本号 | `site:info` 缓存在 Redis 里且键不带版本，新进程会先读到旧 JSON；现已在读取时校验版本并重建 |
| 部署脚本回滚但二进制是对的 | 先看 `/api/site` 是否命中旧缓存，再确认端口有没有非 PM2 的残留实例 |
