#!/usr/bin/env bash
# Tide 远端一键部署：本地打包未推送提交 → 传到服务器源码目录 → 编译 → 备份旧二进制 → 热替换 → 重启 PM2 → 健康检查。
# 依赖：本地 git；服务器源码目录（默认 /opt/tide-build）与运行目录（默认 /opt/tide）已就绪，PM2 管理目标进程。
#
# 用法：
#   TIDE_HOST=root@example.com \
#   TIDE_REMOTE_SRC=/opt/tide-build TIDE_REMOTE_APP=/opt/tide PM2_APP=tide \
#   ./scripts/deploy-remote.sh
#
# 可选环境变量：
#   TIDE_PORT         SSH 端口，默认 22
#   TIDE_SSH_KEY      SSH 私钥路径（ssh -i）
#   TIDE_SSHPASS_FILE 密码文件路径（无密钥时用 sshpass -f 读取）
#   TIDE_BRANCH       部署分支，默认 main
#   TIDE_EDITION      构建类型：client（默认，开源版，不含发布/审核代码）或 hub（官方站）
#   TIDE_SKIP_BUILD   设为 1 时跳过打包与编译，仅替换/重启现有二进制
#   TIDE_HEALTH_URL   健康检查地址，默认 http://127.0.0.1:3910/api/readyz
#   TIDE_SITE_URL    用于部署后核对版本号，默认 http://127.0.0.1:3910/api/site
#   TIDE_META_URL    用于部署后核对构建类型，默认 http://127.0.0.1:3910/api/plugins/app-center/meta
#   TIDE_BACKUP_DIR   部署前数据库快照目录，默认 /opt/backup
#   TIDE_SKIP_BACKUP  设为 1 时跳过部署前备份（不建议）
set -euo pipefail

: "${TIDE_HOST:?需设置 TIDE_HOST，例如 TIDE_HOST=root@1.2.3.4}"

BRANCH="${TIDE_BRANCH:-main}"
REMOTE_SRC="${TIDE_REMOTE_SRC:-/opt/tide-build}"
REMOTE_APP="${TIDE_REMOTE_APP:-/opt/tide}"
PM2_APP="${PM2_APP:-tide}"
PORT="${TIDE_PORT:-22}"
HEALTH_URL="${TIDE_HEALTH_URL:-http://127.0.0.1:3910/api/readyz}"
SITE_URL="${TIDE_SITE_URL:-http://127.0.0.1:3910/api/site}"
BACKUP_DIR="${TIDE_BACKUP_DIR:-/opt/backup}"
EDITION="${TIDE_EDITION:-client}"
case "$EDITION" in
    client) BUILD_TAGS="" ;;
    hub)    BUILD_TAGS="-tags tidehub" ;;
    *) echo "错误：TIDE_EDITION 只支持 client 或 hub" >&2; exit 1 ;;
esac
META_URL="${TIDE_META_URL:-http://127.0.0.1:3910/api/plugins/app-center/meta}"

SSH_OPTS=(-p "$PORT" -o StrictHostKeyChecking=accept-new)
if [ -n "${TIDE_SSH_KEY:-}" ]; then
    SSH_OPTS+=(-i "$TIDE_SSH_KEY")
fi

SSH_CMD=(ssh "${SSH_OPTS[@]}")
SCP_CMD=(scp -P "$PORT" -o StrictHostKeyChecking=accept-new)
if [ -n "${TIDE_SSH_KEY:-}" ]; then
    SCP_CMD=("${SCP_CMD[@]}" -i "$TIDE_SSH_KEY")
fi
if [ -n "${TIDE_SSHPASS_FILE:-}" ]; then
    command -v sshpass >/dev/null 2>&1 || { echo "错误：未安装 sshpass" >&2; exit 1; }
    SSH_CMD=(sshpass -f "$TIDE_SSHPASS_FILE" "${SSH_CMD[@]}")
    SCP_CMD=(sshpass -f "$TIDE_SSHPASS_FILE" "${SCP_CMD[@]}")
fi

SRC_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$SRC_DIR"

if [ "${TIDE_SKIP_BUILD:-0}" != "1" ]; then
    local_head="$(git rev-parse HEAD)"
    # 以远端源码目录实际所在提交为基准，而不是本地 origin —— 推送后再部署时 origin 已等于 HEAD，
    # 只看 origin 会误判“无需传输”，导致远端用旧代码构建。
    remote_head="$("${SSH_CMD[@]}" "$TIDE_HOST" "cd '$REMOTE_SRC' 2>/dev/null && git rev-parse HEAD 2>/dev/null" || true)"
    send_bundle=0
    base=""
    if [ "$remote_head" != "$local_head" ]; then
        send_bundle=1
        if [ -n "$remote_head" ]; then
            base="$remote_head"
        else
            base="$(git rev-list --max-parents=0 HEAD | head -1)"
        fi
    fi

    remote_bundle=""
    if [ "$send_bundle" = "1" ]; then
        bundle="/tmp/tide-deploy-$$.bundle"
        remote_bundle="$REMOTE_SRC/.deploy-$$.bundle"
        trap 'rm -f "$bundle"' EXIT
        git bundle create "$bundle" "$base..HEAD" >/dev/null
        "${SCP_CMD[@]}" "$bundle" "$TIDE_HOST:$remote_bundle"
    fi

    "${SSH_CMD[@]}" "$TIDE_HOST" bash -s <<EOF
set -euo pipefail
mkdir -p "$REMOTE_SRC"
if [ ! -d "$REMOTE_SRC/.git" ]; then
    git init -q "$REMOTE_SRC"
fi
cd "$REMOTE_SRC"
if [ "$send_bundle" = "1" ]; then
    git fetch -q "$remote_bundle" HEAD:refs/heads/_deploy
    git checkout -q -f -B "$BRANCH" _deploy
    rm -f "$remote_bundle"
    push_remote=""
    if git remote get-url origin >/dev/null 2>&1; then
        push_remote=origin
    elif git remote get-url gitea >/dev/null 2>&1; then
        push_remote=gitea
    fi
    if [ -n "\$push_remote" ]; then
        git push -q "\$push_remote" "$BRANCH":"$BRANCH" || echo "warn: 推送 \$push_remote 失败，已跳过（不影响本次部署）" >&2
    fi
fi
export PATH=/usr/local/go/bin:\$PATH
export GOTOOLCHAIN=local GOFLAGS=-mod=mod CGO_ENABLED=0 GOOS=linux GOARCH=amd64
export GOPROXY=https://goproxy.cn,direct GOSUMDB=off
( cd webui && npm ci --no-audit --no-fund && npm run build )
go build -trimpath -ldflags "-s -w" $BUILD_TAGS -o "$REMOTE_SRC/tide" .
EOF
fi

"${SSH_CMD[@]}" "$TIDE_HOST" REMOTE_APP="$REMOTE_APP" REMOTE_SRC="$REMOTE_SRC" PM2_APP="$PM2_APP" \
    HEALTH_URL="$HEALTH_URL" SITE_URL="$SITE_URL" BACKUP_DIR="$BACKUP_DIR" \
    EDITION="$EDITION" META_URL="$META_URL" \
    SKIP_BACKUP="${TIDE_SKIP_BACKUP:-0}" BUILD_OUT="$REMOTE_SRC/tide" bash -s <<'EOF'
set -euo pipefail

stamp=$(date +%Y%m%d-%H%M%S)
rollback=""

rollback_and_exit() {
    if [ -n "$rollback" ] && [ -f "$rollback" ]; then
        echo "回滚到 $rollback" >&2
        install -m 0755 "$rollback" "$REMOTE_APP/tide"
        pm2 restart "$PM2_APP" --update-env >/dev/null || true
    else
        echo "没有可回滚的旧二进制" >&2
    fi
    exit 1
}

# 部署前数据库快照：失败即中止，避免在无备份的情况下替换二进制。
if [ "$SKIP_BACKUP" = "1" ]; then
    echo "warn: 已按 TIDE_SKIP_BACKUP=1 跳过部署前备份" >&2
else
    backup_script=""
    for candidate in "$REMOTE_SRC/scripts/backup.sh" "$REMOTE_APP/scripts/backup.sh"; do
        if [ -x "$candidate" ]; then backup_script="$candidate"; break; fi
    done
    if [ -z "$backup_script" ]; then
        echo "error: 未找到 backup.sh，无法在部署前备份数据库（可用 TIDE_SKIP_BACKUP=1 强制跳过）" >&2
        exit 1
    fi
    echo "部署前备份：$backup_script -> $BACKUP_DIR"
    if ! sh "$backup_script" "$REMOTE_APP" "$BACKUP_DIR" 14; then
        echo "error: 备份失败，已中止部署（可用 TIDE_SKIP_BACKUP=1 强制跳过）" >&2
        exit 1
    fi
fi

if [ -f "$REMOTE_APP/tide" ]; then
    rollback="$REMOTE_APP/tide.pre-deploy-$stamp"
    cp "$REMOTE_APP/tide" "$rollback"
fi
install -m 0755 "$BUILD_OUT" "$REMOTE_APP/tide"
cd "$REMOTE_APP"
pm2 restart "$PM2_APP" --update-env >/dev/null
pm2 status "$PM2_APP" || true

ready=0
for _ in $(seq 1 20); do
    if wget -qO- "$HEALTH_URL" >/dev/null 2>&1; then ready=1; break; fi
    if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then ready=1; break; fi
    sleep 1
done

if [ "$ready" != "1" ]; then
    echo "健康检查失败：$HEALTH_URL" >&2
    rollback_and_exit
fi
echo "health ok: $HEALTH_URL"

# 版本一致性：构建产物内嵌的 VERSION 必须与运行中站点一致，防止「代码更新了但版本号没跟上」。
expected=""
if [ -f "$REMOTE_SRC/VERSION" ]; then
    expected=$(tr -d '[:space:]' < "$REMOTE_SRC/VERSION")
fi
actual=""
if command -v python3 >/dev/null 2>&1; then
    actual=$(curl -fsS "$SITE_URL" 2>/dev/null | python3 -c 'import sys,json; print(json.load(sys.stdin).get("data",{}).get("version",""))' 2>/dev/null || true)
fi
if [ -z "$actual" ]; then
    # /api/site 中主题对象也带 version（可能为空），这里只取数字开头的最后一个匹配。
    actual=$(curl -fsS "$SITE_URL" 2>/dev/null | grep -o '"version":"[0-9][^"]*"' | tail -1 | cut -d'"' -f4 || true)
fi
if [ -z "$expected" ]; then
    echo "warn: 未找到 $REMOTE_SRC/VERSION，跳过版本核对" >&2
elif [ "$actual" != "$expected" ]; then
    echo "版本不一致：期望 $expected，线上 $actual（$SITE_URL）" >&2
    rollback_and_exit
else
    echo "version ok: $actual"
fi

# 构建类型核对：防止漏传 TIDE_EDITION=hub 导致官方站部署成开源客户端，
# 或开源用户误用 hub 构建。部署后立即检查 /meta 的 edition 字段。
actual_edition=""
if command -v python3 >/dev/null 2>&1; then
    actual_edition=$(curl -fsS "$META_URL" 2>/dev/null | python3 -c 'import sys,json; print(json.load(sys.stdin).get("data",{}).get("edition",""))' 2>/dev/null || true)
fi
if [ -z "$actual_edition" ]; then
    echo "warn: 无法读取应用中心构建类型（$META_URL），跳过核对" >&2
elif [ "$actual_edition" != "$EDITION" ]; then
    echo "构建类型不一致：期望 $EDITION，线上 $actual_edition" >&2
    rollback_and_exit
else
    echo "edition ok: $actual_edition"
fi
EOF

echo "部署完成：$TIDE_HOST $REMOTE_APP"
