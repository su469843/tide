#!/usr/bin/env bash
# 主题冒烟测试：首页瀑布流、滚动加载、详情页、灯箱、评论与返回位置。
# 用法：THEME=wallflow BASE=https://bbs.hk0.cc bash scripts/theme-smoke.sh
set -euo pipefail

BASE="${BASE:-https://bbs.hk0.cc}"
THEME="${THEME:-wallflow}"
OUT="${OUT:-/tmp/theme-smoke}"
mkdir -p "$OUT"

if ! command -v node >/dev/null 2>&1; then
  echo "需要 node 运行无头检查" >&2
  exit 1
fi
if [ -z "${PLAYWRIGHT_PATH:-}" ] || [ ! -d "$PLAYWRIGHT_PATH" ]; then
  for candidate in /tmp/shot/node_modules /www/wwwroot/bbs/webui/node_modules; do
    if [ -d "$candidate/playwright-core" ]; then
      PLAYWRIGHT_PATH="$candidate"
      break
    fi
  done
fi
if [ -z "${PLAYWRIGHT_PATH:-}" ]; then
  echo "未找到 playwright-core；设置 PLAYWRIGHT_PATH 指向 node_modules" >&2
  exit 1
fi

cat >"$OUT/check.js" <<'JS'
const { chromium } = require(process.env.PLAYWRIGHT_PATH + "/playwright-core")
const base = process.env.SMOKE_BASE
const theme = process.env.SMOKE_THEME
const out = process.env.SMOKE_OUT
const fail = (msg) => { console.error("FAIL " + msg); process.exit(1) }

;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  page.on("pageerror", (e) => errors.push(String(e)))

  await page.goto(`${base}/theme-preview/${theme}`, { waitUntil: "networkidle", timeout: 45000 })
  await page.waitForTimeout(1200)
  if (!(await page.$(".image-feed"))) fail("首页缺少图片流")
  if (!(await page.$(".wallflow-column"))) fail("首页未生成列容器")
  if (!(await page.$(".wallflow-chip"))) fail("首页缺少标签筛选")
  await page.screenshot({ path: `${out}/home.png` })

  const before = await page.$$eval(".wallflow-feed .image-card", (els) => els.length)
  // 筛选必须无刷新：页面标记仍在，URL 变化，卡片重建。
  await page.evaluate(() => { window.__smokeMarker = 1 })
  const chip = await page.$(".wallflow-chip[data-tag='横屏']")
  if (chip) {
    await page.evaluate(() => { window.__smokeFilterStart = performance.now() })
    await chip.click()
    await page.waitForTimeout(1500)
    const marker = await page.evaluate(() => window.__smokeMarker)
    const hash = await page.evaluate(() => location.hash)
    if (marker !== 1) fail("筛选触发了整页刷新")
    if (!hash.includes("tag=")) fail("筛选未写入 URL hash")
    // 只有主题自己的一次筛选请求，不允许 React 首页跟着重新拉数据。
    const apiCalls = await page.evaluate(() => performance.getEntriesByType("resource")
      .filter((entry) => entry.name.includes("/api/topics?") && entry.startTime > window.__smokeFilterStart).length)
    if (apiCalls !== 1) fail(`筛选触发了 ${apiCalls} 次主题列表请求`)
    const filtered = await page.$$eval(".wallflow-feed .image-card", (els) => els.length)
    if (filtered === 0) fail("筛选后没有卡片")
    const reset = await page.$(".wallflow-chip[data-tag='']")
    await reset?.click()
    await page.waitForTimeout(1200)
  }

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(2000)
  const after = await page.$$eval(".wallflow-feed .image-card", (els) => els.length)
  if (after <= before) fail(`滚动未加载更多（${before} → ${after}）`)

  await page.evaluate(() => window.scrollTo(0, 1200))
  await page.waitForTimeout(300)
  const savedY = await page.evaluate(() => window.scrollY)
  await page.click(".wallflow-feed .image-card")
  await page.waitForTimeout(1500)
  if (!(await page.$(".wallpaper-detail"))) fail("详情页未生成壁纸布局")
  if (!(await page.$(".wallpaper-download"))) fail("详情页缺少下载按钮")
  await page.screenshot({ path: `${out}/detail.png` })

  await page.click(".wallpaper-preview-expand")
  await page.waitForTimeout(500)
  if (!(await page.$(".wallpaper-lightbox"))) fail("灯箱未打开")
  const counter = await page.$eval(".wallpaper-lightbox-counter", (el) => el.textContent.trim()).catch(() => "")
  if (!counter.includes("/")) fail("灯箱缺少计数")
  await page.screenshot({ path: `${out}/lightbox.png` })
  await page.keyboard.press("Escape")
  await page.waitForTimeout(300)
  if (await page.$(".wallpaper-lightbox")) fail("灯箱未关闭")

  await page.goBack()
  await page.waitForTimeout(1500)
  const restored = await page.evaluate(() => window.scrollY)
  if (Math.abs(restored - savedY) > 80) fail(`返回未恢复滚动位置（${savedY} → ${restored}）`)

  if (errors.length) fail("控制台错误：" + errors.join("; "))
  console.log(`PASS 首页 ${before}→${after} 张，详情/灯箱正常，返回位置 ${savedY}→${restored}`)
  await browser.close()
})().catch((e) => { console.error("FAIL " + e.message); process.exit(1) })
JS

PLAYWRIGHT_PATH="$PLAYWRIGHT_PATH" SMOKE_BASE="$BASE" SMOKE_THEME="$THEME" SMOKE_OUT="$OUT" node "$OUT/check.js"
