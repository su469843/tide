// 注册 Service Worker：仅在生产构建中启用，用于离线外壳与二次打开秒开。
// 开发环境跳过，避免 SW 缓存干扰 Vite HMR。
export function registerPWA(): void {
  if (typeof window === "undefined") return
  if (!("serviceWorker" in navigator)) return
  if (!import.meta.env.PROD) return

  const register = () => {
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch((err) => console.warn("[pwa] service worker 注册失败", err))
  }

  if (document.readyState === "complete") {
    register()
  } else {
    window.addEventListener("load", register, { once: true })
  }
}
