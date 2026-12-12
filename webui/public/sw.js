/* 潮汐 Tide Service Worker —— 应用外壳离线缓存与静态资源秒开。
 * 策略：
 *  - 页面导航：网络优先，成功后把最新首页写入外壳缓存；离线时回退到缓存的外壳（SPA 仍可打开）。
 *  - /api/*、/uploads/*：不接管，始终走网络，保证数据实时。
 *  - 静态资源（哈希产物与图片字体）：缓存优先，命中即返回，未命中回源并写入运行时缓存。
 * 升级：修改 VERSION 会在 activate 时清理旧版本缓存；哈希命名资源本身不可变。
 */
const VERSION = "tide-pwa-v1"
const SHELL_CACHE = VERSION + "-shell"
const RUNTIME_CACHE = VERSION + "-runtime"
const SHELL_ASSETS = [
  "/",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/favicon-32.png",
]

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE)
      await Promise.allSettled(
        SHELL_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: "reload" })).catch(() => {}),
        ),
      )
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)),
      )
      await self.clients.claim()
    })(),
  )
})

const STATIC_RE = /\.(?:png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|css|js|mjs)$/i

self.addEventListener("fetch", (event) => {
  const req = event.request
  if (req.method !== "GET") return

  let url
  try {
    url = new URL(req.url)
  } catch {
    return
  }
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/uploads/")) return
  if (url.pathname === "/sw.js") return

  if (req.mode === "navigate") {
    event.respondWith(networkFirstNavigation(req))
    return
  }
  if (url.pathname.startsWith("/assets/") || STATIC_RE.test(url.pathname)) {
    event.respondWith(cacheFirstStatic(req))
  }
})

async function networkFirstNavigation(req) {
  try {
    const fresh = await fetch(req)
    if (fresh && fresh.status === 200 && fresh.type === "basic") {
      const cache = await caches.open(SHELL_CACHE)
      cache.put("/", fresh.clone()).catch(() => {})
    }
    return fresh
  } catch (err) {
    const cache = await caches.open(SHELL_CACHE)
    const cached = await cache.match("/")
    if (cached) return cached
    return new Response("当前处于离线状态，且暂无可用缓存页面。", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    })
  }
}

async function cacheFirstStatic(req) {
  const cache = await caches.open(RUNTIME_CACHE)
  const cached = await cache.match(req)
  if (cached) return cached
  try {
    const res = await fetch(req)
    if (res && res.status === 200 && (res.type === "basic" || res.type === "default")) {
      cache.put(req, res.clone()).catch(() => {})
    }
    return res
  } catch (err) {
    const shell = await caches.open(SHELL_CACHE)
    const hit = await shell.match(req)
    return hit || Response.error()
  }
}
