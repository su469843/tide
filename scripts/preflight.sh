#!/usr/bin/env bash
# Tide 发布预检：部署前跑一遍，确认版本号、发布说明、代码与前端都准备好了。
#
# 用法：
#   ./scripts/preflight.sh              # 完整检查（Go 测试 + 前端类型检查）
#   ./scripts/preflight.sh --strict     # 工作区有未提交改动也视为失败
#   ./scripts/preflight.sh --skip-webui # 只查后端与版本，跳过前端
#   ./scripts/preflight.sh --skip-test  # 跳过 go test（只做静态检查）
#
# 退出码：0 全部通过；1 存在阻塞问题。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

STRICT=0
SKIP_WEBUI=0
SKIP_TEST=0
for arg in "$@"; do
    case "$arg" in
        --strict) STRICT=1 ;;
        --skip-webui) SKIP_WEBUI=1 ;;
        --skip-test) SKIP_TEST=1 ;;
        -h|--help)
            sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'
            exit 0
            ;;
        *)
            echo "未知参数：$arg" >&2
            exit 2
            ;;
    esac
done

errors=0
warns=0
step() { printf '\n==> %s\n' "$1"; }
fail() { echo "  [失败] $1"; errors=$((errors + 1)); }
warn() { echo "  [提醒] $1"; warns=$((warns + 1)); }
pass() { echo "  [通过] $1"; }

# ---------- 1. 版本号 ----------
step "版本号"
if [ ! -f VERSION ]; then
    fail "缺少 VERSION 文件"
    VERSION=""
else
    VERSION="$(tr -d '[:space:]' < VERSION)"
    if [[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
        pass "VERSION = $VERSION"
    else
        fail "VERSION 不是 x.y.z 格式：'$VERSION'"
    fi
fi

if [ -n "$VERSION" ]; then
    if [ -f docs/RELEASE_NOTES.md ] && grep -qE "^## ${VERSION//./\\.}$" docs/RELEASE_NOTES.md; then
        pass "RELEASE_NOTES 含 $VERSION 条目"
    else
        fail "docs/RELEASE_NOTES.md 缺少 '## $VERSION' 条目"
    fi

    # 运行时版本只允许来自 VERSION；其余命中的是文档示例或历史记录，仅提醒。
    hits="$(grep -rn --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=dist \
        --exclude=VERSION --exclude=RELEASE_NOTES.md --exclude=preflight.sh \
        -F "$VERSION" . 2>/dev/null | grep -vE '^\./(docs|README|CHANGELOG)' || true)"
    if [ -n "$hits" ]; then
        warn "以下文件仍出现 $VERSION（确认不是运行时硬编码）："
        printf '%s\n' "$hits" | sed 's/^/    /'
    fi
fi


# ---------- 1.1 版本一致性 ----------
step "版本一致性"
EXPECT_TAG="$VERSION"
if [ -f docker-compose.yml ]; then
    COMPOSE_TAG="$(grep -E '^\s*image:\s*docker.io/xkd/tide:' docker-compose.yml | head -1 | sed -E 's/.*tide:([^[:space:]]+).*/\1/')"
    if [ "$COMPOSE_TAG" = "$EXPECT_TAG" ]; then
        pass "docker-compose 镜像标签 = $COMPOSE_TAG"
    else
        fail "docker-compose 镜像标签 '$COMPOSE_TAG' 与 VERSION '$EXPECT_TAG' 不一致"
    fi
fi
MINOR_VERSION="${VERSION%.*}"
if [ -f docs/INSTALL.md ]; then
    INSTALL_MINOR="$(grep -oE '适用于 Tide [0-9]+\.[0-9]+' docs/INSTALL.md | head -1 | grep -oE '[0-9]+\.[0-9]+$' || true)"
    if [ "$INSTALL_MINOR" = "$MINOR_VERSION" ]; then
        pass "docs/INSTALL 适用版本 = $INSTALL_MINOR"
    else
        fail "docs/INSTALL 适用版本 '$INSTALL_MINOR' 与 VERSION 次版本 '$MINOR_VERSION' 不一致"
    fi
fi

# ---------- 1.2 主题边界 ----------
step "主题边界"
BASE_TAG="$(git describe --tags --abbrev=0 HEAD 2>/dev/null || true)"
if [ -n "$BASE_TAG" ]; then
    THEME_CHANGES="$(mktemp)"
    {
        git diff --name-only "$BASE_TAG"...HEAD 2>/dev/null || true
        git diff --name-only 2>/dev/null || true
        git diff --cached --name-only 2>/dev/null || true
    } | sed '/^$/d' | sort -u >"$THEME_CHANGES"
    if [ -s "$THEME_CHANGES" ]; then
        non_theme="$(grep -vE '^(examples/themes/|VERSION$)' "$THEME_CHANGES" || true)"
        if [ -z "$non_theme" ]; then
            BASE_VERSION="$(git show "$BASE_TAG:VERSION" 2>/dev/null | tr -d '[:space:]')"
            if [ -n "$BASE_VERSION" ] && [ "$VERSION" != "$BASE_VERSION" ]; then
                fail "只改主题却修改了系统 VERSION（$BASE_VERSION → $VERSION）；主题只升 theme.json 版本"
            else
                pass "主题改动未修改系统 VERSION"
            fi
        else
            pass "包含非主题改动，按系统变更处理"
        fi
    else
        pass "无改动"
    fi
    rm -f "$THEME_CHANGES"
fi

# ---------- 2. 工作区状态 ----------
step "工作区"
if [ -n "$(git status --porcelain)" ]; then
    if [ "$STRICT" = "1" ]; then
        fail "存在未提交改动（--strict 模式）"
        git status --short | sed 's/^/    /'
    else
        warn "存在未提交改动，正式发版前请先提交"
        git status --short | sed 's/^/    /'
    fi
else
    pass "工作区干净"
fi
if git rev-parse --verify HEAD >/dev/null 2>&1; then
    pass "当前提交 $(git rev-parse --short HEAD)$(git log -1 --pretty=' %s')"
fi

# ---------- 3. 后端 ----------
step "后端"
if ! command -v go >/dev/null 2>&1; then
    fail "未找到 go 命令"
else
    unformatted="$(gofmt -l . 2>/dev/null | grep -v '^webui/' || true)"
    if [ -z "$unformatted" ]; then
        pass "gofmt"
    else
        fail "以下文件未格式化（make fmt 可修）："
        printf '%s\n' "$unformatted" | sed 's/^/    /'
    fi
    if go vet ./... >/tmp/tide-preflight-vet.log 2>&1; then
        pass "go vet"
    else
        fail "go vet 未通过"
        sed 's/^/    /' /tmp/tide-preflight-vet.log
    fi
    if [ "$SKIP_TEST" = "1" ]; then
        warn "已跳过 go test"
    elif go test ./... >/tmp/tide-preflight-test.log 2>&1; then
        pass "go test ./..."
    else
        fail "go test 未通过"
        tail -40 /tmp/tide-preflight-test.log | sed 's/^/    /'
    fi
fi

# ---------- 4. 前端 ----------
step "前端"
if [ "$SKIP_WEBUI" = "1" ]; then
    warn "已跳过前端检查"
elif [ ! -d webui ]; then
    warn "没有 webui 目录"
elif [ ! -d webui/node_modules ]; then
    warn "webui/node_modules 不存在，先执行 (cd webui && npm ci)"
elif (cd webui && npx tsc -b >/tmp/tide-preflight-tsc.log 2>&1); then
    pass "前端类型检查 tsc -b"
else
    fail "前端类型检查未通过"
    tail -40 /tmp/tide-preflight-tsc.log | sed 's/^/    /'
fi

# ---------- 汇总 ----------
step "结果"
if [ "$errors" -gt 0 ]; then
    echo "  $errors 个阻塞问题，$warns 个提醒。修复后再发布。"
    exit 1
fi
echo "  预检通过（$warns 个提醒）。"
echo "  下一步："
echo "    git tag v${VERSION:-x.y.z} && git push origin v${VERSION:-x.y.z}"
echo "    TIDE_HOST=... ./scripts/deploy-remote.sh"
