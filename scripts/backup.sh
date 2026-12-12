#!/bin/sh
# Tide 备份脚本：SQLite 在线快照 + 附件 + 配置/插件/主题打包。
# 用法: ./backup.sh /opt/tide /opt/backup [保留份数，默认 14]
# 建议 crontab 每日执行: 30 3 * * * /opt/tide/scripts/backup.sh /opt/tide /opt/backup 14
set -eu

TIDE_DIR="${1:-/opt/tide}"
BACKUP_DIR="${2:-/opt/backup}"
KEEP="${3:-14}"
DB_FILE="$TIDE_DIR/data/tide.db"
STAMP="$(date +%Y%m%d-%H%M%S)"
FILES=""

mkdir -p "$BACKUP_DIR"

if [ -f "$DB_FILE" ]; then
    # .backup 在线快照，避免复制到写入中的数据库文件
    sqlite3 "$DB_FILE" ".backup '$BACKUP_DIR/tide-$STAMP.db'"
    CHECK="$(sqlite3 "$BACKUP_DIR/tide-$STAMP.db" 'PRAGMA integrity_check;')"
    if [ "$CHECK" != "ok" ]; then
        echo "error: integrity_check failed: $CHECK" >&2
        rm -f "$BACKUP_DIR/tide-$STAMP.db"
        exit 1
    fi
    echo "db snapshot: $BACKUP_DIR/tide-$STAMP.db (integrity ok)"
    FILES="$FILES tide-$STAMP.db"
else
    echo "warn: $DB_FILE not found, skip db snapshot" >&2
fi

if [ -d "$TIDE_DIR/data/uploads" ]; then
    # 缩略图缓存可随时重建，不纳入备份。
    tar -czf "$BACKUP_DIR/tide-uploads-$STAMP.tar.gz" -C "$TIDE_DIR/data" --exclude='uploads/.thumbs' uploads
    echo "uploads archive: $BACKUP_DIR/tide-uploads-$STAMP.tar.gz"
    FILES="$FILES tide-uploads-$STAMP.tar.gz"
fi

# 配置、运行时插件与主题包（库与附件已单独处理，这里排除避免重复与体积膨胀）
if [ -d "$TIDE_DIR/data" ]; then
    tar -czf "$BACKUP_DIR/tide-data-$STAMP.tar.gz" -C "$TIDE_DIR" \
        --exclude='data/tide.db' \
        --exclude='data/uploads' \
        --exclude='data/plugins/.staging-*' \
        --exclude='data/themes/.staging-*' \
        data
    echo "data archive: $BACKUP_DIR/tide-data-$STAMP.tar.gz"
    FILES="$FILES tide-data-$STAMP.tar.gz"
fi

# 校验和，恢复前可用 sha256sum -c 验证
if [ -n "$FILES" ]; then
    if command -v sha256sum >/dev/null 2>&1; then
        ( cd "$BACKUP_DIR" && sha256sum $FILES > "tide-$STAMP.sha256" )
    elif command -v shasum >/dev/null 2>&1; then
        ( cd "$BACKUP_DIR" && shasum -a 256 $FILES > "tide-$STAMP.sha256" )
    fi
    [ -f "$BACKUP_DIR/tide-$STAMP.sha256" ] && echo "checksums: $BACKUP_DIR/tide-$STAMP.sha256"
fi

# 按保留份数清理最旧的备份
prune() {
    pattern="$1"
    ls -1t "$BACKUP_DIR"/$pattern 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r f; do
        echo "prune old backup: $f"
        rm -f "$f"
    done
}
prune 'tide-*.db'
prune 'tide-uploads-*.tar.gz'
prune 'tide-data-*.tar.gz'
prune 'tide-*.sha256'

echo "backup done: $STAMP"
