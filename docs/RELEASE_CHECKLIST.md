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
echo 0.13.7 > VERSION
grep -rn "0\.13\.6" --include=*.go --include=*.md --include=*.yml . | grep -v node_modules | grep -v /dist/
```

第二条命令用于核对 Docker 示例等文档里的版本标签是否需要一并更新（这些不是运行时来源，但应与发版号一致）。

## 发布步骤

1. **改版本号**：只改 `VERSION`；需要时同步 `docs/INSTALL.md`、`docker-compose.yml` 的镜像标签。
2. **全量校验**：
   ```bash
   cd /workspace/tide
   go vet ./... && go test ./...          # 含 main.TestEmbeddedVersionMatchesFile
   cd webui && npx tsc -b && npm run build # 有前端改动时必须
   ```
3. **编译**：
   ```bash
   go build -trimpath -ldflags "-s -w" -o /tmp/tide-new .
   ```
4. **部署（生产 `bbs.hk0.cc`，端口 3910）**：
   - 备份 `data/tide.db` 与旧二进制到 `/opt/backup/`、`/opt/tide/tide.pre-*`
   - 上传新二进制 → `chmod +x` → `mv` 原子替换 → `kill` 旧进程 → `setsid` 启动
   - 备份路径与命名带时间戳
5. **验证**：
   ```bash
   curl -s http://127.0.0.1:3910/health                 # 200
   curl -s https://bbs.hk0.cc/api/site | python3 -m json.tool | grep version
   curl -s https://bbs.hk0.cc/ | grep -oE "index-[A-Za-z0-9_-]+\.js" | head -1   # 与本地 dist 一致
   pgrep -af "/opt/tide/tide -port 3910"                 # 进程唯一
   ```
   UI 改动需用服务器 chromium 截图核对手机与桌面。
6. **推送与同步**：
   - `git push origin main`（Gitea 密钥 `/root/.ssh/gitea_deploy`）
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
