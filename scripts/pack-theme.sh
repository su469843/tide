#!/usr/bin/env bash
# 打包并校验一个主题目录，产出可直接上传（或放上市场）的 ZIP。
#
# 用法：
#   ./scripts/pack-theme.sh examples/themes/aurora
#   ./scripts/pack-theme.sh examples/themes/aurora /tmp/out
#
# 产物：<输出目录>/tide_theme_<id>.zip 与打印出来的 SHA-256。
set -euo pipefail

src="${1:-}"
out_dir="${2:-dist}"

if [ -z "$src" ] || [ ! -d "$src" ]; then
    echo "用法: $0 <主题目录> [输出目录]" >&2
    exit 1
fi

src="$(cd "$src" && pwd)"

theme_id="$(python3 - "$src" <<'PY'
import json, os, re, sys

root = sys.argv[1]
path = os.path.join(root, "theme.json")
if not os.path.isfile(path):
    sys.exit("缺少 theme.json")
try:
    m = json.load(open(path, encoding="utf-8"))
except json.JSONDecodeError as e:
    sys.exit(f"theme.json 不是合法 JSON: {e}")

tid = str(m.get("id", "")).strip()
if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{1,31}", tid):
    sys.exit("id 需为 2–32 位小写字母、数字、连字符或下划线")

name = str(m.get("name", "")).strip()
if not name:
    sys.exit("缺少 name")
if len(name) > 64:
    sys.exit("name 超过 64 字")

radius = m.get("radius")
if radius is not None and (not isinstance(radius, str) or (radius and not re.fullmatch(r"[0-9.]+(px|rem|em|%)", radius))):
    sys.exit("radius 需为 CSS 长度，如 0.75rem")

for mode in ("light", "dark"):
    tokens = m.get("tokens", {}).get(mode) or {}
    if not tokens:
        sys.exit(f"tokens.{mode} 为空：至少要覆盖 background/foreground/primary")
    for key, value in tokens.items():
        if not isinstance(value, str):
            sys.exit(f"tokens.{mode}.{key} 需为字符串")
        if any(ch in value for ch in ";{}<>\\"):
            sys.exit(f"tokens.{mode}.{key} 含非法字符")

css = str(m.get("css", "")).strip()
if css and not os.path.isfile(os.path.join(root, css)):
    sys.exit(f"声明的样式文件不存在: {css}")

preview = str(m.get("preview", "")).strip()
if preview:
    if preview.lower().rsplit(".", 1)[-1] not in ("png", "jpg", "jpeg", "webp"):
        sys.exit("preview 仅支持 png / jpeg / webp")
    path = os.path.join(root, preview)
    if not os.path.isfile(path):
        sys.exit(f"声明的预览图不存在: {preview}")
    if os.path.getsize(path) > 512 * 1024:
        sys.exit("预览图不能超过 512KB")
    with open(path, "rb") as fh:
        head = fh.read(12)
    is_png = head.startswith(b"\x89PNG\r\n\x1a\n")
    is_jpeg = head.startswith(b"\xff\xd8\xff")
    is_webp = head.startswith(b"RIFF") and head[8:12] == b"WEBP"
    if not (is_png or is_jpeg or is_webp):
        sys.exit("预览图内容不是有效的 png / jpeg / webp")
else:
    print("提示：未声明 preview 字段，后台卡片会回退到色块缩略图", file=sys.stderr)

total = 0
for base, _dirs, files in os.walk(root):
    for f in files:
        total += os.path.getsize(os.path.join(base, f))
if total > 8 << 20:
    sys.exit(f"主题包总大小 {total} 字节，超过 8MB 上限")

print(tid)
PY
)"

mkdir -p "$out_dir"
out_dir="$(cd "$out_dir" && pwd)"
zip_path="$out_dir/tide_theme_${theme_id}.zip"
rm -f "$zip_path"

# 在主题目录内打包，避免 ZIP 里多一层父目录（宿主只认根目录下的 theme.json）。
(cd "$src" && zip -qr "$zip_path" . -x '*.DS_Store' -x '__MACOSX/*')

echo "主题包: $zip_path"
if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$zip_path" | awk '{print "SHA-256: "$1}'
else
    shasum -a 256 "$zip_path" | awk '{print "SHA-256: "$1}'
fi
