#!/bin/sh
# Tide 恢复脚本：从备份目录恢复数据库、附件、配置/插件/主题。
# 用法: ./restore.sh <备份目录> <时间戳> [Tide 目录，默认 /opt/tide]
# 建议先停止 Tide 服务再执行，恢复完成后重新启动：
#   pm2 stop tide && ./restore.sh /opt/backup 20260101-030000 /opt/tide && pm2 start tide
set -eu

BACKUP_DIR="${1:?用法: restore.sh <备份目录> <时间戳> [Tide 目录]}"
STAMP="${2:?缺少备份时间戳，例如 20260101-030000}"
TIDE_DIR="${3:-/opt/tide}"

cd "$BACKUP_DIR"

# 校验和（存在则验证，失败即中止）
if [ -f "tide-$STAMP.sha256" ]; then
    if command -v sha256sum >/dev/null 2>&1; then
        sha256sum -c "tide-$STAMP.sha256"
    elif command -v shasum >/dev/null 2>&1; then
        shasum -a 256 -c "tide-$STAMP.sha256"
    fi
fi

DB_BACKUP="$BACKUP_DIR/tide-$STAMP.db"
if [ -f "$DB_BACKUP" ]; then
    mkdir -p "$TIDE_DIR/data"
    # 恢复前校验备份自身完整性，避免用损坏文件覆盖生产库
    CHECK="$(sqlite3 "$DB_BACKUP" 'PRAGMA integrity_check;')"
    if [ "$CHECK" != "ok" ]; then
        echo "error: backup integrity_check failed: $CHECK" >&2
        exit 1
    fi
    # 覆盖前留存当前库，便于回滚
    if [ -f "$TIDE_DIR/data/tide.db" ]; then
        KEEP="$TIDE_DIR/data/tide.db.pre-restore-$(date +%Y%m%d-%H%M%S)"
        cp "$TIDE_DIR/data/tide.db" "$KEEP"
        echo "current db kept: $KEEP"
    fi
    install -m 0644 "$DB_BACKUP" "$TIDE_DIR/data/tide.db"
    echo "restored db (integrity ok)"
fi

UPLOADS="$BACKUP_DIR/tide-uploads-$STAMP.tar.gz"
if [ -f "$UPLOADS" ]; then
    mkdir -p "$TIDE_DIR/data"
    tar -xzf "$UPLOADS" -C "$TIDE_DIR/data"
    echo "restored uploads"
fi

DATA="$BACKUP_DIR/tide-data-$STAMP.tar.gz"
if [ -f "$DATA" ]; then
    tar -xzf "$DATA" -C "$TIDE_DIR"
    echo "restored data (config/plugins/themes)"
fi

echo "restore done. 请重新启动 Tide 服务使数据库与插件生效。"
