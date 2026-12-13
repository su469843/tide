/* Wallflow：首页图片瀑布流无限加载。系统只提供 /api/topics 与挂载点。 */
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
  const seen = new Set()

  const thumb = (url) => (url ? url + (url.includes("?") ? "&" : "?") + "w=720" : "")

  function params(nextPage) {
    const qs = new URLSearchParams(window.location.search)
    qs.set("page", String(nextPage))
    qs.set("size", "15")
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
        feed.appendChild(card(topic))
        appended++
      }
      loaded += appended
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

  function mount(ctx) {
    unmount()
    if (ctx?.pathname !== "/") return
    const feed = document.querySelector(".image-feed")
    if (!feed) {
      // SPA 首屏数据晚于主题挂载：等图片容器出现再启动。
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
    setup(ctx)
  }

  function setup() {
    const feed = document.querySelector(".image-feed")
    if (!feed) return
    page = Math.max(1, Number(new URLSearchParams(window.location.search).get("page") || 1) || 1)
    loaded = document.querySelectorAll(".image-card").length
    seen.clear()
    document.querySelectorAll(".image-card").forEach((el) => {
      const id = el.getAttribute("href")?.split("/").pop()
      if (id) seen.add(id)
    })
    done = false
    sentinel = document.createElement("div")
    sentinel.className = "wallflow-sentinel"
    sentinel.textContent = "继续下滑加载更多"
    feed.parentElement?.appendChild(sentinel)
    if (!("IntersectionObserver" in window)) return
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore()
      },
      { rootMargin: "600px 0px" },
    )
    observer.observe(sentinel)
  }

  function unmount() {
    waitObserver?.disconnect()
    waitObserver = null
    observer?.disconnect()
    observer = null
    controller?.abort()
    controller = null
    sentinel?.remove()
    sentinel = null
    loading = false
  }

  window.TideTheme = { mount, unmount }
})()
