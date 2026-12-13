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

  function params(nextPage) {
    const qs = new URLSearchParams(window.location.search)
    qs.set("page", String(nextPage))
    qs.set("size", "15")
    // 首页由主题限定版块时，URL 里没有 categories；翻页必须补上，否则会混入全站内容。
    if (!qs.has("category") && !qs.has("categories") && themeConfig["category-mode"] === "single") {
      const categories = String(themeConfig.categories || "").trim()
      if (categories) qs.set("categories", categories)
    }
    return qs
  }

  function card(topic) {
    const a = document.createElement("a")
    a.className = "image-card"
    a.href = `/t/${topic.id}`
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

  function buildColumns(feed) {
    const cards = Array.from(feed.querySelectorAll(":scope > .image-card"))
    const count = readColumnCount(feed)
    if (count === columnCount && feed.querySelector(".wallflow-column")) return
    columnCount = count
    feed.classList.add("is-masonry")
    feed.textContent = ""
    const columns = []
    for (let i = 0; i < count; i++) {
      const col = document.createElement("div")
      col.className = "wallflow-column"
      feed.appendChild(col)
      columns.push(col)
    }
    // 首屏按顺序轮转，避免等图片加载导致布局抖动。
    cards.forEach((item, index) => columns[index % count].appendChild(item))
  }

  function shortestColumn(feed) {
    const columns = Array.from(feed.querySelectorAll(":scope > .wallflow-column"))
    if (!columns.length) return null
    // 图片异步加载，offsetHeight 不可靠；按卡片数量分配，避免把新图堆到某一列。
    return columns.reduce((best, col) => (col.children.length < best.children.length ? col : best), columns[0])
  }

  async function loadMore() {
    if (loading || done) return
    const feed = document.querySelector(".image-feed")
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
      for (const topic of items) {
        const id = String(topic.id)
        if (seen.has(id)) continue
        seen.add(id)
        const target = shortestColumn(feed) || feed
        target.appendChild(card(topic))
        appended++
      }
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

  async function buildDetail(topic) {
    const image = topic.cover || firstImage(topic.rawBody)
    const main = document.querySelector("main > div")
    if (!main || !image) return

    detailRoot = el("div", "wallpaper-detail")
    const layout = el("div", "wallpaper-detail-layout")
    detailRoot.appendChild(layout)

    const preview = el("figure", "wallpaper-preview")
    const img = el("img", "wallpaper-preview-image")
    img.alt = topic.title || "壁纸"
    img.decoding = "async"
    img.src = image
    preview.appendChild(img)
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

    const download = el("a", "wallpaper-download", "下载原图")
    download.href = image
    download.setAttribute("download", "")
    download.target = "_blank"
    download.rel = "noopener"
    panel.appendChild(download)

    const back = el("a", "wallpaper-back", "返回壁纸首页")
    back.href = "/"
    panel.appendChild(back)

    layout.appendChild(panel)
    main.style.display = "none"
    main.parentElement.appendChild(detailRoot)

    img.addEventListener("load", () => {
      resValue.textContent = `${img.naturalWidth} × ${img.naturalHeight}`
      preview.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`
      // 竖图限高，避免整页被拉长；横图按宽度展示。
      if (img.naturalHeight > img.naturalWidth) {
        preview.classList.add("is-portrait")
      }
    }, { once: true })
    img.addEventListener("error", () => {
      resValue.textContent = "图片加载失败"
    }, { once: true })

    // 相关壁纸：同版块其他主题，取当前页靠前且非本帖的 8 条。
    try {
      const res = await fetch("/api/topics?sort=hot&page=1&size=24&categories=wallpaper", { credentials: "same-origin", signal: detailAbort.signal })
      if (!res.ok) return
      const data = (await res.json()).data || {}
      const related = (data.items || []).filter((t) => String(t.id) !== String(topic.id)).slice(0, 8)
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

  function mountDetail(ctx) {
    const id = ctx.pathname.split("/").pop()
    if (!id || !/^\d+$/.test(id) || detailId === id) return
    detailId = id
    detailAbort = new AbortController()
    fetch(`/api/topics/${id}`, { credentials: "same-origin", signal: detailAbort.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        const topic = payload?.data?.topic
        if (!topic || topic.category?.slug !== "wallpaper") return
        return buildDetail(topic)
      })
      .catch(() => {})
  }

  function unmountDetail() {
    detailObserver?.disconnect()
    detailObserver = null
    detailAbort?.abort()
    detailAbort = null
    detailRoot?.remove()
    detailRoot = null
    detailId = ""
    const main = document.querySelector("main > div")
    if (main) main.style.display = ""
  }

  function mount(ctx) {
    if (ctx?.pathname?.startsWith("/t/")) {
      unmount()
      mountDetail(ctx)
      return
    }
    if (ctx?.pathname !== "/") {
      unmount()
      unmountDetail()
      return
    }
    if (mountedPath === "/" && document.querySelector(".wallflow-column")) return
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
    document.body.classList.add("wallflow-home")
    themeConfig = ctx?.config || {}
    page = Math.max(1, Number(new URLSearchParams(window.location.search).get("page") || 1) || 1)
    loaded = document.querySelectorAll(".image-card").length
    seen.clear()
    document.querySelectorAll(".image-card").forEach((el) => {
      const id = el.getAttribute("href")?.split("/").pop()
      if (id) seen.add(id)
    })
    done = false
    prepareAllImages(feed)
    buildColumns(feed)
    hidePager()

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
    unmountDetail()
    waitObserver?.disconnect()
    waitObserver = null
    if (scrollHandler) {
      window.removeEventListener("scroll", scrollHandler)
      scrollHandler = null
    }
    observer?.disconnect()
    observer = null
    controller?.abort()
    controller = null
    sentinel?.remove()
    sentinel = null
    loading = false
    mountedPath = ""
    document.body.classList.remove("wallflow-home")
    const feed = document.querySelector(".image-feed")
    if (feed) {
      const columns = feed.querySelectorAll(":scope > .wallflow-column")
      columns.forEach((col) => {
        while (col.firstChild) feed.insertBefore(col.firstChild, col)
        col.remove()
      })
      feed.classList.remove("is-masonry")
    }
    columnCount = 0
  }

  window.TideTheme = { mount, unmount }
})()
