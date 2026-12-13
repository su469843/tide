#!/usr/bin/env bash
# Tide 健康巡检：每两分钟由 systemd timer 调用一次。
#
# - /api/readyz 正常：静默退出
# - 异常：pm2 重启一次 tide，5 秒后复查
# - 仍异常：记录并发送邮件给管理员（读后台 SMTP 设置，不落盘明文）
# - 30 分钟内不重复发送，避免宕机时刷屏
#
# 用法：
#   scripts/watchdog.sh            # 正常巡检
#   DRY_RUN=1 scripts/watchdog.sh  # 只检查，不重启、不发信
set -euo pipefail

TIDE_URL="${TIDE_WATCHDOG_URL:-http://127.0.0.1:3910/api/readyz}"
TIDE_DB="${TIDE_WATCHDOG_DB:-/opt/tide/data/tide.db}"
STATE_DIR="${TIDE_WATCHDOG_STATE:-/var/lib/tide-watchdog}"
COOLDOWN_SECONDS=$((30 * 60))
DRY_RUN="${DRY_RUN:-0}"

mkdir -p "$STATE_DIR" 2>/dev/null || true
LAST_ALERT_FILE="$STATE_DIR/last-alert"
LOG_FILE="$STATE_DIR/watchdog.log"

log() {
  printf '%s %s\n' "$(date '+%F %T')" "$*" >>"$LOG_FILE" 2>/dev/null || true
}

healthy() {
  local body
  body="$(curl -sS -m 8 -o - -w '\n%{http_code}' "$TIDE_URL" 2>/dev/null || true)"
  local code="${body##*$'\n'}"
  local json="${body%$'\n'*}"
  [[ "$code" == "200" && "$json" == *'"ok":true'* ]]
}

if healthy; then
  exit 0
fi

log "readyz 异常，尝试重启 tide"
[[ "$DRY_RUN" == "1" ]] || pm2 restart tide >/dev/null 2>&1 || true
sleep 5

if healthy; then
  log "重启后恢复"
  exit 0
fi

log "重启后仍异常，准备告警"
if [[ "$DRY_RUN" == "1" ]]; then
  exit 1
fi

now="$(date +%s)"
last="$(cat "$LAST_ALERT_FILE" 2>/dev/null || echo 0)"
if [[ "$last" =~ ^[0-9]+$ ]] && (( now - last < COOLDOWN_SECONDS )); then
  log "告警冷却中，跳过"
  exit 1
fi

python3 - "$TIDE_DB" <<'PY' 2>>"$LOG_FILE" || log "邮件发送失败"
import sqlite3, smtplib, ssl, sys
from email.message import EmailMessage

db = sys.argv[1]
con = sqlite3.connect(db)
con.row_factory = sqlite3.Row

def setting(key, default=""):
    row = con.execute("select value from settings where key = ?", (key,)).fetchone()
    return row["value"] if row and row["value"] else default

if setting("mail.enabled") != "true":
    print("mail disabled")
    sys.exit(0)

host = setting("mail.host")
port = int(setting("mail.port", "465") or 465)
user = setting("mail.username")
password = setting("mail.password")
sender = setting("mail.from") or user
sender_name = setting("mail.from_name", "Tide")
enc = setting("mail.encryption", "ssl").lower()

admin = con.execute("select email from users where role='admin' and email <> '' order by id limit 1").fetchone()
if not admin or not host or not user or not password:
    print("missing mail settings")
    sys.exit(1)

msg = EmailMessage()
msg["Subject"] = "Tide 站点异常：readyz 未恢复"
msg["From"] = f"{sender_name} <{sender}>"
msg["To"] = admin["email"]
msg.set_content(
    "自动巡检发现站点 /api/readyz 异常，已尝试重启 tide，仍未恢复。\n\n"
    "请检查：\n- pm2 logs tide\n- /opt/tide/tide 进程\n- 数据库与 Redis\n"
)

if enc == "ssl":
    with smtplib.SMTP_SSL(host, port, context=ssl.create_default_context(), timeout=15) as smtp:
        smtp.login(user, password)
        smtp.send_message(msg)
else:
    with smtplib.SMTP(host, port, timeout=15) as smtp:
        if enc == "starttls":
            smtp.starttls(context=ssl.create_default_context())
        smtp.login(user, password)
        smtp.send_message(msg)
print("alert sent")
PY

echo "$now" >"$LAST_ALERT_FILE"
log "告警已处理"
exit 1
