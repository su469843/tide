# 部署与运维

> 文档索引：[全部文档](README.md) · [安装](INSTALL.md) · [更新说明](RELEASE_NOTES.md)

## 环境要求

- 构建机：Go 1.23+、Node.js 20+、npm
- 运行机：Linux（x86_64/arm64），仅需二进制与可写目录
- 反向代理：nginx 或 Caddy
- 缓存（可选）：Redis 5+，在后台「缓存配置」中启用；默认使用进程内存

## 构建

```bash
cd webui
npm install
npm run build

cd ..
# 标准构建只包含核心与内置 JS 插件引擎
go build -o tide .
```

`webui/embed.go` 使用 `//go:embed all:dist`，因此必须先生成 `webui/dist` 再编译 Go。也可直接执行 `make build`。官方插件（图片压缩、邮件模板、WHOIS、音乐搜索）是 `plugins/` 下的运行时 JS 包，部署时需复制到实例的 `data/plugins/` 目录，构建时不需要额外标签。

交叉编译示例：

```bash
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -o tide-linux-amd64 .

# 遗留编译期插件构建（可选，包含图片压缩、邮件模板与 WHOIS 插件）
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -tags official -o tide-linux-amd64 .
```

官方 Hub（如 `bbs.hk0.cc`）必须带 `tidehub` 构建，否则应用中心按 client 模式运行、发布审核代码缺失，导航里的入口也会被过滤：

```bash
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -tags tidehub -trimpath -ldflags "-s -w" -o tide .
```

## 目录布局

```
/opt/tide/
├── tide               # 可执行文件
├── data/
│   ├── config.json    # 安装后生成，含会话密钥，权限 600
│   ├── tide.db        # SQLite 数据库
│   ├── uploads/       # 上传文件
│   └── plugins/       # 运行时安装的 ZIP 插件（JS 引擎，可选）
└── .admin-initial     # 可选：首装管理员信息（自行妥善保管）
```

进程工作目录必须是 `/opt/tide`，`data/` 是相对路径。

## 首次安装

带桌面与手机真实截图的完整步骤见 [可视化安装教程](INSTALL.md)。

1. 启动服务（见下节）。
2. 浏览器访问站点，自动跳转 `/install`。
3. 选择数据库、填写站点信息与管理员账号。
4. 完成后自动写入 `data/config.json` 并热切换数据库连接。

如需无人值守安装：

```bash
export TIDE_AUTO_INSTALL=1
export TIDE_SITE_NAME="潮汐 Tide"
export TIDE_TAGLINE="让每一次讨论都泛起涟漪"
export TIDE_ADMIN_USER=admin
export TIDE_ADMIN_EMAIL=admin@example.com
export TIDE_ADMIN_PASSWORD='强密码'
```

`TIDE_ADMIN_PASSWORD` 缺省时生成随机密码并输出到日志。

## systemd

`/etc/systemd/system/tide.service`：

```ini
[Unit]
Description=Tide forum
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/tide
ExecStart=/opt/tide/tide
Environment=PORT=3910
Restart=on-failure
RestartSec=3
User=www-data
Group=www-data

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload
systemctl enable --now tide
systemctl status tide
```

使用 PM2 时：

```bash
cd /opt/tide
pm2 start ./tide --name tide
pm2 save
```

## nginx 反向代理

```nginx
server {
    listen 80;
    server_name bbs.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name bbs.example.com;

    ssl_certificate     /etc/letsencrypt/live/bbs.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/bbs.example.com/privkey.pem;

    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:3910;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

旧版 nginx 需要在 `listen` 行直接写 `http2`；较新版本可用独立的 `http2 on;`。若出现 `unknown directive "http2"`，改回 `listen 443 ssl http2;`。

### 反向代理缓存

宝塔默认的 `proxy.conf` 里有全局 `proxy_cache cache_one;`。如果直接沿用到论坛，接口和页面也会被缓存：Go 给 `/api/site` 返回 `Cache-Control: public`，版本号可能被缓存很久，升级后部署脚本核对版本读到旧值，会误判并自动回滚。

只对静态资源开缓存，其余回源：

```nginx
location /uploads/ {
    proxy_pass http://127.0.0.1:3910;
    # 其余 proxy_set_header 与 location / 相同
    proxy_cache cache_one;
    proxy_cache_valid 200 7d;
    proxy_ignore_headers Cache-Control Expires;
}

location /assets/ {
    proxy_pass http://127.0.0.1:3910;
    proxy_cache cache_one;
    proxy_cache_valid 200 30d;
    proxy_ignore_headers Cache-Control Expires;
}

location / {
    proxy_pass http://127.0.0.1:3910;
    proxy_cache off;   # 接口与页面必须回源
}
```

改完执行 `nginx -t && nginx -s reload`，并清一次缓存目录（例如 `/www/server/nginx/proxy_cache_dir/*`）。

## TLS

```bash
certbot certonly --webroot -w /var/www/html -d bbs.example.com
```

确认续期钩子存在（`certbot renew --dry-run`），并在续期后重载 nginx。

## 升级

替换二进制时直接覆盖可能报 `Text file busy`，先写临时文件再原子替换：

```bash
cp tide /opt/tide/tide.new
mv -f /opt/tide/tide.new /opt/tide/tide
pm2 restart tide
```

systemd：

```bash
cp tide /opt/tide/tide.new
mv -f /opt/tide/tide.new /opt/tide/tide
systemctl restart tide
```

升级前备份数据目录。建表与加列由 `AutoMigrate` 完成，数据回填等一次性改动由版本化迁移执行：启动时读 `schema_migrations`，只跑未登记的版本，每条迁移独立事务；迁移失败会阻止启动并列出版本与原因，修好环境后重启即可从该版本重试，不会跳过后续版本。

不提供反向迁移。回滚时换回旧二进制与升级前的数据库备份（SQLite 为 `data/tide.db` 及 `-wal`/`-shm`），两者必须同版本。

推荐用脚本完成「预检 → 备份 → 构建 → 替换 → 重启 → 验证」：

```bash
./scripts/preflight.sh                                  # 版本、文档、测试、类型检查
TIDE_HOST=root@103.236.84.161 ./scripts/deploy-remote.sh
```

`deploy-remote.sh` 在替换前调用 `scripts/backup.sh` 快照数据库（失败即中止），重启后轮询 `/api/readyz`；健康检查连续失败或 `/api/site` 版本与 `VERSION` 不一致时，自动回滚到 `tide.pre-deploy-<时间戳>` 并重启。备份目录默认 `/opt/backup`，可用 `TIDE_BACKUP_DIR` 修改。

## SQLite 备份

```bash
# 一次性快照
sqlite3 /opt/tide/data/tide.db ".backup '/opt/backup/tide-$(date +%F).db'"

# 推荐：使用脚本，备份数据库、附件、配置/插件/主题，并生成校验和
./scripts/backup.sh /opt/tide /opt/backup 14
```

`backup.sh` 会产出 `tide-<时间戳>.db`、`tide-uploads-<时间戳>.tar.gz`、`tide-data-<时间戳>.tar.gz`（含 `config.json`、`plugins/`、`themes/`）以及 `tide-<时间戳>.sha256` 校验清单，并按保留份数清理旧备份。数据库快照后立即执行 `PRAGMA integrity_check`，校验不通过会中止并删除残缺文件。

恢复时先停止服务，再按时间戳回放：

```bash
pm2 stop tide
./scripts/restore.sh /opt/backup 20260101-030000 /opt/tide
pm2 start tide
```

`restore.sh` 会先用校验清单验证完整性、再对备份库执行 `PRAGMA integrity_check`，通过后恢复数据库、附件与配置/插件/主题；覆盖前会把当前库另存为 `data/tide.db.pre-restore-<时间戳>`，误恢复可直接换回。

建议恢复后启动服务并访问 `/api/readyz` 确认依赖正常。本仓库已在生产备份上完整演练过：恢复实例可正常启动、用户与主题行数与生产一致。

在线备份请使用 `.backup`，不要直接复制正在写入的数据库文件。
SQLite 默认已开启 WAL 与 busy_timeout，读写可并发，备份期间无需停站。

crontab 每日 03:30 执行：

```
30 3 * * * /opt/tide/scripts/backup.sh /opt/tide /opt/backup 14 >> /var/log/tide-backup.log 2>&1
```

迁移到 MySQL/PostgreSQL 时，修改 `data/config.json` 的 `db.driver` 与 `db.dsn` 后重启，首次启动会建表，但历史数据需自行迁移。

## 日志与排查

访问日志为结构化输出：`method`、`path`、`status`、`bytes`、`ms`、`ip`。5xx 记 `error`，慢请求记 `warn`，其余记 `debug`。

```bash
# 默认 info：只看到慢请求与 5xx
TIDE_LOG_LEVEL=info /opt/tide/tide -port 3910

# 排查时临时打开逐请求日志
TIDE_LOG_LEVEL=debug TIDE_SLOW_REQUEST_MS=200 /opt/tide/tide -port 3910
```

`TIDE_SLOW_REQUEST_MS` 控制慢请求阈值（默认 500ms）；`/api/health`、`/api/readyz` 与 `/assets/` 静态资源不产生访问日志。

```bash
pm2 logs tide --lines 100
# 或
journalctl -u tide -n 100 --no-pager
```

常见问题：

| 现象 | 原因与处理 |
| --- | --- |
| 首页 500 `frontend unavailable` | 编译时缺少 `webui/dist`，重新构建前端后再 `go build` |
| 一直跳 `/install` | `data/config.json` 不存在或 `installed` 为 false |
| 登录后立即失效 | 反向代理未透传 Cookie，检查 `Host` 与协议头；确认未跨域 |
| `Text file busy` | 用临时文件 + `mv` 替换二进制 |
| 上传 404 | 确认工作目录下存在 `data/uploads`，进程有写权限 |
| 502 | 进程未启动或端口不一致，检查 `config.json` 的 `port` 与 `-port` 参数 |

## 健康检查

```bash
# 进程存活探针
curl -fsS http://127.0.0.1:3910/api/health

# 真实就绪探针：检查数据库连通性与上传目录可写
curl -fsS http://127.0.0.1:3910/api/readyz
```

`/api/readyz` 返回 503 时说明依赖异常，反向代理应摘除该节点流量。

### 自动巡检与告警

`scripts/watchdog.sh` 每两分钟由 systemd timer 执行：先看 `/api/readyz`，异常时 `pm2 restart tide`，5 秒后仍异常就读取后台 SMTP 设置给管理员发邮件，并做 30 分钟冷却。

```bash
install -m 755 scripts/watchdog.sh /opt/tide/scripts/watchdog.sh
cp scripts/systemd/tide-watchdog.service scripts/systemd/tide-watchdog.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now tide-watchdog.timer
DRY_RUN=1 /opt/tide/scripts/watchdog.sh    # 只探活，不重启也不发信
```

### 恢复演练

备份不演练等于没有。每月至少做一次：

```bash
# 1. 取一份旧快照到临时目录
sqlite3 /opt/tide/data/tide.db ".backup /tmp/tide.db"
mkdir -p /tmp/restore/data && cp /tmp/tide.db /tmp/restore/data/tide.db

# 2. 用当前二进制在另一个端口起临时实例
cp /opt/tide/data/config.json /tmp/restore/data/
cd /tmp/restore && /opt/tide/tide -port 3917

# 3. 对照生产数据
sqlite3 /tmp/restore/data/tide.db "select count(*) from topics; select count(*) from users;"
sqlite3 /opt/tide/data/tide.db "select count(*) from topics; select count(*) from users;"
```

计数一致、`/api/readyz` 为 200 即通过；演练结束杀掉临时进程并删除 `/tmp/restore`。

## 维护模式

升级前可在「后台 - 系统设置」开启维护模式：非管理员 API 请求返回 503，站点信息与登录接口保持可用，便于安全替换二进制与数据库迁移。管理员账号不受影响。

## 指标与性能剖析

- `/api/admin/metrics`：管理员会话可访问，输出 Prometheus 文本格式（HTTP 状态码计数、进程运行时长、goroutine、堆内存）。
- `/api/admin/debug/pprof`：管理员会话可访问的 Go 性能剖析端点。

## 数据保留策略

后台「系统设置」中可配置：
- **软删除保留天数**：到期后自动物理清理，0 表示永久保留。
- **审计日志保留天数**：默认 365 天。

内置后台调度器每小时执行清理，同时清理过期会话与邮箱令牌。

## 安全风控

后台「系统设置」中可配置：
- **IP 封禁列表**：逗号分隔，支持 `10.0.*` 通配段，封禁来源请求返回 403。
- **邮箱域名黑名单**：注册时拦截，支持 `*.spam.ru` 通配后缀。

返回 `{"ok":true,"data":{"status":"up"}}` 即正常。
