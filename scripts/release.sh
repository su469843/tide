#!/usr/bin/env bash
# Tide 发布脚本：把「手工改版本号 + 手工打 tag」变成可审计、可重复的一步式流程。
#
# 用法：
#   ./scripts/release.sh                          # 干跑：只打印将要做什么（默认）
#   ./scripts/release.sh --bump minor             # 干跑：预览升到下一个次版本
#   ./scripts/release.sh --bump patch --yes       # 执行：改版本 + 预检 + 构建 + 准备打 tag
#   ./scripts/release.sh --tag-only --yes         # 执行：只校验并打 tag（跳过预检与构建）
#
# 选项：
#   --bump patch|minor|major  升级 VERSION 并在 RELEASE_NOTES 顶部插入 ## <new> 骨架
#   --tag-only                不做 bump、不跑 preflight、不构建，只校验并打 tag
#   --yes                     真正执行（不加则一律 dry-run，只打印计划）
#   -h, --help                显示本帮助
#
# 环境变量：
#   SKIP=1   跳过 scripts/preflight.sh（有风险，脚本会显著提示）
#
# 设计约束（刻意为之，不要擅自放宽）：
#   * 只改 VERSION 与 docs/RELEASE_NOTES.md；构建产物写入 dist/（已被 .gitignore 忽略）。
#   * 不 git commit、不 git push、不部署、不自动编造发布说明。
#   * bump 后工作区会变脏；为避免 tag 指向旧版本，脚本要求先提交再单独 --tag-only 打 tag。
#
# 退出码：0 成功；1 校验/执行失败；2 参数错误。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# ---------------------------------------------------------------------------
# 输出助手
# ---------------------------------------------------------------------------
step() { printf '\n==> %s\n' "$1"; }
info() { printf '    %s\n' "$1"; }
warn() { printf '  [提醒] %s\n' "$1" >&2; }
die()  { printf '  [失败] %s\n' "$1" >&2; exit 1; }

usage() { sed -n '2,30p' "$0" | sed 's/^# \{0,1\}//'; }

# ---------------------------------------------------------------------------
# 参数解析
# ---------------------------------------------------------------------------
BUMP=""
TAG_ONLY=0
APPLY=0

while [ "$#" -gt 0 ]; do
    case "$1" in
        --bump)
            [ "$#" -ge 2 ] || { echo "错误：--bump 需要一个值：patch|minor|major" >&2; exit 2; }
            BUMP="$2"; shift 2 ;;
        --bump=*)
            BUMP="${1#*=}"; shift ;;
        --tag-only) TAG_ONLY=1; shift ;;
        --yes|-y)   APPLY=1; shift ;;
        -h|--help)  usage; exit 0 ;;
        *)
            echo "未知参数：$1（用 -h 查看用法）" >&2
            exit 2 ;;
    esac
done

if [ -n "$BUMP" ]; then
    case "$BUMP" in
        patch|minor|major) ;;
        *) echo "错误：--bump 只接受 patch|minor|major，收到 '$BUMP'" >&2; exit 2 ;;
    esac
fi
if [ "$TAG_ONLY" = "1" ] && [ -n "$BUMP" ]; then
    echo "错误：--tag-only 与 --bump 不能同时使用" >&2
    exit 2
fi

# ---------------------------------------------------------------------------
# 1. 只读校验：工作区 / 分支 / VERSION / RELEASE_NOTES
# ---------------------------------------------------------------------------
step "校验前置条件"

command -v git >/dev/null 2>&1 || die "未找到 git"

branch="$(git rev-parse --abbrev-ref HEAD)"
[ "$branch" = "main" ] || die "当前分支是 '$branch'，发布必须在 main 分支进行"
info "分支：main"

if [ -n "$(git status --porcelain)" ]; then
    git status --short | sed 's/^/      /' >&2
    die "工作区不干净：请先提交或 stash 改动后再发版"
fi
info "工作区：干净"

[ -f "$ROOT/VERSION" ] || die "缺少 VERSION 文件"
CUR="$(tr -d '[:space:]' < "$ROOT/VERSION")"
[[ "$CUR" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "VERSION 不是 x.y.z 格式：'$CUR'"
info "当前 VERSION：$CUR"

NOTES="$ROOT/docs/RELEASE_NOTES.md"
[ -f "$NOTES" ] || die "缺少 docs/RELEASE_NOTES.md"

have_heading() { grep -qE "^## ${1//./\\.}$" "$NOTES"; }

if ! have_heading "$CUR"; then
    die "docs/RELEASE_NOTES.md 缺少 '## $CUR' 条目：先补发布说明再发版"
fi
info "RELEASE_NOTES：已含 '## $CUR'"

# 目标版本
TARGET="$CUR"
if [ -n "$BUMP" ]; then
    IFS='.' read -r MA MI PA <<< "$CUR"
    case "$BUMP" in
        patch) TARGET="$MA.$MI.$((PA + 1))" ;;
        minor) TARGET="$MA.$((MI + 1)).0" ;;
        major) TARGET="$((MA + 1)).0.0" ;;
    esac
    if have_heading "$TARGET"; then
        die "docs/RELEASE_NOTES.md 已存在 '## $TARGET'，拒绝重复 bump（检查版本号是否已用过）"
    fi
fi
info "目标版本：$TARGET（bump=${BUMP:-none}）"

TAG="v$TARGET"
if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
    die "tag $TAG 已存在，拒绝覆盖（tag 不可复用）"
fi
info "tag：$TAG（当前不存在，可创建）"

# ---------------------------------------------------------------------------
# 2. 镜像标签同步检查（docker-compose.yml / docs/INSTALL.md）——只警告
# ---------------------------------------------------------------------------
check_image_tags() {
    local ver="$1" bad=0
    if [ -f "$ROOT/docker-compose.yml" ]; then
        local img tag
        img="$(grep -E '^[[:space:]]*image:' "$ROOT/docker-compose.yml" | head -1 | awk '{print $2}')"
        tag="${img##*:}"
        if [ -n "$img" ] && [ "$tag" != "$ver" ]; then
            warn "docker-compose.yml 镜像标签是 '$tag'，与目标版本 '$ver' 不一致，请同步为 docker.io/xkd/tide:$ver"
            bad=1
        fi
    fi
    if [ -f "$ROOT/docs/INSTALL.md" ]; then
        if ! grep -qF "tide:$ver" "$ROOT/docs/INSTALL.md" || ! grep -qF "TAG=$ver" "$ROOT/docs/INSTALL.md"; then
            warn "docs/INSTALL.md 未同步镜像标签 '$ver'（应同时出现 tide:$ver 与 TAG=$ver），请手动核对"
            bad=1
        fi
    fi
    [ "$bad" = "1" ] || info "镜像标签：docker-compose.yml / INSTALL.md 已与 $ver 一致"
}
step "镜像标签同步检查"
check_image_tags "$TARGET"

# ---------------------------------------------------------------------------
# 3. 计划输出
# ---------------------------------------------------------------------------
step "发布计划"
if [ -n "$BUMP" ]; then
    info "[bump] VERSION：$CUR -> $TARGET"
    info "[bump] docs/RELEASE_NOTES.md 顶部插入 '## $TARGET' 骨架（需人工补写，脚本不编造）"
else
    info "[bump] 跳过（发布当前 VERSION=$CUR）"
fi
if [ "$TAG_ONLY" = "1" ]; then
    info "[预检] 跳过（--tag-only）"
    info "[构建] 跳过（--tag-only）"
else
    if [ "${SKIP:-0}" = "1" ]; then
        info "[预检] 将被 SKIP=1 跳过（有风险）"
    else
        info "[预检] scripts/preflight.sh"
    fi
    info "[构建] go build -trimpath -ldflags \"-s -w\" -o dist/tide ."
    info "[产物] dist/tide + dist/SHA256SUMS"
fi
info "[tag ] git tag -a $TAG -m \"Release $TAG\"（已存在则失败）"
info "[推送] 只打印 git push 命令，脚本不自动 push"

if [ "$APPLY" != "1" ]; then
    printf '\n以上为干跑计划（dry-run），未做任何修改。\n'
    printf '确认无误后加 --yes 真正执行，例如：\n'
    if [ -n "$BUMP" ]; then
        printf '    ./scripts/release.sh --bump %s --yes\n' "$BUMP"
    elif [ "$TAG_ONLY" = "1" ]; then
        printf '    ./scripts/release.sh --tag-only --yes\n'
    else
        printf '    ./scripts/release.sh --yes\n'
    fi
    exit 0
fi

# ---------------------------------------------------------------------------
# 4. 执行：bump（写 VERSION + 插入 RELEASE_NOTES 骨架）
# ---------------------------------------------------------------------------
if [ -n "$BUMP" ]; then
    step "升级版本"
    printf '%s\n' "$TARGET" > "$ROOT/VERSION"
    info "已写入 VERSION=$TARGET"

    tmp="$(mktemp)"
    awk -v v="$TARGET" '
        BEGIN { done = 0 }
        /^## / && !done {
            print "## " v
            print ""
            print "### 待补充"
            print "- 请手动填写本版变更；脚本只插入骨架，不自动编造发布说明。"
            print ""
            done = 1
        }
        { print }
    ' "$NOTES" > "$tmp"
    mv "$tmp" "$NOTES"
    info "已在 docs/RELEASE_NOTES.md 顶部插入 '## $TARGET' 骨架"

    printf '\n  需要人工补写的内容：\n'
    printf '    - 打开 docs/RELEASE_NOTES.md，把「## %s」下的「待补充」替换为真实变更。\n' "$TARGET"
    printf '    - 建议按 新增/修复/变更/移除 分小节，面向用户描述行为变化。\n'
fi

# ---------------------------------------------------------------------------
# 5. 执行：预检 + 构建（非 tag-only）
# ---------------------------------------------------------------------------
if [ "$TAG_ONLY" != "1" ]; then
    step "运行预检"
    if [ "${SKIP:-0}" = "1" ]; then
        warn "SKIP=1 已跳过 scripts/preflight.sh —— 未做格式化/静态检查/测试，发布风险自负！"
    else
        if ! bash "$ROOT/scripts/preflight.sh"; then
            [ -n "$BUMP" ] && printf '  提示：本次已改动 VERSION/RELEASE_NOTES；如要放弃，执行 git checkout -- VERSION docs/RELEASE_NOTES.md\n' >&2
            die "preflight.sh 未通过，发布中止；修复后重跑（preflight 默认把未提交改动视为提醒，--strict 视为失败）"
        fi
    fi

    step "构建 dist/tide"
    command -v go >/dev/null 2>&1 || die "未找到 go 命令（加入 PATH 后重试，通常在 /usr/local/go/bin）"
    mkdir -p "$ROOT/dist"
    if ! ( cd "$ROOT" && go build -trimpath -ldflags "-s -w" -o dist/tide . ); then
        [ -n "$BUMP" ] && printf '  提示：本次已改动 VERSION/RELEASE_NOTES；如要放弃，执行 git checkout -- VERSION docs/RELEASE_NOTES.md\n' >&2
        die "go build 失败，发布中止"
    fi
    info "已构建：dist/tide"

    step "计算校验和 dist/SHA256SUMS"
    if command -v sha256sum >/dev/null 2>&1; then
        ( cd "$ROOT/dist" && sha256sum tide > SHA256SUMS )
    elif command -v shasum >/dev/null 2>&1; then
        ( cd "$ROOT/dist" && shasum -a 256 tide > SHA256SUMS )
    else
        die "未找到 sha256sum/shasum，无法生成 SHA256SUMS"
    fi
    sed 's/^/    /' "$ROOT/dist/SHA256SUMS"
fi

# ---------------------------------------------------------------------------
# 6. 执行：创建 annotated tag
# ---------------------------------------------------------------------------
if [ -n "$(git status --porcelain)" ]; then
    warn "工作区仍有未提交改动（bump 产出的 VERSION / RELEASE_NOTES.md）"
    printf '\n  为避免 tag 指向旧版本，请先提交后再打 tag：\n'
    printf '    git add VERSION docs/RELEASE_NOTES.md\n'
    printf '    git commit -m "release: %s"\n' "$TARGET"
    printf '    ./scripts/release.sh --tag-only --yes\n'
    die "已暂停：未创建 tag（工作区不干净）"
fi

step "创建 annotated tag"
if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
    die "tag $TAG 已存在，拒绝覆盖"
fi
git tag -a "$TAG" -m "Release $TAG"
info "已创建 $TAG"

# ---------------------------------------------------------------------------
# 7. 收尾：push 命令 / 镜像同步复查 / 回滚保留策略
# ---------------------------------------------------------------------------
step "推送命令（脚本不会自动执行）"
printf '    git push origin main\n'
printf '    git push origin %s\n' "$TAG"

step "镜像标签复查"
check_image_tags "$TARGET"
printf '\n  提醒：若使用 Docker 部署，请同步 docker-compose.yml 与 docs/INSTALL.md 的镜像标签后，\n'
printf '        再执行 docker-build.sh 构建并推送镜像。\n'

step "回滚与保留策略"
printf '    - 部署前先备份旧二进制（deploy-remote.sh 生成 tide.pre-deploy-<时间戳>）。\n'
printf '    - 回滚二进制保留最近 5 份，超出后删除最旧的，保证故障时能快速退回。\n'
printf '    - 数据库快照（pre-*）保留 10 份，二进制与数据库可对应回溯。\n'

step "完成"
printf '  tag %s 已就绪。请按 docs/RELEASE_PROCESS.md 完成推送、Release 附件上传与站内公告。\n' "$TAG"
