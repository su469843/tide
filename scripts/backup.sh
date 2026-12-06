#!/bin/sh
# Tide 备份脚本：SQLite 在线快照 + 附件目录打包。
# 用法: ./backup.sh /opt/tide /opt/backup [保留份数，默认 14]
# 建议 crontab 每日执行: 30 3 * * * /opt/tide/scripts/backup.sh /opt/tide /opt/backup 14
set -eu

TIDE_DIR="${1:-/opt/tide}"
BACKUP_DIR="${2:-/opt/backup}"
KEEP="${3:-14}"
DB_FILE="$TIDE_DIR/data/tide.db"
STAMP="$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR"

if [ -f "$DB_FILE" ]; then
    # .backup 在线快照，避免复制到写入中的数据库文件
    sqlite3 "$DB_FILE" ".backup '$BACKUP_DIR/tide-$STAMP.db'"
    echo "db snapshot: $BACKUP_DIR/tide-$STAMP.db"
else
    echo "warn: $DB_FILE not found, skip db snapshot" >&2
fi

if [ -d "$TIDE_DIR/data/uploads" ]; then
    tar -czf "$BACKUP_DIR/tide-uploads-$STAMP.tar.gz" -C "$TIDE_DIR/data" uploads
    echo "uploads archive: $BACKUP_DIR/tide-uploads-$STAMP.tar.gz"
fi

# 按保留份数清理最旧的备份
ls -1t "$BACKUP_DIR"/tide-*.db 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r f; do
    echo "prune old backup: $f"
    rm -f "$f"
done
ls -1t "$BACKUP_DIR"/tide-uploads-*.tar.gz 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r f; do
    echo "prune old uploads: $f"
    rm -f "$f"
done

echo "backup done: $STAMP"
