# Tide 可视化安装教程

本文适用于 Tide 0.32.x，覆盖 SQLite、MySQL、PostgreSQL、PM2、systemd、HTTPS、备份、升级与回滚。截图采集自 0.9.5 的安装页面，提交为 `101c702`，安装步骤与当前版本一致。

## 1. 准备环境

运行 Tide 只需 Linux x86_64 或 arm64、一个可写数据目录。构建源码时需要 Go 1.25+、Node.js 20+ 和 npm；直接运行发布二进制时不需要这些构建工具。

以下示例使用 `/opt/tide` 作为工作目录。工作目录决定了 `data/config.json`、SQLite 数据库和上传文件的位置。

```bash
# 创建应用目录
mkdir -p /opt/tide/data

# 进入应用目录
cd /opt/tide
```

从官方仓库发布页获取对应平台的二进制：

```text
https://gitea.com/xkd/bbs/releases
```

也可以从源码构建：

```bash
# 构建前端
cd webui
npm ci
npx tsc -b
npm run build

# 构建内嵌前端资源的 Go 二进制
cd ..
# 标准构建包含核心与 JS 插件运行时
go build -trimpath -o tide .

# 也可使用 Makefile
make build
```

启动前检查：

```bash
# 确认二进制具有执行权限
chmod 755 /opt/tide/tide

# 确认数据目录可写
test -w /opt/tide/data
```

### 1.1 使用 Docker 部署（可选）

仓库自带 `Dockerfile`，用多阶段构建把前端内嵌进静态二进制，运行在精简的 alpine 上，以非 root（uid 10001）运行，数据持久化在 `/app/data`。

预构建镜像的标签与发布节奏见仓库 Release；本地构建时标签应等于 `VERSION`。镜像名为 `docker.io/xkd/tide`：

```bash
# 构建本地镜像
docker build -t docker.io/xkd/tide:0.31.0 .

# 或用脚本构建，支持多架构并推送到仓库
IMAGE=docker.io/xkd/tide TAG=0.31.0 PUSH=1 ./scripts/docker-build.sh
```

运行容器：

```bash
mkdir -p /opt/tide/data
docker run -d --name tide --restart unless-stopped \
  -p 3910:3910 \
  -v /opt/tide/data:/app/data \
  -e TZ=Asia/Shanghai \
  docker.io/xkd/tide:0.31.0
```

或使用自带的 `docker-compose.yml`：

```bash
docker compose up -d
```

要点：

- `-v /opt/tide/data:/app/data` 必须挂载，数据库、上传文件与运行时插件都在里面。
- 首次启动访问 `http://服务器地址:3910/install` 完成安装向导（见第 3 节起）。
- 镜像自带健康检查，`docker ps` 的 STATUS 显示 `healthy` 即正常（约 20 秒后）。
- 升级时拉取新版本后重建容器，数据在挂载卷中不受影响。

## 2. 启动 Tide

先以前台方式验证：

```bash
# 在应用工作目录启动并监听 3910
cd /opt/tide
./tide -port 3910
```

看到 `潮汐社区启动于 http://0.0.0.0:3910 (installed=false)` 后，在浏览器访问 `http://服务器地址:3910/install`。公网部署建议仅监听本机或由防火墙限制 3910，再通过 HTTPS 反向代理访问。

## 3. 步骤一：选择数据库

![Tide 0.9.5 桌面端数据库选择页，默认选择 SQLite](assets/install/01-database-desktop.png)

### SQLite：个人站点与快速部署

默认路径为 `data/tide.db`，位于 Tide 工作目录下。确认进程对 `data` 目录有读写权限，然后点击「继续配置」。SQLite 不需要账号、密码或单独数据库服务。

### MySQL

1. 创建独立数据库和账号，为账号授予该库的必要权限。
2. 在安装页选择 MySQL，填写主机、端口、数据库名、用户名和密码。
3. 点击「测试连接」，看到「当前参数连接成功」后继续。

```sql
CREATE DATABASE tide CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'tide'@'localhost' IDENTIFIED BY '请替换为独立强密码';
GRANT ALL PRIVILEGES ON tide.* TO 'tide'@'localhost';
```

默认端口为 `3306`。数据库主机不要填写页面地址；应填写 MySQL 服务地址。

### PostgreSQL

1. 创建独立数据库和账号。
2. 在安装页选择 PostgreSQL，填写连接参数并测试。
3. 测试通过后继续。

```sql
CREATE USER tide WITH PASSWORD '请替换为独立强密码';
CREATE DATABASE tide OWNER tide;
```

默认端口为 `5432`。请确认 PostgreSQL 的 `pg_hba.conf` 允许 Tide 所在主机使用密码认证。

修改任何数据库字段后，之前的连接测试结果会失效，需要重新测试。连接失败时检查地址、端口、库名、账号权限和网络策略；页面与接口错误不会返回数据库密码或完整连接串。

## 4. 步骤二：站点与管理员

![Tide 0.9.5 桌面端站点信息和管理员账号配置页](assets/install/02-site-admin-desktop.png)

填写站点名称、标语、管理员用户名、邮箱和密码。管理员密码至少 8 位，建议使用独立的随机强密码。两次密码一致后点击「完成安装」。

安装期间会创建数据表、初始版块、欢迎主题和管理员账号。请保持页面打开，避免重复点击或同时从多个浏览器提交安装。

移动端使用相同的两步流程：

![Tide 0.9.5 移动端站点与管理员配置页](assets/install/03-site-mobile.png)

## 5. 完成并验证

![Tide 0.9.5 安装完成页](assets/install/04-complete-desktop.png)

看到「站点已完成安装」后点击「进入社区」，使用刚创建的管理员账号登录。然后在服务器执行：

```bash
# 检查进程健康
curl -fsS http://127.0.0.1:3910/api/health

# 检查站点安装状态和版本
curl -fsS http://127.0.0.1:3910/api/site
```

健康接口应返回 `{"ok":true,"data":{"status":"up"}}`，站点接口中的 `installed` 应为 `true`。

安装会生成 `data/config.json`，其中包含会话密钥和数据库连接信息。请限制读取权限并纳入加密备份：

```bash
# 限制配置文件仅所有者可读写
chmod 600 /opt/tide/data/config.json
```

## 6. 使用 PM2 常驻运行

```bash
# 在正确工作目录启动
cd /opt/tide
pm2 start ./tide --name tide -- -port 3910

# 保存进程列表
pm2 save

# 查看运行状态
pm2 status tide
```

## 7. 使用 systemd 常驻运行

创建 `/etc/systemd/system/tide.service`：

```ini
[Unit]
Description=Tide forum
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/opt/tide
ExecStart=/opt/tide/tide -port 3910
Restart=on-failure
RestartSec=3
User=www-data
Group=www-data
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/opt/tide/data

[Install]
WantedBy=multi-user.target
```

确保服务账号拥有应用目录和数据目录的适当权限，然后启动：

```bash
# 加载服务配置并启动
systemctl daemon-reload
systemctl enable --now tide

# 查看状态和最近日志
systemctl status tide
journalctl -u tide -n 100 --no-pager
```

## 8. 配置 HTTPS 反向代理

以下 nginx 示例将 `bbs.example.com` 转发到本机 3910。WebSocket 请求头用于兼容实时功能；`proxy_buffering off` 和读取超时用于后续聊天 SSE。

```nginx
server {
    listen 80;
    server_name bbs.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name bbs.example.com;

    ssl_certificate /etc/letsencrypt/live/bbs.example.com/fullchain.pem;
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
        proxy_set_header Connection $connection_upgrade;
        proxy_buffering off;
        proxy_read_timeout 75s;
    }
}
```

在 http 块中定义连接映射；没有 WebSocket 时返回 `upgrade`，有 Upgrade 请求头时原样传递：

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
}
```

申请证书并重载 nginx：

```bash
# 使用 webroot 申请证书
certbot certonly --webroot -w /var/www/html -d bbs.example.com

# 检查 nginx 配置
nginx -t

# 配置有效后重载
systemctl reload nginx
```

最后通过 `https://bbs.example.com/api/health` 验证 HTTPS、登录 Cookie 和站点页面。证书续期后应重载 nginx。

## 9. 备份

备份范围包括数据库、`data/config.json` 和 `data/uploads`。SQLite 在线备份使用 `.backup`：

```bash
# 创建备份目录
mkdir -p /opt/tide-backups

# 在线备份 SQLite 数据库
sqlite3 /opt/tide/data/tide.db ".backup '/opt/tide-backups/tide-2026-12-04.db'"

# 归档配置和上传文件
tar -C /opt/tide/data -czf /opt/tide-backups/files-2026-12-04.tar.gz config.json uploads
```

MySQL 使用 `mysqldump`，PostgreSQL 使用 `pg_dump`。请将备份复制到另一台受控存储，并定期执行恢复演练。

## 10. 检查、升级与回滚

后台「系统更新」读取 Gitea 正式版本，只提示是否有更新，不会自动替换运行中的程序。也可以直接请求管理接口：

```bash
# 将管理员会话 Cookie 写入 COOKIE 变量后检查更新
curl -fsS -H "Cookie: $COOKIE" https://bbs.example.com/api/admin/update
```

返回字段包括 `currentVersion`、`latestVersion`、`updateAvailable`、`releaseUrl`、`notes` 与 `publishedAt`。确认 `updateAvailable=true` 后，从发布页下载对应平台的二进制和 `checksums.txt`。

升级按以下顺序执行：

```bash
# 1. 记录当前版本，便于回滚
/opt/tide/tide -version || true

# 2. 备份数据库、配置和上传文件
mkdir -p /opt/tide-backups
sqlite3 /opt/tide/data/tide.db ".backup '/opt/tide-backups/tide-before-upgrade.db'"
tar -C /opt/tide/data -czf /opt/tide-backups/files-before-upgrade.tar.gz config.json uploads

# 3. 校验下载文件，并先写入临时路径
sha256sum /tmp/tide-linux-amd64
chmod 755 /tmp/tide-linux-amd64
mv /tmp/tide-linux-amd64 /opt/tide/tide.new

# 4. 原子替换并重启
mv /opt/tide/tide.new /opt/tide/tide

# PM2 部署使用此命令
pm2 restart tide

# systemd 部署使用此命令
systemctl restart tide

# 5. 验证健康接口与首页
curl -fsS http://127.0.0.1:3910/api/health
curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3910/
```

数据库结构由启动迁移自动补齐。升级后登录后台检查站点设置、插件启停、上传与审核配置；保留旧二进制与升级前备份，至少观察一个完整业务周期。

回滚时停止服务，恢复该版本对应的二进制和数据库备份，再启动并验证健康接口。配置和上传文件按发布说明恢复；新增表可以在旧版本不需要时保留。

```bash
# PM2 回滚后重启
pm2 restart tide

# systemd 回滚后重启
systemctl restart tide

# 验证回滚结果
curl -fsS http://127.0.0.1:3910/api/health
```

```bash
# PM2 回滚后重启
pm2 restart tide

# systemd 回滚后重启
systemctl restart tide

# 验证回滚结果
curl -fsS http://127.0.0.1:3910/api/health
```

## 11. 截图采集记录

| 图片 | 版本与提交 | 浏览器 | 页面 | 视口 | 采集日期 |
| --- | --- | --- | --- | --- | --- |
| `01-database-desktop.png` | 0.9.5 / `101c702` | Chromium headless | `/install` 数据库步骤 | 1440×1000 | 2026-12-04 |
| `02-site-admin-desktop.png` | 0.9.5 / `101c702` | Chromium headless | `/install` 站点与管理员步骤 | 1440×1000 | 2026-12-04 |
| `03-site-mobile.png` | 0.9.5 / `101c702` | Chromium headless | `/install` 站点与管理员步骤 | 390×844 | 2026-12-04 |
| `04-complete-desktop.png` | 0.9.5 / `101c702` | Chromium headless | `/install` 完成状态 | 1440×1000 | 2026-12-04 |

截图使用 `demo@example.com` 和演示密码，密码均以掩码显示；没有真实 Cookie、服务器地址或部署凭据。安装向导步骤或视觉变化时，应重新采集并检查本文全部图片。
