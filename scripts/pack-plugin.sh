#!/usr/bin/env bash
# 打包并校验一个 JS 插件目录，产出可直接上传的 ZIP 与 sha256。
#
# 用法：
#   ./scripts/pack-plugin.sh examples/plugins/heartbeat-ping
#   ./scripts/pack-plugin.sh examples/plugins/heartbeat-ping /tmp/out
#
# 产物：<输出目录>/<id>.zip 与打印出来的 SHA-256（安装时可填 expectedSha256）。
set -euo pipefail

src="${1:-}"
out_dir="${2:-dist}"

if [ -z "$src" ] || [ ! -d "$src" ]; then
    echo "用法: $0 <插件目录> [输出目录]" >&2
    exit 1
fi

src="$(cd "$src" && pwd)"

python3 - "$src" <<'PY'
import json, os, re, sys

root = sys.argv[1]
path = os.path.join(root, "manifest.json")
if not os.path.isfile(path):
    sys.exit("缺少 manifest.json")
try:
    m = json.load(open(path, encoding="utf-8"))
except json.JSONDecodeError as e:
    sys.exit(f"manifest.json 不是合法 JSON: {e}")

pid = str(m.get("id", "")).strip()
if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,31}_[a-z0-9][a-z0-9-]{0,31}", pid):
    sys.exit("id 需为 作者标识_插件名称，仅小写字母、数字、短横线与一个下划线")
if not str(m.get("name", "")).strip():
    sys.exit("缺少 name")
if not str(m.get("version", "")).strip():
    sys.exit("缺少 version")
entry = str(m.get("entry", "main.js")).strip()
if not os.path.isfile(os.path.join(root, entry)):
    sys.exit(f"入口脚本不存在: {entry}")
if len(str(m.get("description", ""))) > 200:
    sys.exit("description 超过 200 字")

sched = m.get("schedule")
if sched is not None:
    every = sched.get("everyMinutes")
    if not isinstance(every, int) or not (1 <= every <= 10080):
        sys.exit("schedule.everyMinutes 需为 1–10080 的整数")

for perm in m.get("permissions", []):
    if not isinstance(perm, str):
        sys.exit("permissions 只接受字符串数组")

total = 0
for base, _dirs, files in os.walk(root):
    for f in files:
        total += os.path.getsize(os.path.join(base, f))
if total > 8 << 20:
    sys.exit(f"插件包总大小 {total} 字节，超过 8MB 上限")

print(pid)
PY

pid="$(python3 -c "import json,sys;print(json.load(open('$src/manifest.json'))['id'])")"
mkdir -p "$out_dir"
out_dir="$(cd "$out_dir" && pwd)"
zip_path="$out_dir/$pid.zip"
rm -f "$zip_path"

# 在插件目录内打包，避免 ZIP 里多一层父目录（宿主只认根目录下的 manifest.json）。
(cd "$src" && zip -qr "$zip_path" . -x '*.DS_Store' -x '__MACOSX/*')

echo "插件包: $zip_path"
if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$zip_path" | awk '{print "SHA-256: "$1}'
else
    shasum -a 256 "$zip_path" | awk '{print "SHA-256: "$1}'
fi
