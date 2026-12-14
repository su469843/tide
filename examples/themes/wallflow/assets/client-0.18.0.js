/* Wallflow：首页图片瀑布流 + 无限加载。
 * 插入算法：按列分配，新图只进最短列，不再让 CSS columns 整体重排。
 */
(() => {
  let observer = null
  let waitObserver = null
  let sentinel = null
  let controller = null
  let loading = false
  let done = false
  let page = 1
  let total = 0
  let loaded = 0
  let mountedPath = ""
  let columnCount = 0
  let userScrolled = false
  let scrollHandler = null
  let backTop = null
  let savedScroll = 0
  let restoreScroll = false
  let restoreScrollTimer = null
  let scrollSaveHandler = null
  let scrollSaveTimer = null
  let cloneFeed = null
  let searchSnapshot = ""
  let resizeHandler = null
  let filterBusy = false
  let filterAbort = null
  let popHandler = null
  let themeConfig = {}
  const seen = new Set()

  const thumb = (url) => (url ? url + (url.includes("?") ? "&" : "?") + "w=720" : "")

  // 图片渐入 + 加载前占位，降低首屏与追加时的布局抖动。
  function prepareImage(img) {
    if (!img || img.dataset.wallflowReady) return
    img.dataset.wallflowReady = "1"
    const done = () => {
      img.classList.add("is-loaded")
      img.classList.remove("is-pending")
    }
    const fail = () => {
      img.classList.remove("is-pending")
      img.closest(".image-card")?.classList.add("is-broken")
    }
    if (img.complete && img.naturalWidth > 0) {
      done()
      return
    }
    img.classList.add("is-pending")
    img.addEventListener("load", done, { once: true })
    img.addEventListener("error", fail, { once: true })
  }

  function prepareAllImages(root) {
    root.querySelectorAll("img.image-card-cover").forEach(prepareImage)
  }

  function homeSearch() {
    const qs = new URLSearchParams(window.location.search)
    // 筛选放 hash，避免触发 React 首页按 query 重新加载。
    const hash = window.location.hash.replace(/^#/, "")
    if (hash) {
      const extra = new URLSearchParams(hash)
      extra.forEach((value, key) => qs.set(key, value))
    }
    return qs
  }

  function params(nextPage) {
    const qs = homeSearch()
    qs.set("page", String(nextPage))
    qs.set("size", "15")
    // 预览参数不参与数据请求，避免污染缓存与筛选。
    qs.delete("theme")
    // 首页由主题限定版块时，URL 里没有 categories；翻页必须补上，否则会混入全站内容。
    if (!qs.has("category") && !qs.has("categories") && themeConfig["category-mode"] === "single") {
      const categories = String(themeConfig.categories || "").trim()
      if (categories) qs.set("categories", categories)
    }
    return qs
  }

  function applyCardDisplay(card, config) {
    if (!card) return
    const showTitle = config["show-title"] === true
    const showAuthor = config["show-author"] === true
    const showViews = config["show-views"] !== false
    const hoverInfo = config["hover-info"] === true
    const views = Number(card.dataset.views || 0)
    const author = card.dataset.author || ""
    const title = card.querySelector(".image-card-title")
    if (title) title.hidden = (!showTitle && !hoverInfo) || !title.textContent?.trim()

    const meta = card.querySelector(".image-card-meta")
    if (meta) {
      const resting = []
      if (showAuthor && author) resting.push(author)
      if (showViews) resting.push(`${views} 次浏览`)
      // hover 模式：静止只显示浏览量，悬停显示作者与完整信息。
      const hover = []
      if (author) hover.push(author)
      hover.push(`${views} 次浏览`)
      meta.dataset.resting = resting.join(" · ")
      meta.dataset.hover = hover.join(" · ")
      meta.textContent = hoverInfo ? resting.join(" · ") : resting.join(" · ")
      meta.hidden = resting.length === 0 && !hoverInfo
    }
    card.classList.toggle("no-title", !showTitle && !hoverInfo)
    card.classList.toggle("hover-info", hoverInfo)
  }

  function bindHoverInfo(card) {
    if (card.dataset.hoverBound) return
    card.dataset.hoverBound = "1"
    const meta = card.querySelector(".image-card-meta")
    const title = card.querySelector(".image-card-title")
    card.addEventListener("pointerenter", () => {
      if (!card.classList.contains("hover-info")) return
      if (meta) {
        meta.hidden = false
        meta.textContent = meta.dataset.hover || meta.textContent
      }
      if (title && title.textContent?.trim()) title.hidden = false
    })
    card.addEventListener("pointerleave", () => {
      if (!card.classList.contains("hover-info")) return
      if (meta) {
        const resting = meta.dataset.resting || ""
        meta.textContent = resting
        meta.hidden = !resting
      }
      if (title) title.hidden = true
    })
  }

  function ensureQuickDownload(card) {
    if (!card || card.querySelector(".image-card-dl")) return
    const img = card.querySelector("img.image-card-cover")
    if (!img) return
    const title = card.getAttribute("title") || card.querySelector(".image-card-title")?.textContent || "壁纸"
    const quick = el("button", "image-card-dl", "↓")
    quick.type = "button"
    quick.setAttribute("aria-label", "直接下载壁纸")
    quick.title = "直接下载原图"
    quick.addEventListener("click", (event) => {
      event.preventDefault()
      event.stopPropagation()
      void downloadImage(img.currentSrc || img.src, title)
    })
    card.appendChild(quick)
  }

  function applyAllCardDisplay(config) {
    document.querySelectorAll(".image-card").forEach((card) => {
      applyCardDisplay(card, config)
      bindHoverInfo(card)
      ensureQuickDownload(card)
    })
  }

  function card(topic) {
    const a = document.createElement("a")
    a.className = "image-card"
    a.href = `/t/${topic.id}`
    a.dataset.views = String(topic.views || 0)
    a.dataset.author = (topic.user && (topic.user.nickname || topic.user.username)) || ""
    a.title = topic.title || ""
    const cover = topic.cover || ""
    if (cover) {
      const img = document.createElement("img")
      img.className = "image-card-cover"
      img.loading = "lazy"
      img.decoding = "async"
      img.alt = ""
      img.src = thumb(cover)
      a.appendChild(img)
      prepareImage(img)
    } else {
      const empty = document.createElement("span")
      empty.className = "image-card-empty"
      empty.setAttribute("aria-hidden", "true")
      empty.textContent = (topic.title || "壁").slice(0, 1)
      a.appendChild(empty)
    }
    const shade = document.createElement("span")
    shade.className = "image-card-shade"
    shade.setAttribute("aria-hidden", "true")
    a.appendChild(shade)
    const title = document.createElement("span")
    title.className = "image-card-title"
    title.textContent = topic.title || "壁纸"
    a.appendChild(title)
    const meta = document.createElement("span")
    meta.className = "image-card-meta"
    const user = topic.user || {}
    meta.textContent = `${user.nickname || user.username || "匿名"} · ${topic.replyCount || 0}`
    a.appendChild(meta)
    return a
  }

  function readColumnCount(feed) {
    const raw = getComputedStyle(feed).getPropertyValue("--wallflow-columns").trim()
    const n = Number(raw)
    if (Number.isFinite(n) && n >= 1) return Math.min(5, Math.max(1, Math.floor(n)))
    return window.innerWidth < 640 ? 2 : 4
  }

  function hidePager() {
    document.querySelectorAll('button[aria-label="上一页"]').forEach((btn) => {
      const row = btn.parentElement
      if (row) row.style.display = "none"
    })
  }

  function activeFeed() {
    return cloneFeed || document.querySelector(".wallflow-feed")
  }

  function relayoutFeed() {
    const feed = activeFeed()
    if (!feed) return
    const cards = Array.from(feed.querySelectorAll(".image-card"))
    const count = readColumnCount(document.querySelector(".image-feed") || feed)
    columnCount = count
    feed.textContent = ""
    const columns = []
    for (let i = 0; i < count; i++) {
      const col = document.createElement("div")
      col.className = "wallflow-column"
      feed.appendChild(col)
      columns.push(col)
    }
    cards.forEach((item, index) => columns[index % count].appendChild(item))
  }

  // 不移动 React 管理的 .image-feed 节点：克隆一份到主题容器里，
  // 原 feed 只隐藏，React 仍然拥有它，避免 removeChild 崩溃。
  function buildColumns(source) {
    const count = readColumnCount(source)
    if (cloneFeed && columnCount === count && cloneFeed.querySelector(".wallflow-column")) return
    cloneFeed?.remove()
    columnCount = count
    source.style.display = "none"
    source.classList.add("wallflow-source")
    const feed = document.createElement("div")
    feed.className = "wallflow-feed is-masonry"
    feed.style.setProperty("--wallflow-columns", String(count))
    source.parentElement.insertBefore(feed, source.nextSibling)
    cloneFeed = feed
    const cards = Array.from(source.querySelectorAll(":scope > .image-card"))
    const columns = []
    for (let i = 0; i < count; i++) {
      const col = document.createElement("div")
      col.className = "wallflow-column"
      feed.appendChild(col)
      columns.push(col)
    }
    cards.forEach((item, index) => {
      const clone = item.cloneNode(true)
      clone.querySelectorAll(".image-card-dl").forEach((node) => node.remove())
      columns[index % count].appendChild(clone)
    })
    feed.querySelectorAll(".image-card").forEach((card) => {
      bindHoverInfo(card)
      ensureQuickDownload(card)
    })
    prepareAllImages(feed)
  }

  function shortestColumn(feed) {
    const columns = Array.from(feed.querySelectorAll(":scope > .wallflow-column"))
    if (!columns.length) return null
    // 图片异步加载，offsetHeight 不可靠；按卡片数量分配，避免把新图堆到某一列。
    return columns.reduce((best, col) => (col.children.length < best.children.length ? col : best), columns[0])
  }

  async function loadMore() {
    if (loading || done) return
    const feed = activeFeed()
    if (!feed) return
    loading = true
    sentinel?.classList.add("is-loading")
    controller = new AbortController()
    try {
      const next = page + 1
      const res = await fetch(`/api/topics?${params(next)}`, { credentials: "same-origin", signal: controller.signal })
      if (!res.ok) throw new Error("load failed")
      const data = (await res.json()).data || {}
      const items = data.items || []
      total = Number(data.total || total)
      page = next
      let appended = 0
      const columns = Array.from(feed.querySelectorAll(":scope > .wallflow-column"))
      const groups = new Map()
      const counts = new Map(columns.map((col) => [col, col.children.length]))
      for (const topic of items) {
        const id = String(topic.id)
        if (seen.has(id)) continue
        seen.add(id)
        const node = card(topic)
        applyCardDisplay(node, themeConfig)
        bindHoverInfo(node)
        ensureQuickDownload(node)
        // 选当前卡片数最少的列，先记账再统一插入。
        let target = columns[0] || feed
        for (const col of columns) {
          if ((counts.get(col) || 0) < (counts.get(target) || 0)) target = col
        }
        counts.set(target, (counts.get(target) || 0) + 1)
        if (!groups.has(target)) groups.set(target, [])
        groups.get(target).push(node)
        appended++
      }
      // 每列一次性插入，减少追加时的整页重排与闪烁。
      groups.forEach((nodes, col) => {
        const fragment = document.createDocumentFragment()
        nodes.forEach((node) => fragment.appendChild(node))
        col.appendChild(fragment)
      })
      loaded += appended
      hidePager()
      prepareAllImages(feed)
      if (!items.length || items.length < 15 || (total && loaded >= total)) {
        done = true
        sentinel?.classList.add("is-done")
        if (sentinel) sentinel.textContent = "已经到底了"
      }
    } catch (err) {
      if (err.name !== "AbortError" && sentinel) sentinel.textContent = "加载失败，继续滚动重试"
    } finally {
      loading = false
      sentinel?.classList.remove("is-loading")
    }
  }


  /* ---------- 壁纸详情页：下载站布局（仅主题，不改系统页面） ---------- */
  let detailObserver = null
  let detailRoot = null
  let detailAbort = null
  let detailId = ""
  let detailUser = null
  let detailLiked = false
  let detailBookmarked = false
  let detailPosts = []
  let detailPostBusy = false
  let detailCaptcha = null
  let lightbox = null
  let lightboxZoom = 1
  let lightboxPreviousFocus = null
  let lightboxKeyHandler = null
  let lightboxIdleHandler = null
  let lightboxItems = []
  let lightboxIndex = 0
  let lightboxIdleTimer = null

  function wallpaperCategories() {
    return String(themeConfig.categories || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  }

  function isWallpaperCategory(topic) {
    const slug = topic?.category?.slug || ""
    const list = wallpaperCategories()
    if (list.length) return list.includes(slug)
    return slug.startsWith("wallpaper")
  }

  function firstImage(body) {
    const m = /!\[[^\]]*\]\(([^)\s]+)/.exec(body || "")
    return m ? m[1] : ""
  }

  function el(tag, className, text) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }

  function humanDate(value) {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("zh-CN")
  }

  function notice(text) {
    const old = document.querySelector(".wallpaper-notice")
    old?.remove()
    const n = el("div", "wallpaper-notice", text)
    document.body.appendChild(n)
    window.setTimeout(() => n.remove(), 2400)
  }

  function lightboxSetCurrent(index) {
    if (!lightboxItems.length) return
    lightboxIndex = (index + lightboxItems.length) % lightboxItems.length
    const item = lightboxItems[lightboxIndex]
    const image = lightbox?.querySelector(".wallpaper-lightbox-image")
    if (image) {
      image.src = item.image
      image.alt = item.title || "壁纸"
    }
    const title = lightbox?.querySelector(".wallpaper-lightbox-title")
    if (title) title.textContent = item.title || "壁纸"

    const counter = lightbox?.querySelector(".wallpaper-lightbox-counter")
    if (counter) counter.textContent = `${lightboxIndex + 1} / ${lightboxItems.length}`
    setLightboxZoom(1)
  }

  function lightboxNav(delta) {
    if (lightboxItems.length < 2) return
    lightboxSetCurrent(lightboxIndex + delta)
  }

  function setLightboxZoom(next) {
    lightboxZoom = Math.min(3, Math.max(0.5, next))
    const image = lightbox?.querySelector(".wallpaper-lightbox-image")
    if (image) {
      // 用真实尺寸放大，让舞台可以原生滚动/拖拽，而不是只做 transform。
      if (lightboxZoom <= 1) {
        image.style.width = ""
        image.style.maxWidth = ""
        image.style.maxHeight = ""
        image.style.transform = ""
      } else {
        image.style.width = `${lightboxZoom * 100}%`
        image.style.maxWidth = "none"
        image.style.maxHeight = "none"
        image.style.transform = ""
      }
    }
    const value = lightbox?.querySelector(".wallpaper-lightbox-zoom")
    if (value) value.textContent = `${Math.round(lightboxZoom * 100)}%`
    const stage = lightbox?.querySelector(".wallpaper-lightbox-stage")
    stage?.classList.toggle("is-zoomed", lightboxZoom > 1)
  }

  function closeLightbox() {
    clearTimeout(lightboxIdleTimer)
    lightboxIdleTimer = null
    if (!lightbox) return
    lightbox.remove()
    lightbox = null
    document.body.classList.remove("wallpaper-lightbox-open")
    if (lightboxKeyHandler) document.removeEventListener("keydown", lightboxKeyHandler)
    if (lightboxIdleHandler) document.removeEventListener("keydown", lightboxIdleHandler)
    lightboxKeyHandler = null
    lightboxIdleHandler = null
    lightboxPreviousFocus?.focus?.()
    lightboxPreviousFocus = null
  }

  function openLightbox(source, title) {
    closeLightbox()
    lightboxPreviousFocus = document.activeElement
    lightbox = el("div", "wallpaper-lightbox")
    lightbox.setAttribute("role", "dialog")
    lightbox.setAttribute("aria-modal", "true")
    lightbox.setAttribute("aria-label", `${title || "壁纸"}全屏预览`)

    const toolbar = el("div", "wallpaper-lightbox-toolbar")
    toolbar.appendChild(el("span", "wallpaper-lightbox-title", title || "壁纸"))
    const tools = el("div", "wallpaper-lightbox-tools")
    const prev = el("button", "wallpaper-lightbox-button", "‹")
    prev.type = "button"
    prev.setAttribute("aria-label", "上一张")
    prev.addEventListener("click", () => lightboxNav(-1))
    tools.appendChild(prev)
    const counter = el("span", "wallpaper-lightbox-counter", "")
    counter.setAttribute("aria-live", "polite")
    tools.appendChild(counter)
    const next = el("button", "wallpaper-lightbox-button", "›")
    next.type = "button"
    next.setAttribute("aria-label", "下一张")
    next.addEventListener("click", () => lightboxNav(1))
    tools.appendChild(next)
    const zoomOut = el("button", "wallpaper-lightbox-button", "−")
    zoomOut.type = "button"
    zoomOut.setAttribute("aria-label", "缩小")
    zoomOut.addEventListener("click", () => setLightboxZoom(lightboxZoom - 0.25))
    tools.appendChild(zoomOut)
    tools.appendChild(el("span", "wallpaper-lightbox-zoom", "100%"))
    const zoomIn = el("button", "wallpaper-lightbox-button", "+")
    zoomIn.type = "button"
    zoomIn.setAttribute("aria-label", "放大")
    zoomIn.addEventListener("click", () => setLightboxZoom(lightboxZoom + 0.25))
    tools.appendChild(zoomIn)
    const fit = el("button", "wallpaper-lightbox-button wallpaper-lightbox-fit", "适应屏幕")
    fit.type = "button"
    fit.addEventListener("click", () => setLightboxZoom(1))
    tools.appendChild(fit)
    const save = el("button", "wallpaper-lightbox-button wallpaper-lightbox-save", "下载")
    save.type = "button"
    save.addEventListener("click", () => {
      const current = lightboxItems[lightboxIndex]
      void downloadImage(current?.image || source, current?.title)
    })
    tools.appendChild(save)
    const close = el("button", "wallpaper-lightbox-button wallpaper-lightbox-close", "×")
    close.type = "button"
    close.setAttribute("aria-label", "关闭全屏预览")
    close.addEventListener("click", closeLightbox)
    tools.appendChild(close)
    toolbar.appendChild(tools)
    lightbox.appendChild(toolbar)

    const stage = el("div", "wallpaper-lightbox-stage")
    const image = el("img", "wallpaper-lightbox-image")
    image.src = source
    image.alt = title || "壁纸"
    image.draggable = false
    image.addEventListener("dblclick", () => setLightboxZoom(lightboxZoom > 1 ? 1 : 2))
    stage.appendChild(image)
    let touchX = 0
    let touchY = 0
    let pinchDistance = 0
    let pinchZoom = 1
    let startScrollLeft = 0
    let startScrollTop = 0
    const distance = (touches) => Math.hypot(
      (touches[0]?.clientX || 0) - (touches[1]?.clientX || 0),
      (touches[0]?.clientY || 0) - (touches[1]?.clientY || 0),
    )
    stage.addEventListener("touchstart", (event) => {
      if (event.touches.length === 2) {
        pinchDistance = distance(event.touches)
        pinchZoom = lightboxZoom
        return
      }
      touchX = event.changedTouches[0]?.clientX || 0
      touchY = event.changedTouches[0]?.clientY || 0
      startScrollLeft = stage.scrollLeft
      startScrollTop = stage.scrollTop
    }, { passive: true })
    stage.addEventListener("touchmove", (event) => {
      if (event.touches.length === 2) {
        if (!pinchDistance) return
        event.preventDefault()
        setLightboxZoom(pinchZoom * (distance(event.touches) / pinchDistance))
        return
      }
      if (lightboxZoom <= 1 || event.touches.length !== 1) return
      // 放大后用单指拖动画布，相当于原生滚动。
      event.preventDefault()
      const touch = event.touches[0]
      stage.scrollLeft = startScrollLeft - (touch.clientX - touchX)
      stage.scrollTop = startScrollTop - (touch.clientY - touchY)
    }, { passive: false })
    stage.addEventListener("touchend", (event) => {
      if (event.touches.length < 2) pinchDistance = 0
      if (lightboxZoom > 1) return
      const dx = (event.changedTouches[0]?.clientX || 0) - touchX
      const dy = (event.changedTouches[0]?.clientY || 0) - touchY
      // 仅在明显横向滑动时翻页，避免纵向滚动误触。
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) lightboxNav(dx > 0 ? -1 : 1)
    }, { passive: true })
    stage.addEventListener("click", (event) => {
      if (event.target === stage) closeLightbox()
    })
    lightbox.appendChild(stage)
    lightbox.appendChild(el("p", "wallpaper-lightbox-help", "双击图片放大 · Esc 关闭 · + / − 缩放"))

    lightboxKeyHandler = (event) => {
      if (event.key === "Escape") closeLightbox()
      if (event.key === "+" || event.key === "=") setLightboxZoom(lightboxZoom + 0.25)
      if (event.key === "-") setLightboxZoom(lightboxZoom - 0.25)
      if (event.key === "0") setLightboxZoom(1)
      if (event.key === "ArrowLeft") lightboxNav(-1)
      if (event.key === "ArrowRight") lightboxNav(1)
      if (event.key === "Tab") {
        const focusable = Array.from(lightbox.querySelectorAll("button, a[href]"))
        if (!focusable.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    // 鼠标/键盘静默 2.6 秒后收起工具栏，专注看图。
    const idle = () => {
      clearTimeout(lightboxIdleTimer)
      lightbox?.classList.remove("is-idle")
      lightboxIdleTimer = setTimeout(() => lightbox?.classList.add("is-idle"), 2600)
    }
    lightbox.addEventListener("mousemove", idle, { passive: true })
    lightbox.addEventListener("touchstart", idle, { passive: true })
    document.addEventListener("keydown", idle)
    idle()

    lightboxIdleHandler = idle
    document.addEventListener("keydown", lightboxIdleHandler)
    document.addEventListener("keydown", lightboxKeyHandler)
    document.body.classList.add("wallpaper-lightbox-open")
    document.body.appendChild(lightbox)
    lightboxZoom = 1
    if (!lightboxItems.length) lightboxItems = [{ image: source, title }]
    const existing = lightboxItems.findIndex((item) => item.image === source)
    lightboxSetCurrent(existing >= 0 ? existing : 0)
    close.focus()
  }

  async function downloadImage(url, title) {
    try {
      const res = await fetch(url, { credentials: "same-origin" })
      if (!res.ok) throw new Error("下载失败")
      const blob = await res.blob()
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg")
      const safe = (title || "壁纸").replace(/[\\/:*?"<>|]/g, "_").slice(0, 60)
      const href = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = href
      a.download = `${safe}.${ext}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(href), 4000)
      notice("已开始下载")
    } catch (_) {
      // 跨域或失败时退回新窗口打开原图。
      window.open(url, "_blank", "noopener")
    }
  }

  async function copyTopicLink(topic) {
    const url = new URL(`/t/${topic.id}`, window.location.origin)
    // 分享生产地址，不把本地主题预览参数带给其他访客。
    try {
      await navigator.clipboard.writeText(url.toString())
      notice("壁纸链接已复制")
    } catch (_) {
      const input = el("input")
      input.value = url.toString()
      document.body.appendChild(input)
      input.select()
      const copied = document.execCommand("copy")
      input.remove()
      notice(copied ? "壁纸链接已复制" : "复制失败，请手动复制地址栏链接")
    }
  }

  function requireLogin() {
    if (detailUser) return true
    notice("请先登录后再操作")
    return false
  }

  async function toggleLike(topic) {
    if (!requireLogin() || detailPostBusy) return
    try {
      const res = await fetch(`/api/topics/${topic.id}/like`, { method: "POST", credentials: "same-origin" })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "操作失败")
      detailLiked = !!payload.data.liked
      const button = detailRoot?.querySelector(".wallpaper-action-like")
      button?.classList.toggle("is-active", detailLiked)
      const count = detailRoot?.querySelector(".wallpaper-like-count")
      if (count) count.textContent = String(payload.data.likeCount || 0)
      notice(detailLiked ? "已喜欢这张壁纸" : "已取消喜欢")
    } catch (err) {
      notice(err.message || "操作失败")
    }
  }

  async function toggleBookmark(topic) {
    if (!requireLogin() || detailPostBusy) return
    try {
      const res = await fetch(`/api/topics/${topic.id}/bookmark`, { method: "POST", credentials: "same-origin" })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "操作失败")
      detailBookmarked = !!payload.data.bookmarked
      detailRoot?.querySelector(".wallpaper-action-bookmark")?.classList.toggle("is-active", detailBookmarked)
      notice(detailBookmarked ? "已收藏这张壁纸" : "已取消收藏")
    } catch (err) {
      notice(err.message || "操作失败")
    }
  }

  const COMMENT_LIMIT = 5
  let commentsExpanded = false

  function renderComments() {
    const list = detailRoot?.querySelector(".wallpaper-comments-list")
    if (!list) return
    list.textContent = ""
    if (!detailPosts.length) {
      list.appendChild(el("p", "wallpaper-comments-empty", "还没有评论，来留下第一条。"))
      return
    }
    const visible = commentsExpanded ? detailPosts : detailPosts.slice(0, COMMENT_LIMIT)
    visible.forEach((post, index) => {
      const item = el("article", "wallpaper-comment")
      const head = el("div", "wallpaper-comment-head")
      head.appendChild(el("strong", "", post.user?.nickname || post.user?.username || "匿名"))
      const right = el("span", "wallpaper-comment-meta")
      right.appendChild(el("span", "wallpaper-comment-floor", `#${index + 1}`))
      right.appendChild(el("time", "", humanDate(post.createdAt)))
      head.appendChild(right)
      item.appendChild(head)
      // 回复正文只允许文本，避免把帖子 HTML 直接注入主题详情。
      item.appendChild(el("p", "wallpaper-comment-body", post.rawBody || ""))
      list.appendChild(item)
    })
    const more = detailRoot?.querySelector(".wallpaper-comments-more")
    more?.remove()
    if (detailPosts.length > COMMENT_LIMIT) {
      const toggle = el("button", "wallpaper-comments-more", commentsExpanded ? "收起评论" : `展开全部 ${detailPosts.length} 条评论`)
      toggle.type = "button"
      toggle.addEventListener("click", () => {
        commentsExpanded = !commentsExpanded
        renderComments()
      })
      list.after(toggle)
    }
  }

  function openCaptcha(onPass) {
    detailCaptcha?.remove()
    const mask = el("div", "wallpaper-captcha-mask")
    const box = el("div", "wallpaper-captcha-box")
    box.appendChild(el("strong", "", "安全验证"))
    const frame = el("div", "wallpaper-captcha-frame")
    box.appendChild(frame)
    const close = el("button", "wallpaper-captcha-close", "×")
    close.type = "button"
    close.addEventListener("click", () => mask.remove())
    box.appendChild(close)
    mask.appendChild(box)
    document.body.appendChild(mask)
    detailCaptcha = mask
    const options = { scene: "post", container: frame, onPass: (token) => { mask.remove(); onPass(token) } }
    if (window.TideCaptcha?.mount) window.TideCaptcha.mount(options)
    else window.dispatchEvent(new CustomEvent("tide:captcha", { detail: options }))
    setTimeout(() => {
      if (frame.childNodes.length) return
      frame.appendChild(el("p", "wallpaper-captcha-fallback", "验证码组件加载失败，请刷新页面后重试。"))
    }, 400)
  }

  async function submitComment(topic, event) {
    event.preventDefault()
    if (!requireLogin() || detailPostBusy) return
    const input = detailRoot?.querySelector(".wallpaper-comment-input")
    const body = input?.value.trim() || ""
    if (!body) {
      notice("先写点评论内容")
      return
    }
    detailPostBusy = true
    const submit = detailRoot?.querySelector(".wallpaper-comment-submit")
    if (submit) submit.textContent = "发布中…"
    try {
      const token = event.captchaToken || ""
      const res = await fetch(`/api/topics/${topic.id}/posts`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, parentId: 0, captchaToken: token }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "评论发布失败")
      detailPosts = [...detailPosts, payload.data]
      renderComments()
      if (input) input.value = ""
      const count = detailRoot?.querySelector(".wallpaper-comment-count")
      if (count) count.textContent = String(detailPosts.length)
      notice("评论已发布")
    } catch (err) {
      if (/安全验证|验证码|captcha/i.test(err.message || "")) {
        openCaptcha((token) => submitComment(topic, { preventDefault() {}, captchaToken: token }))
      } else {
        notice(err.message || "评论发布失败")
      }
    } finally {
      detailPostBusy = false
      if (submit) submit.textContent = "发布评论"
    }
  }

  function actionIcon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
    svg.setAttribute("viewBox", "0 0 24 24")
    svg.setAttribute("fill", "none")
    svg.setAttribute("stroke", "currentColor")
    svg.setAttribute("stroke-width", "1.8")
    svg.setAttribute("stroke-linecap", "round")
    svg.setAttribute("stroke-linejoin", "round")
    svg.setAttribute("aria-hidden", "true")
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
    path.setAttribute("d", name === "heart"
      ? "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.7-7.5 1.1-1.1a5.5 5.5 0 0 0 0-7.8Z"
      : "M6 3.8h12a1 1 0 0 1 1 1v16l-7-4-7 4v-16a1 1 0 0 1 1-1Z")
    svg.appendChild(path)
    return svg
  }

  function appendInteractions(topic, panel) {
    const actions = el("div", "wallpaper-actions")
    const like = el("button", `wallpaper-action wallpaper-action-like${detailLiked ? " is-active" : ""}`)
    like.type = "button"
    like.appendChild(actionIcon("heart"))
    like.appendChild(el("span", "", "喜欢"))
    like.appendChild(el("span", "wallpaper-like-count", String(topic.likeCount || 0)))
    like.addEventListener("click", () => void toggleLike(topic))
    actions.appendChild(like)
    const bookmark = el("button", `wallpaper-action wallpaper-action-bookmark${detailBookmarked ? " is-active" : ""}`)
    bookmark.type = "button"
    bookmark.appendChild(actionIcon("bookmark"))
    bookmark.appendChild(el("span", "", detailBookmarked ? "已收藏" : "收藏"))
    bookmark.addEventListener("click", () => void toggleBookmark(topic))
    actions.appendChild(bookmark)
    panel.appendChild(actions)
  }

  function appendComments(topic) {
    const section = el("section", "wallpaper-comments")
    const heading = el("div", "wallpaper-comments-heading")
    heading.appendChild(el("h2", "", "评论"))
    heading.appendChild(el("span", "wallpaper-comment-count", String(detailPosts.length)))
    section.appendChild(heading)
    const form = el("form", "wallpaper-comment-form")
    const input = el("textarea", "wallpaper-comment-input")
    input.rows = 3
    input.maxLength = 5000
    input.placeholder = detailUser ? "写下你对这张壁纸的看法…" : "登录后即可评论"
    input.disabled = !detailUser
    form.appendChild(input)
    const bottom = el("div", "wallpaper-comment-form-bottom")
    bottom.appendChild(el("span", "wallpaper-comment-hint", detailUser ? "友善交流，分享喜欢的理由。" : "请先登录后评论"))
    const submit = el("button", "wallpaper-comment-submit", "发布评论")
    submit.type = "submit"
    submit.disabled = !detailUser
    bottom.appendChild(submit)
    form.appendChild(bottom)
    form.addEventListener("submit", (event) => void submitComment(topic, event))
    section.appendChild(form)
    section.appendChild(el("div", "wallpaper-comments-list"))
    detailRoot?.appendChild(section)
    renderComments()
  }

  function buildNoticeDetail(topic, main, message, actionLabel, actionHref) {
    detailRoot = el("div", "wallpaper-detail")
    const panel = el("aside", "wallpaper-panel is-notice")
    panel.appendChild(el("span", "wallpaper-panel-cat", topic.category?.name || "壁纸"))
    panel.appendChild(el("h1", "wallpaper-panel-title", topic.title || "壁纸"))
    const author = topic.user?.nickname || topic.user?.username || "匿名"
    panel.appendChild(el("p", "wallpaper-panel-author", `作者：${author}`))
    panel.appendChild(el("p", "wallpaper-notice-text", message))
    if (actionLabel && actionHref) {
      const action = el("a", "wallpaper-download", actionLabel)
      action.href = actionHref
      panel.appendChild(action)
    }
    const back = el("a", "wallpaper-back", "返回壁纸首页")
    back.href = "/"
    panel.appendChild(back)
    detailRoot.appendChild(panel)
    main.style.display = "none"
    main.parentElement.appendChild(detailRoot)
  }

  function gatedMessage(topic) {
    if (topic.visibility === "reply") return "该壁纸需要回复后查看，请前往原帖回复后再回来。"
    if (topic.payCoins > 0 && !topic.unlocked) return `该壁纸需要 ${topic.payCoins} 金币解锁，请前往原帖处理。`
    return "该壁纸需要登录后查看，请登录后再回来。"
  }

  async function buildDetail(topic) {
    const image = topic.cover || firstImage(topic.rawBody)
    const main = document.querySelector("main > div")
    if (!main) return
    if (topic.gated) {
      buildNoticeDetail(topic, main, gatedMessage(topic), "前往原帖处理", `/t/${topic.id}?theme=tide`)
      return
    }
    if (!image) {
      buildNoticeDetail(topic, main, "该主题没有可预览的图片，可能仍在编辑或已被移除。", "打开原帖", `/t/${topic.id}?theme=tide`)
      return
    }

    detailRoot = el("div", "wallpaper-detail")
    const layout = el("div", "wallpaper-detail-layout")
    detailRoot.appendChild(layout)

    const preview = el("figure", "wallpaper-preview is-loading")
    const img = el("img", "wallpaper-preview-image")
    img.alt = topic.title || "壁纸"
    img.decoding = "async"
    preview.appendChild(img)
    const fullscreen = el("button", "wallpaper-preview-expand", "全屏预览")
    fullscreen.type = "button"
    fullscreen.setAttribute("aria-label", "全屏预览壁纸")
    fullscreen.addEventListener("click", () => openLightbox(image, topic.title))
    preview.appendChild(fullscreen)
    img.addEventListener("click", () => openLightbox(image, topic.title))
    img.style.cursor = "zoom-in"
    layout.appendChild(preview)

    const panel = el("aside", "wallpaper-panel")
    const cat = topic.category?.name || "壁纸"
    panel.appendChild(el("span", "wallpaper-panel-cat", cat))
    panel.appendChild(el("h1", "wallpaper-panel-title", topic.title || "壁纸"))

    const author = topic.user?.nickname || topic.user?.username || "匿名"
    panel.appendChild(el("p", "wallpaper-panel-author", `作者：${author}`))

    const specs = el("dl", "wallpaper-specs")
    const resolution = el("div", "wallpaper-spec")
    resolution.appendChild(el("dt", "", "分辨率"))
    const resValue = el("dd", "", "读取中…")
    resolution.appendChild(resValue)
    specs.appendChild(resolution)
    const published = el("div", "wallpaper-spec")
    published.appendChild(el("dt", "", "发布日期"))
    published.appendChild(el("dd", "", humanDate(topic.createdAt)))
    specs.appendChild(published)
    const stats = el("div", "wallpaper-spec")
    stats.appendChild(el("dt", "", "浏览 / 回复"))
    stats.appendChild(el("dd", "", `${topic.views || 0} / ${topic.replyCount || 0}`))
    specs.appendChild(stats)
    panel.appendChild(specs)

    const download = el("button", "wallpaper-download", "下载原图")
    download.type = "button"
    download.addEventListener("click", () => void downloadImage(image, topic.title))
    panel.appendChild(download)
    const secondary = el("div", "wallpaper-panel-secondary")
    const share = el("button", "wallpaper-share", "复制链接")
    share.type = "button"
    share.addEventListener("click", () => void copyTopicLink(topic))
    secondary.appendChild(share)
    const previewButton = el("button", "wallpaper-share", "全屏看图")
    previewButton.type = "button"
    previewButton.addEventListener("click", () => openLightbox(image, topic.title))
    secondary.appendChild(previewButton)
    panel.appendChild(secondary)

    appendInteractions(topic, panel)

    if (Array.isArray(topic.tags) && topic.tags.length) {
      const tagRow = el("div", "wallpaper-tags")
      topic.tags.slice(0, 8).forEach((tag) => {
        const a = el("a", "wallpaper-tag", `#${tag.name}`)
        a.href = tag.slug ? `/?tag=${encodeURIComponent(tag.slug)}` : "/tags"
        tagRow.appendChild(a)
      })
      panel.appendChild(tagRow)
    }

    const back = el("a", "wallpaper-back", "返回壁纸首页")
    back.href = "/"
    panel.appendChild(back)

    layout.appendChild(panel)
    appendComments(topic)
    main.style.display = "none"
    main.parentElement.appendChild(detailRoot)

    const onPreviewLoad = () => {
      preview.classList.remove("is-loading")
      resValue.textContent = `${img.naturalWidth} × ${img.naturalHeight}`
      preview.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`
      // 竖图限高，避免整页被拉长；横图按宽度展示。
      if (img.naturalHeight > img.naturalWidth) preview.classList.add("is-portrait")
    }
    img.addEventListener("load", onPreviewLoad, { once: true })
    img.addEventListener("error", () => {
      preview.classList.remove("is-loading")
      resValue.textContent = "图片加载失败"
    }, { once: true })
    img.src = image
    if (img.complete && img.naturalWidth > 0) onPreviewLoad()

    // 相关壁纸：同版块最新主题，排除本帖后取 8 条，避免热门排序长期不变。
    try {
      const cats = wallpaperCategories()
      const categoryParam = cats.length ? `categories=${encodeURIComponent(cats.join(","))}` : "categories=wallpaper-phone,wallpaper-desktop"
      const primaryTag = (topic.tags || [])[0]?.slug || ""
      const relatedURL = primaryTag
        ? `/api/topics?sort=latest&page=1&size=24&tag=${encodeURIComponent(primaryTag)}&${categoryParam}`
        : `/api/topics?sort=latest&page=1&size=24&${categoryParam}`
      let res = await fetch(relatedURL, { credentials: "same-origin", signal: detailAbort.signal })
      if (res.ok) {
        const first = await res.clone().json().catch(() => null)
        // 同标签结果太少时退回同版块最新，避免相关推荐空着。
        if ((first?.data?.items || []).length < 4) {
          res = await fetch(`/api/topics?sort=latest&page=1&size=24&${categoryParam}`, { credentials: "same-origin", signal: detailAbort.signal })
        }
      }
      if (!res.ok) return
      const data = (await res.json()).data || {}
      const related = (data.items || []).filter((t) => String(t.id) !== String(topic.id)).slice(0, 8)
      // 灯箱左右切换范围：当前壁纸 + 相关壁纸，先填充再渲染。
      lightboxItems = [{ image, title: topic.title }].concat(
        related
          .map((item) => {
            const cover = item.cover || firstImage(item.rawBody)
            return cover ? { image: cover, title: item.title } : null
          })
          .filter(Boolean),
      )
      if (!related.length) return
      const section = el("section", "wallpaper-related")
      section.appendChild(el("h2", "wallpaper-related-title", "相关壁纸"))
      const grid = el("div", "wallpaper-related-grid")
      for (const item of related) {
        const cover = item.cover || firstImage(item.rawBody)
        if (!cover) continue
        const a = el("a", "wallpaper-related-card")
        a.href = `/t/${item.id}`
        const rimg = el("img", "wallpaper-related-image")
        rimg.loading = "lazy"
        rimg.decoding = "async"
        rimg.alt = item.title || "壁纸"
        rimg.src = thumb(cover)
        a.appendChild(rimg)
        a.appendChild(el("span", "wallpaper-related-name", item.title || "壁纸"))
        grid.appendChild(a)
      }
      section.appendChild(grid)
      detailRoot.appendChild(section)
    } catch (_) {
      // 相关推荐失败不影响详情页。
    }
  }

  function detailIDFromPath(pathname) {
    const patterns = [
      /^\/t\/(\d+)/,
      /^\/topic\/(\d+)/,
      /^\/thread-(\d+)/,
      /^\/archives\/(\d+)/,
    ]
    for (const pattern of patterns) {
      const match = pattern.exec(pathname || "")
      if (match) return match[1]
    }
    return ""
  }

  function mountDetail(ctx) {
    const id = detailIDFromPath(ctx.pathname)
    if (!id || detailId === id) return
    detailId = id
    detailAbort = new AbortController()
    fetch(`/api/topics/${id}`, { credentials: "same-origin", signal: detailAbort.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        const topic = payload?.data?.topic
        if (!topic || !isWallpaperCategory(topic)) return
        detailUser = payload.data.viewer || null
        detailLiked = !!payload.data.liked
        detailBookmarked = !!payload.data.bookmarked
        detailPosts = payload.data.posts || []
        // 接口未显式返回 viewer 时，用 auth/me 判断登录态。
        const me = detailUser ? Promise.resolve(detailUser) : fetch("/api/auth/me", { credentials: "same-origin" }).then((r) => r.json()).then((p) => p.data || null).catch(() => null)
        return me.then((user) => {
          detailUser = user
          return buildDetail(topic)
        })
      })
      .catch(() => {})
  }

  function unmountDetail() {
    closeLightbox()
    detailCaptcha?.remove()
    detailCaptcha = null
    detailObserver?.disconnect()
    detailObserver = null
    detailAbort?.abort()
    detailAbort = null
    detailRoot?.remove()
    detailRoot = null
    detailId = ""
    commentsExpanded = false
    lightboxItems = []
    lightboxIndex = 0
    const main = document.querySelector("main > div")
    if (main) main.style.display = ""
  }

  function syncFilterUI() {
    const qs = homeSearch()
    const sort = qs.get("sort") || "latest"
    const tag = qs.get("tag") || ""
    document.querySelectorAll(".wallflow-sort-button").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.sort === sort)
    })
    document.querySelectorAll(".wallflow-chip").forEach((chip) => {
      chip.classList.toggle("is-active", (chip.dataset.tag || "") === tag)
    })
  }

  function resetFeed(items) {
    const source = document.querySelector(".image-feed")
    if (!source) return
    const count = readColumnCount(source)
    columnCount = count
    cloneFeed?.remove()
    source.style.display = "none"
    source.classList.add("wallflow-source")
    const feed = document.createElement("div")
    feed.className = "wallflow-feed is-masonry"
    feed.style.setProperty("--wallflow-columns", String(count))
    source.parentElement.insertBefore(feed, source.nextSibling)
    cloneFeed = feed
    const columns = []
    for (let i = 0; i < count; i++) {
      const col = document.createElement("div")
      col.className = "wallflow-column"
      feed.appendChild(col)
      columns.push(col)
    }
    items.forEach((topic, index) => {
      const node = card(topic)
      applyCardDisplay(node, themeConfig)
      bindHoverInfo(node)
      ensureQuickDownload(node)
      columns[index % count].appendChild(node)
    })
    prepareAllImages(feed)
  }

  async function applyFeedFilter({ sort, tag, push = true }) {
    const url = new URL(window.location.href)
    const hash = new URLSearchParams(url.hash.replace(/^#/, ""))
    if (sort !== undefined) {
      url.searchParams.delete("sort")
      if (sort) hash.set("sort", sort)
      else hash.delete("sort")
    }
    if (tag !== undefined) {
      url.searchParams.delete("tag")
      if (tag) hash.set("tag", tag)
      else hash.delete("tag")
    }
    url.searchParams.delete("page")
    url.hash = hash.toString()
    if (push) {
      history.pushState({ ...(history.state || {}) }, "", url.toString())
    }
    syncFilterUI()
    filterAbort?.abort()
    filterAbort = new AbortController()
    filterBusy = true
    const feed = activeFeed()
    const scrollY = window.scrollY
    feed?.setAttribute("aria-busy", "true")
    try {
      const res = await fetch(`/api/topics?${params(1)}`, { credentials: "same-origin", signal: filterAbort.signal })
      if (!res.ok) throw new Error("filter failed")
      const data = (await res.json()).data || {}
      const items = data.items || []
      page = 1
      total = Number(data.total || items.length)
      loaded = items.length
      done = items.length < 15 || loaded >= total
      seen.clear()
      items.forEach((topic) => seen.add(String(topic.id)))
      resetFeed(items)
      sentinel?.classList.toggle("is-done", done)
      if (sentinel) sentinel.textContent = done ? "已经到底了" : "继续下滑加载更多"
      // 保留当前阅读位置，不滚动、不闪白、不显示整页加载。
      window.scrollTo({ top: scrollY, behavior: "instant" })
    } catch (err) {
      if (err.name !== "AbortError") notice("筛选加载失败，请重试")
    } finally {
      feed?.removeAttribute("aria-busy")
      filterBusy = false
    }
  }

  function ensureHomeTools() {
    const feed = document.querySelector(".image-feed")
    if (!feed || feed.parentElement.querySelector(".wallflow-home-tools")) return
    const tools = el("div", "wallflow-home-tools")
    const sort = el("div", "wallflow-sort")
    const current = homeSearch().get("sort") || "latest"
    ;[["latest", "最新"], ["hot", "热门"]].forEach(([key, label]) => {
      const btn = el("button", `wallflow-sort-button${current === key ? " is-active" : ""}`, label)
      btn.type = "button"
      btn.dataset.sort = key
      btn.addEventListener("click", () => void applyFeedFilter({ sort: key }))
      sort.appendChild(btn)
    })
    const chipRow = el("div", "wallflow-chips")
    const activeTag = homeSearch().get("tag") || ""
    const renderChips = (items) => {
      chipRow.textContent = ""
      const makeChip = (slug, label, count) => {
        const chip = el("button", `wallflow-chip${activeTag === slug ? " is-active" : ""}`)
        chip.type = "button"
        chip.dataset.tag = slug
        chip.appendChild(el("span", "", label))
        if (count) chip.appendChild(el("span", "wallflow-chip-count", String(count)))
        chip.addEventListener("click", () => void applyFeedFilter({ tag: slug }))
        return chip
      }
      chipRow.appendChild(makeChip("", "全部", 0))
      items.forEach((item) => chipRow.appendChild(makeChip(item.slug, item.name, item.count)))
    }
    // 先用固定集合占位，再按真实标签使用量刷新，避免新增标签需要改主题。
    renderChips([
      { slug: "竖屏", name: "竖屏", count: 0 },
      { slug: "横屏", name: "横屏", count: 0 },
    ])
    fetch("/api/tags", { credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        const items = (payload?.data?.items || [])
          .filter((tag) => (tag.count || 0) > 0)
          .sort((a, b) => (b.count || 0) - (a.count || 0))
          .slice(0, 8)
        if (items.length) renderChips(items)
      })
      .catch(() => {})

    tools.appendChild(sort)
    tools.appendChild(chipRow)
    feed.parentElement.insertBefore(tools, feed)

    backTop = el("button", "wallflow-back-top", "↑ 回到顶部")
    backTop.type = "button"
    backTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }))
    document.body.appendChild(backTop)
    const onScroll = () => backTop?.classList.toggle("is-visible", window.scrollY > 900)
    window.addEventListener("scroll", onScroll, { passive: true })
    backTop._cleanup = () => window.removeEventListener("scroll", onScroll)
  }

  function trackScroll() {
    if (scrollSaveHandler) return
    scrollSaveHandler = () => {
      clearTimeout(scrollSaveTimer)
      scrollSaveTimer = setTimeout(() => {
        savedScroll = window.scrollY
        try {
          history.replaceState({ ...(history.state || {}), wallflowScroll: savedScroll }, "", location.href)
        } catch (_) {}
      }, 120)
    }
    window.addEventListener("scroll", scrollSaveHandler, { passive: true })
  }

  function mount(ctx) {
    themeConfig = ctx?.config || {}
    const detailID = detailIDFromPath(ctx?.pathname)
    if (detailID) {
      if (detailId === detailID) return
      unmount()
      mountDetail(ctx)
      return
    }
    if (ctx?.pathname !== "/") {
      unmount()
      unmountDetail()
      return
    }
    const currentSearch = window.location.search
    if (mountedPath === "/" && cloneFeed && searchSnapshot !== currentSearch) unmount()
    if (mountedPath === "/" && cloneFeed && cloneFeed.querySelector(".wallflow-column")) return
    unmount()
    const feed = document.querySelector(".image-feed")
    if (!feed) {
      waitObserver = new MutationObserver(() => {
        if (document.querySelector(".image-feed")) {
          waitObserver?.disconnect()
          waitObserver = null
          mount(ctx)
        }
      })
      waitObserver.observe(document.body, { childList: true, subtree: true })
      return
    }
    mountedPath = "/"
    searchSnapshot = currentSearch
    trackScroll()
    const stateY = Number(history.state?.wallflowScroll || 0)
    if (stateY > 0) {
      savedScroll = stateY
      restoreScroll = true
    }
    document.body.classList.add("wallflow-home")
    themeConfig = ctx?.config || {}
    page = Math.max(1, Number(new URLSearchParams(window.location.search).get("page") || 1) || 1)
    buildColumns(feed)
    const rendered = activeFeed()
    loaded = rendered ? rendered.querySelectorAll(".image-card").length : 0
    seen.clear()
    rendered?.querySelectorAll(".image-card").forEach((el) => {
      const id = el.getAttribute("href")?.split("/").pop()
      if (id) seen.add(id)
    })
    done = false
    applyAllCardDisplay(themeConfig)
    prepareAllImages(rendered || feed)
    hidePager()
    ensureHomeTools()
    if (restoreScroll) {
      const y = savedScroll
      restoreScroll = false
      // 等 React 重新渲染完并给出最小高度后再恢复，必要时重试几次。
      const restore = (attempt) => {
        cancelAnimationFrame(restoreScrollTimer)
        restoreScrollTimer = requestAnimationFrame(() => {
          window.scrollTo({ top: y, behavior: "instant" })
          if (document.body.scrollHeight < y + window.innerHeight && attempt < 12) restore(attempt + 1)
        })
      }
      restore(0)
    }

    sentinel = document.createElement("button")
    sentinel.type = "button"
    sentinel.className = "wallflow-sentinel"
    sentinel.textContent = "继续下滑加载更多"
    sentinel.addEventListener("click", () => {
      if (done) return
      sentinel.textContent = "继续下滑加载更多"
      void loadMore()
    })
    feed.parentElement?.appendChild(sentinel)

    userScrolled = false
    scrollHandler = () => {
      userScrolled = true
    }
    window.addEventListener("scroll", scrollHandler, { passive: true })
    if (!("IntersectionObserver" in window)) {
      sentinel.textContent = "点击加载更多"
      return
    }
    observer = new IntersectionObserver(
      (entries) => {
        if (userScrolled && entries.some((entry) => entry.isIntersecting)) void loadMore()
      },
      { rootMargin: "600px 0px" },
    )
    observer.observe(sentinel)
  }

  function unmount() {
    cancelAnimationFrame(restoreScrollTimer)
    restoreScrollTimer = null
    if (scrollSaveHandler) {
      window.removeEventListener("scroll", scrollSaveHandler)
      scrollSaveHandler = null
    }
    clearTimeout(scrollSaveTimer)
    unmountDetail()
    waitObserver?.disconnect()
    waitObserver = null
    if (scrollHandler) {
      window.removeEventListener("scroll", scrollHandler)
      scrollHandler = null
    }
    if (resizeHandler) {
      window.removeEventListener("resize", resizeHandler)
      resizeHandler = null
    }
    if (popHandler) {
      window.removeEventListener("popstate", popHandler)
      popHandler = null
    }
    filterAbort?.abort()
    filterAbort = null
    filterBusy = false
    observer?.disconnect()
    observer = null
    controller?.abort()
    controller = null
    sentinel?.remove()
    sentinel = null
    loading = false
    mountedPath = ""
    document.body.classList.remove("wallflow-home")
    document.querySelector(".wallflow-home-tools")?.remove()
    if (backTop) {
      backTop._cleanup?.()
      backTop.remove()
      backTop = null
    }
    cloneFeed?.remove()
    cloneFeed = null
    const feed = document.querySelector(".image-feed")
    if (feed) {
      feed.style.display = ""
      feed.classList.remove("wallflow-source")
    }
    columnCount = 0
  }

  window.TideTheme = { mount, unmount }
})()
