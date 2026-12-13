# 发布流程

本文说明 Tide 的版本约定与发版步骤，配合 `scripts/release.sh` 使用。
目标：把「手工改版本号 + 手工打 tag」变成可审计、可重复的流程；发布说明始终由人撰写，脚本只搭骨架。

## 1. 版本语义

当前处于 `0.x` 预发布阶段，`x.y.z` 三段含义如下：

| 段 | 何时 +1 | 例子 |
|---|---|---|
| 次版本 `y`（minor） | 有新功能、新页面、行为变化 | `0.29.x` → `0.30.0` |
| 补丁 `z`（patch） | 只修 bug、文案、样式、兼容性 | `0.30.0` → `0.30.1` |
| 主版本 `x`（major） | 保留（0.x 阶段不动） | — |

要点：

- **0.x 阶段：次版本 = 功能，补丁 = 修复。** 别把功能塞进补丁号，也别用补丁号掩盖破坏性变更。
- 版本号唯一来源是仓库根目录 `VERSION` 文件（`//go:embed VERSION` 编译期嵌入，运行时读取）。不要在代码或文档里再硬编码另一份版本号。

## 2. 发布步骤

以下步骤既可用脚本完成，也可手工执行。脚本的 `--bump` 只负责改 `VERSION` 与插骨架，**不替你写发布说明**。

### 步骤 1：改 VERSION

```bash
# 方式 A：让脚本算版本号并同步改 VERSION + 插入 RELEASE_NOTES 骨架（推荐）
./scripts/release.sh --bump minor        # 先干跑预览
./scripts/release.sh --bump minor --yes  # 执行
```

```bash
# 方式 B：手工改
echo 0.30.0 > VERSION
# 再手动到 docs/RELEASE_NOTES.md 顶部加 "## 0.30.0"
```

### 步骤 2：补 RELEASE_NOTES

打开 `docs/RELEASE_NOTES.md`，在最新的 `## <version>` 标题下写清楚本版变更：

- 用 `###` 分小节（如「新增 / 修复 / 变更 / 移除」），面向用户描述行为变化，而非罗列提交。
- **必须存在与 `VERSION` 完全一致的 `## <version>` 标题**，否则预检失败。
- 脚本 bump 后只会留下「待补充」占位，请务必替换为真实内容，不要把占位发出去。

### 步骤 3：跑 preflight

```bash
./scripts/preflight.sh            # 版本/文档/硬编码扫描 + gofmt + go vet + go test + tsc
./scripts/preflight.sh --strict   # 正式发版建议：未提交改动也算失败
```

预检会核对 `VERSION` 格式、`## <version>` 是否存在、`VERSION` 值是否被别处硬编码，并跑后端与前端检查。退出码 `0` 通过、`1` 阻塞。

> 脚本集成时也可用 `SKIP=1 ./scripts/release.sh ...` 跳过预检，但**有风险**，仅限临时排查，正式发版不要跳过。

### 步骤 4：打 tag

```bash
# 先提交 VERSION 与 RELEASE_NOTES 的改动，避免 tag 指向旧版本
git add VERSION docs/RELEASE_NOTES.md
git commit -m "release: 0.30.0"

# 打 annotated tag 并推送（tag 必须推，见第 3 节）
git tag -a v0.30.0 -m "Release v0.30.0"
git push origin main
git push origin v0.30.0
```

也可以用脚本一步完成预检 + 构建 + 打 tag：

```bash
./scripts/release.sh --tag-only --yes     # 已提交后，只校验并打 tag
# 或：
./scripts/release.sh --bump minor --yes   # 改版本后，脚本会因工作区变脏而停在「请先提交」
```

脚本会拒绝覆盖已存在的 tag；tag 名形如 `v0.30.0`。

### 步骤 5：部署

```bash
# 编译本地二进制（脚本已产出 dist/tide，也可手工）
go build -trimpath -ldflags "-s -w" -o dist/tide .

# 部署到生产（脚本会先做数据库备份，失败即中止；健康检查与版本核对失败自动回滚）
TIDE_HOST=root@<host> ./scripts/deploy-remote.sh
```

Docker 部署请先同步镜像标签再构建推送：

```bash
# 同步 docker-compose.yml 与 docs/INSTALL.md 里的 tide:<version>
IMAGE=docker.io/xkd/tide TAG=0.30.0 PUSH=1 ./scripts/docker-build.sh
```

### 步骤 6：站内公告

- 在站点发布版本日志帖（如 topic id=10）补上本版条目，与 `RELEASE_NOTES` 一致。
- 发布 Release 页附件（见第 3 节）。

## 3. tag 与 Release 页约定

- **tag 必须推送。** `git push origin v<version>`，否则 Gitea Release 与「系统更新」检查看不到新版本。
- **Release 页附件：** 至少上传编译好的二进制（如 `tide-linux-amd64`）与 `SHA256SUMS`（脚本在 `dist/SHA256SUMS` 生成）。下载方用 `sha256sum -c SHA256SUMS` 校验。
- tag 一旦推送即视为公开版本号，**不要删除或移动已推送的 tag**。

## 4. 回滚与备份保留

部署脚本在替换二进制前会做数据库快照，并保留旧二进制用于回滚。保留约定：

| 对象 | 保留份数 | 说明 |
|---|---|---|
| 回滚二进制 | **5 份** | `tide.pre-deploy-<时间戳>`，超出删最旧，保证能快速退回最近几次版本 |
| 数据库快照（`pre-*`） | **10 份** | 发版/升级前的库快照，二进制与数据库可对应回溯 |

> 注意：当前 `scripts/backup.sh` 默认按 `tide-<时间戳>.db` 命名、默认保留 14 份，且不带 `pre-` 前缀。上面的 5/10 是**发布流程约定**，落地时请确认部署环境的清理策略与之相符（如需严格对齐，应在部署侧配置对应保留份数与命名）。

## 5. 测试版 / 稳定版 tag 约定

- 稳定版：`v0.30.0`
- 测试版：`v0.30.0-beta.1`、`v0.30.0-beta.2` …… 预发布用 `-beta.N` 后缀。
- **不要在同一版本号上先发稳定版、再加 beta 后缀复用**，反之亦然。一个版本号对应一种状态：
  - 需要继续试跑 → 先发 `v0.30.0-beta.N`，稳定后再发 `v0.30.0`。
  - 已经发了 `v0.30.0` 稳定版，就只能往上走 `v0.30.1` / `v0.31.0`，不能回头发 `v0.30.0-beta.x`。
- 判断「稳定版还是测试版」以 tag 名是否含 `-beta` 为准；发布说明里也应写清。

## 6. 脚本速查

```bash
./scripts/release.sh                              # 干跑，打印计划
./scripts/release.sh --bump patch                 # 干跑预览补丁版
./scripts/release.sh --bump minor --yes           # 执行：改版本 + 预检 + 构建 + 待提交
./scripts/release.sh --tag-only --yes             # 已提交后：只校验并打 tag
SKIP=1 ./scripts/release.sh --tag-only --yes      # 跳过预检（有风险）
```

脚本不做：`git commit`、`git push`、部署、自动编写发布说明。

## 7. 上传 Gitea Release（可选）

`scripts/gitea-release.sh` 负责把 `dist/tide` 与 `SHA256SUMS` 上传到 Gitea Release；已存在的 Release 只补缺失附件，不会重复上传。

```bash
mkdir -p dist
CGO_ENABLED=0 go build -trimpath -tags "" -ldflags "-s -w" -o dist/tide .
DRY_RUN=1 ./scripts/gitea-release.sh        # 预览
./scripts/gitea-release.sh                  # 执行，tag 取 v$(cat VERSION)
./scripts/gitea-release.sh v0.30.0          # 指定 tag
```

- 令牌读取 `$GITEA_TOKEN_FILE`（默认 `/root/.config/tide/gitea.token`，权限 600）；**令牌不进仓库**，也不写进脚本；
- 公开分发的二进制用 client 构建，**不要**带 `-tags tidehub`（`tidehub` 只用于官方 Hub 站）；
- 脚本会按发布说明的 `## <version>` 段生成 Release 正文；
- 上传后用 `https://gitea.com/<owner>/<repo>/releases/tag/v<version>` 核对附件与 SHA-256。
