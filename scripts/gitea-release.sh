#!/usr/bin/env bash
# 把当前 VERSION 对应的 dist/tide 与 SHA256SUMS 发布到 Gitea Release。
#
# 用法：
#   ./scripts/gitea-release.sh <tag>      # 例如 v0.30.0；省略则用 v$(cat VERSION)
#   DRY_RUN=1 ./scripts/gitea-release.sh  # 只打印将要做的事
#
# 令牌读取顺序：$GITEA_TOKEN_FILE（默认 /root/.config/tide/gitea.token）。
# 不要提交令牌，也不要把令牌写进仓库文件。
#
# 构建产物：dist/tide（client 构建）与 dist/SHA256SUMS（由本脚本按发布附件名生成）。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

die() { printf '错误：%s\n' "$1" >&2; exit 1; }
info() { printf '  %s\n' "$1"; }

VERSION="$(tr -d '[:space:]' < VERSION)"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "VERSION 不是 x.y.z：'$VERSION'"
TAG="${1:-v$VERSION}"
[[ "$TAG" =~ ^v[0-9]+\.[0-9]+\.[0-9]+ ]] || die "tag 不合法：$TAG"

API="${GITEA_API:-https://gitea.com/api/v1}"
REPO="${GITEA_REPO:-xkd/bbs}"
TOKEN_FILE="${GITEA_TOKEN_FILE:-/root/.config/tide/gitea.token}"
[[ -f "$TOKEN_FILE" ]] || die "缺少令牌文件 $TOKEN_FILE"
TOKEN="$(tr -d '[:space:]' < "$TOKEN_FILE")"
[[ -n "$TOKEN" ]] || die "令牌为空：$TOKEN_FILE"

[[ -f dist/tide ]] || die "缺少 dist/tide，先 go build -trimpath -ldflags \"-s -w\" -o dist/tide ."
[[ -x dist/tide ]] || chmod +x dist/tide

NOTES_BODY="$(awk -v ver="$VERSION" '
  $0 == "## " ver { f=1; next }
  f && /^## / { exit }
  f { print }
' docs/RELEASE_NOTES.md)"
[[ -n "$NOTES_BODY" ]] || die "docs/RELEASE_NOTES.md 缺少 '## $VERSION' 段落"

SUMS_FILE="$(mktemp)"
trap 'rm -f "$SUMS_FILE"' EXIT
cp dist/tide /tmp/tide-linux-amd64
(cd /tmp && sha256sum tide-linux-amd64 > "$SUMS_FILE")
rm -f /tmp/tide-linux-amd64
auth=(-H "Authorization: token $TOKEN")
json=(-H "Content-Type: application/json")

release_json() { curl -sS -m 20 "${auth[@]}" "$API/repos/$REPO/releases${1:-}"; }

client() { printf '%s\n' "$1"; }

info "版本 $VERSION / tag $TAG"
info "仓库 $REPO"
info "发布说明：$(printf '%s' "$NOTES_BODY" | wc -l) 行"

if [[ "${DRY_RUN:-0}" = "1" ]]; then
  info "[dry-run] 会创建 $TAG（若不存在）并上传 dist/tide、SHA256SUMS"
  exit 0
fi

existing="$(release_json "/tags/$TAG" | python3 -c 'import json,sys
try: d=json.load(sys.stdin)
except Exception: d={}
print(d.get("id","") if isinstance(d,dict) else "")' 2>/dev/null || true)"

if [[ -n "$existing" ]]; then
  info "Release $TAG 已存在（id=$existing），只补充缺失附件"
  RELEASE_ID="$existing"
else
  PAYLOAD_FILE="$(mktemp)"
  NOTES="$NOTES_BODY" TAG="$TAG" python3 -c 'import json,os
print(json.dumps({"tag_name":os.environ["TAG"],"name":os.environ["TAG"],"body":os.environ["NOTES"],"draft":False,"prerelease":False},ensure_ascii=False))' > "$PAYLOAD_FILE"
  info "创建 Release $TAG"
  created="$(curl -sS -m 30 -X POST "${auth[@]}" "${json[@]}" --data-binary @"$PAYLOAD_FILE" \
    "$API/repos/$REPO/releases" -w '\n%{http_code}')"
  code="$(printf '%s' "$created" | tail -n1)"
  body="$(printf '%s' "$created" | sed '$d')"
  [[ "$code" = "201" ]] || die "创建 Release 失败（HTTP $code）：$(printf '%s' "$body" | head -c 200)"
  RELEASE_ID="$(printf '%s' "$body" | python3 -c 'import json,sys;print(json.load(sys.stdin)["id"])')"
  rm -f "$PAYLOAD_FILE"
  info "已创建 Release id=$RELEASE_ID"
fi

have="$(curl -sS -m 20 "${auth[@]}" "$API/repos/$REPO/releases/$RELEASE_ID" | python3 -c 'import json,sys
d=json.load(sys.stdin); print(" ".join(a["name"] for a in d.get("assets") or []))')"

if [[ " $have " == *" tide-linux-amd64 "* ]]; then
  info "已有附件 tide-linux-amd64，跳过"
else
  info "上传 tide-linux-amd64"
  curl -sS -m 180 "${auth[@]}" -F "attachment=@dist/tide;type=application/octet-stream" \
    "$API/repos/$REPO/releases/$RELEASE_ID/assets?name=tide-linux-amd64" >/dev/null
fi

if [[ " $have " == *" SHA256SUMS "* ]]; then
  info "已有附件 SHA256SUMS，跳过"
else
  info "上传 SHA256SUMS"
  curl -sS -m 60 "${auth[@]}" -F "attachment=@$SUMS_FILE;type=text/plain" \
    "$API/repos/$REPO/releases/$RELEASE_ID/assets?name=SHA256SUMS" >/dev/null
fi

info "完成：https://gitea.com/$REPO/releases/tag/$TAG"
