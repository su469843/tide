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
#   TIDE_SKIP_BUILD   设为 1 时跳过打包与编译，仅替换/重启现有二进制
#   TIDE_HEALTH_URL   健康检查地址，默认 http://127.0.0.1:3910/api/health
set -euo pipefail

: "${TIDE_HOST:?需设置 TIDE_HOST，例如 TIDE_HOST=root@1.2.3.4}"

BRANCH="${TIDE_BRANCH:-main}"
REMOTE_SRC="${TIDE_REMOTE_SRC:-/opt/tide-build}"
REMOTE_APP="${TIDE_REMOTE_APP:-/opt/tide}"
PM2_APP="${PM2_APP:-tide}"
PORT="${TIDE_PORT:-22}"
HEALTH_URL="${TIDE_HEALTH_URL:-http://127.0.0.1:3910/api/readyz}"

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
    if ! git rev-parse --verify "origin/$BRANCH" >/dev/null 2>&1; then
        echo "错误：本地缺少 origin/$BRANCH，无法计算增量提交" >&2
        exit 1
    fi
    base="$(git rev-parse "origin/$BRANCH")"
    send_bundle=0
    if [ "$(git rev-parse HEAD)" != "$base" ]; then
        send_bundle=1
    fi

    remote_bundle=""
    if [ "$send_bundle" = "1" ]; then
        bundle="/tmp/tide-deploy-$$.bundle"
        remote_bundle="$REMOTE_SRC/.deploy-$$.bundle"
        trap 'rm -f "$bundle"' EXIT
        git bundle create "$bundle" "$base..$BRANCH" >/dev/null
        "${SCP_CMD[@]}" "$bundle" "$TIDE_HOST:$remote_bundle"
    fi

    "${SSH_CMD[@]}" "$TIDE_HOST" bash -s <<EOF
set -euo pipefail
cd "$REMOTE_SRC"
if [ "$send_bundle" = "1" ]; then
    git fetch -q "$remote_bundle" "$BRANCH":refs/heads/_deploy
    git checkout -q -B "$BRANCH" _deploy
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
go build -trimpath -ldflags "-s -w" -o "$REMOTE_SRC/tide" .
EOF
fi

"${SSH_CMD[@]}" "$TIDE_HOST" REMOTE_APP="$REMOTE_APP" PM2_APP="$PM2_APP" HEALTH_URL="$HEALTH_URL" BUILD_OUT="$REMOTE_SRC/tide" bash -s <<'EOF'
set -euo pipefail
stamp=$(date +%Y%m%d-%H%M%S)
rollback=""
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
    if [ -n "$rollback" ] && [ -f "$rollback" ]; then
        echo "回滚到 $rollback" >&2
        install -m 0755 "$rollback" "$REMOTE_APP/tide"
        pm2 restart "$PM2_APP" --update-env >/dev/null || true
    fi
    exit 1
fi
echo "health ok: $HEALTH_URL"
EOF

echo "部署完成：$TIDE_HOST $REMOTE_APP"
