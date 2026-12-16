#!/usr/bin/env bash
# 文档中心（tide_docs）自动同步脚本：把仓库 docs/ 下 8 篇 Markdown 写入生产插件 KV，重复运行结果一致。
#
# 用法：
#   ./scripts/docs-sync.sh
#   TIDE_BASE_URL=https://bbs.hk0.cc TIDE_COOKIE='tide_sess=<token>' ./scripts/docs-sync.sh
#
# 环境变量：
#   TIDE_BASE_URL   Tide 站点地址，默认 http://127.0.0.1:3910
#   TIDE_DB         SQLite 数据库路径，默认 /opt/tide/data/tide.db（仅无 TIDE_COOKIE 时使用）
#   TIDE_USER_ID    临时会话使用的用户 ID，默认 1（需为管理员）
#   TIDE_COOKIE     已登录的 cookie；传整套 `tide_sess=...` 或仅 token，设置后跳过建临时会话
#
# 依赖：bash、curl、python3；无 TIDE_COOKIE 时还需要 sqlite3 可写的数据库与定时清理之外的写权限。
# 脚本只读取 docs/*.md 与 users 表，不修改任何 Go/TS 源码；临时会话在退出时（含异常）删除。
#
# 同步映射（文件 → slug / 标题 / 分组 / order）：
#   ECOSYSTEM.md   → ecosystem    / 生态入门   / 入门 / 1
#   PLUGINS.md     → plugins      / 插件契约   / 开发 / 2
#   THEMES.md      → themes       / 主题契约   / 开发 / 3
#   API.md         → api          / API 说明   / 开发 / 4
#   INSTALL.md     → install      / 安装与部署 / 部署 / 5
#   DEPLOYMENT.md  → deployment   / 运维与备份 / 部署 / 6
#   APPS.md        → apps         / 应用中心   / 开发 / 7
#   ARCHITECTURE.md→ architecture / 架构说明   / 开发 / 8
set -euo pipefail

TIDE_BASE_URL="${TIDE_BASE_URL:-http://127.0.0.1:3910}"
TIDE_BASE_URL="${TIDE_BASE_URL%/}"
TIDE_DB="${TIDE_DB:-/opt/tide/data/tide.db}"
TIDE_USER_ID="${TIDE_USER_ID:-1}"
TIDE_COOKIE="${TIDE_COOKIE:-}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DOCS_DIR="$ROOT_DIR/docs"

for f in ECOSYSTEM PLUGINS THEMES API INSTALL DEPLOYMENT APPS ARCHITECTURE; do
    if [ ! -r "$DOCS_DIR/$f.md" ]; then
        echo "错误：缺少或无法读取文档 $DOCS_DIR/$f.md" >&2
        exit 1
    fi
done

TMP_DIR="$(mktemp -d)"
TMP_TOKEN=""

cleanup() {
    if [ -n "$TMP_TOKEN" ] && [ -n "${TIDE_DB:-}" ] && [ -f "$TIDE_DB" ]; then
        # 删除本次创建的临时会话；失败也不掩盖原始退出码。
        python3 - "$TIDE_DB" "$TMP_TOKEN" >/dev/null 2>&1 <<'PY' || true
import sqlite3, sys
conn = sqlite3.connect(sys.argv[1], timeout=10)
conn.execute("delete from sessions where token = ?", (sys.argv[2],))
conn.commit()
conn.close()
PY
    fi
    rm -rf "$TMP_DIR"
}
trap cleanup EXIT

if [ -z "$TIDE_COOKIE" ]; then
    if [ ! -r "$TIDE_DB" ]; then
        echo "错误：数据库不可读：$TIDE_DB" >&2
        exit 1
    fi
    # 建临时管理员会话：auth_version 必须与 users 表一致，否则会话校验失败。
    TMP_TOKEN="$(python3 - "$TIDE_DB" "$TIDE_USER_ID" <<'PY'
import datetime, secrets, sqlite3, sys

db, uid = sys.argv[1], int(sys.argv[2])
conn = sqlite3.connect(db, timeout=10)
row = conn.execute(
    "select auth_version from users where id = ?", (uid,)
).fetchone()
if row is None:
    raise SystemExit("user_id=%d 不存在" % uid)
auth_version = row[0] if row[0] is not None else 1
token = secrets.token_hex(32)
now = datetime.datetime.now().astimezone().replace(microsecond=0)
expires = now + datetime.timedelta(hours=1)
conn.execute(
    "insert into sessions (token,user_id,auth_version,expires_at,ip,user_agent,"
    "check_in_day,created_at) values (?,?,?,?,?,?,?,?)",
    (
        token,
        uid,
        auth_version,
        expires.strftime("%Y-%m-%d %H:%M:%S"),
        "127.0.0.1",
        "tide-docs-sync",
        "",
        now.strftime("%Y-%m-%d %H:%M:%S"),
    ),
)
conn.commit()
conn.close()
print(token)
PY
)"
    COOKIE_HEADER="tide_sess=$TMP_TOKEN"
else
    case "$TIDE_COOKIE" in
        tide_sess=*) COOKIE_HEADER="$TIDE_COOKIE" ;;
        *)           COOKIE_HEADER="tide_sess=$TIDE_COOKIE" ;;
    esac
fi

PAYLOAD="$TMP_DIR/payload.json"

# 读取文档、改写相对 .md 链接、生成 PUT body。
python3 - "$DOCS_DIR" "$PAYLOAD" <<'PY'
import json, os, re, sys

docs_dir, out_path = sys.argv[1], sys.argv[2]

# file, slug, title, group, order, summary
DOCS = [
    ("ECOSYSTEM.md",    "ecosystem",    "生态入门",  "入门", 1, "插件与主题的新手路线与速查"),
    ("PLUGINS.md",      "plugins",      "插件契约",  "开发", 2, "JS 运行时插件能力、钩子、页面块与权限"),
    ("THEMES.md",       "themes",       "主题契约",  "开发", 3, "主题令牌、设置项、资源与预览"),
    ("API.md",          "api",          "API 说明",  "开发", 4, "公开接口、认证、内容、管理、插件接口"),
    ("INSTALL.md",      "install",      "安装与部署", "部署", 5, "安装、数据库、反向代理与首装向导"),
    ("DEPLOYMENT.md",   "deployment",   "运维与备份", "部署", 6, "反向代理、PM2/Systemd、升级与备份"),
    ("APPS.md",         "apps",         "应用中心",  "开发", 7, "开发者上架、版本通道与下载分发"),
    ("ARCHITECTURE.md", "architecture", "架构说明",  "开发", 8, "进程结构、数据流与关键模块"),
]

SLUG_BY_FILE = {f.lower(): slug for f, slug, *_ in DOCS}
LINK_RE = re.compile(r"\]\(([^)\s]+)\)")


def slugify(name: str) -> str:
    s = name.strip().lower()
    s = re.sub(r"[^a-z0-9\u4e00-\u9fa5_-]+", "-", s).strip("-")
    return s


def rewrite_links(body: str) -> str:
    def repl(match: re.Match) -> str:
        target = match.group(1)
        # 外链、锚点、站点绝对路径不改写。
        if re.match(r"^(https?:)?//", target, re.I) or target.startswith("/") or target.startswith("#"):
            return match.group(0)
        # 只处理相对 .md 链接，保留 #anchor。
        path, sep, anchor = target.partition("#")
        base = path.rsplit("/", 1)[-1]
        if not base.lower().endswith(".md"):
            return match.group(0)
        key = base.lower()
        if key == "readme.md":
            new = "/p/tide_docs"
        elif key in SLUG_BY_FILE:
            new = "/p/tide_docs?slug=" + SLUG_BY_FILE[key]
        else:
            new = "/p/tide_docs?slug=" + slugify(base[:-3])
        if sep:
            new += "#" + anchor
        return "](" + new + ")"

    return LINK_RE.sub(repl, body)


payload = {"docs": []}
for filename, slug, title, group, order, summary in DOCS:
    with open(os.path.join(docs_dir, filename), "r", encoding="utf-8") as fh:
        body = fh.read()
    payload["docs"].append({
        "slug": slug,
        "title": title,
        "group": group,
        "order": order,
        "summary": summary,
        "body": rewrite_links(body),
    })

with open(out_path, "w", encoding="utf-8") as fh:
    json.dump(payload, fh, ensure_ascii=False)
print(len(payload["docs"]))
PY
DOC_COUNT="$(python3 -c 'import json,sys; print(len(json.load(open(sys.argv[1], encoding="utf-8"))["docs"]))' "$PAYLOAD")"

RESP_FILE="$TMP_DIR/response.json"
HTTP_CODE="$(curl -sS -m 30 -o "$RESP_FILE" -w '%{http_code}' \
    -X PUT "$TIDE_BASE_URL/api/plugins/tide_docs/admin/settings" \
    -H 'Content-Type: application/json' \
    -H "Cookie: $COOKIE_HEADER" \
    --data-binary "@$PAYLOAD")" || {
    echo "错误：请求 $TIDE_BASE_URL 失败" >&2
    exit 1
}

if [ "$HTTP_CODE" != "200" ]; then
    echo "错误：同步失败，HTTP $HTTP_CODE" >&2
    cat "$RESP_FILE" >&2
    echo >&2
    exit 1
fi

# 校验响应与写入篇数。
python3 - "$RESP_FILE" "$DOC_COUNT" <<'PY'
import json, sys

resp_path, expected = sys.argv[1], int(sys.argv[2])
try:
    data = json.load(open(resp_path, encoding="utf-8"))
except Exception as exc:
    raise SystemExit("错误：响应不是合法 JSON：%s" % exc)
if not data.get("ok") or not (data.get("data") or {}).get("saved"):
    raise SystemExit("错误：服务端未确认保存：%s" % json.dumps(data, ensure_ascii=False))
accepted = int((data.get("data") or {}).get("accepted") or 0)
if accepted != expected:
    raise SystemExit("错误：期望保存 %d 篇，服务端接受 %d 篇" % (expected, accepted))
print("docs-sync: 已保存 %d 篇文档" % accepted)
PY

# 用列表接口复核篇数（临时会话仍有效）。
LIST_FILE="$TMP_DIR/list.json"
LIST_CODE="$(curl -sS -m 30 -o "$LIST_FILE" -w '%{http_code}' \
    -H "Cookie: $COOKIE_HEADER" \
    "$TIDE_BASE_URL/api/plugins/tide_docs/list")" || true
if [ "$LIST_CODE" = "200" ]; then
    python3 - "$LIST_FILE" "$DOC_COUNT" <<'PY' || true
import json, sys

items = (json.load(open(sys.argv[1], encoding="utf-8")).get("data") or {}).get("items") or []
print("docs-sync: 列表接口返回 %d 篇" % len(items))
PY
fi
