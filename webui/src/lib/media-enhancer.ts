import { enhanceMusic } from "./music-player"

const ART_PLAYER_SRC = "/vendor/artplayer/artplayer.min.js"
const HLS_SRC = "/vendor/artplayer/hls.min.js"

declare global {
  interface Window {
    Artplayer?: any
    Hls?: any
    __tideArtLoading?: Promise<void>
    __tideHlsLoading?: Promise<void>
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-tide-src="${src}"]`)
    if (existing) {
      if (existing.dataset.loaded === "1") resolve()
      else {
        existing.addEventListener("load", () => resolve(), { once: true })
        existing.addEventListener("error", () => reject(new Error("load failed")), { once: true })
      }
      return
    }
    const el = document.createElement("script")
    el.src = src
    el.async = true
    el.dataset.tideSrc = src
    el.addEventListener(
      "load",
      () => {
        el.dataset.loaded = "1"
        resolve()
      },
      { once: true },
    )
    el.addEventListener("error", () => reject(new Error("load failed")), { once: true })
    document.head.appendChild(el)
  })
}

function ensureArtplayer(): Promise<void> {
  if (window.Artplayer) return Promise.resolve()
  if (!window.__tideArtLoading) window.__tideArtLoading = loadScript(ART_PLAYER_SRC).catch(() => {})
  return window.__tideArtLoading
}

function ensureHls(): Promise<void> {
  if (window.Hls) return Promise.resolve()
  if (!window.__tideHlsLoading) window.__tideHlsLoading = loadScript(HLS_SRC).catch(() => {})
  return window.__tideHlsLoading
}

function accentColor() {
  const value = getComputedStyle(document.documentElement).getPropertyValue("--foreground").trim()
  return /^#[0-9a-f]{3,8}$/i.test(value) ? value : "#111111"
}

const PLAY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.54.84l10.29-6.86a1 1 0 0 0 0-1.68L9.54 4.3A1 1 0 0 0 8 5.14Z" fill="currentColor"/></svg>`
const PAUSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/></svg>`

function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s < 10 ? "0" : ""}${s}`
}

function audioTitle(url: string) {
  try {
    const parsed = new URL(url, location.href)
    const q = parsed.searchParams.get("title") || parsed.searchParams.get("name")
    if (q) return q
    const base = parsed.pathname.split("/").filter(Boolean).pop() || "音频"
    return decodeURIComponent(base).replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_+]+/g, " ").trim() || "音频"
  } catch {
    return "音频"
  }
}

function audioSource(url: string) {
  try {
    const parsed = new URL(url, location.href)
    if (parsed.origin === location.origin) return "站内音频"
    return parsed.hostname.replace(/^www\./, "")
  } catch {
    return "音频链接"
  }
}

function enhanceAudio(wrapper: HTMLElement) {
  if (wrapper.dataset.tideMusic === "1") return
  const audio = wrapper.querySelector<HTMLAudioElement>("audio")
  if (!audio) return
  const src = audio.getAttribute("src") || audio.querySelector("source")?.getAttribute("src") || ""
  if (!src) return
  wrapper.dataset.tideMusic = "1"
  wrapper.classList.add("tide-music")
  const download = wrapper.querySelector<HTMLAnchorElement>(".tide-media-download")
  const title = audioTitle(src)

  const disc = document.createElement("div")
  disc.className = "tide-music-disc"
  disc.innerHTML = `<span class="tide-music-note">♪</span>`

  const main = document.createElement("div")
  main.className = "tide-music-main"

  const head = document.createElement("div")
  head.className = "tide-music-head"
  const strong = document.createElement("strong")
  strong.className = "tide-music-title"
  strong.textContent = title
  const source = document.createElement("span")
  source.className = "tide-music-source"
  source.textContent = audioSource(src)
  head.append(strong, source)

  const range = document.createElement("input")
  range.type = "range"
  range.className = "tide-music-range"
  range.min = "0"
  range.max = "100"
  range.step = "0.1"
  range.value = "0"
  range.setAttribute("aria-label", "播放进度")

  const times = document.createElement("div")
  times.className = "tide-music-times"
  const current = document.createElement("span")
  current.textContent = "0:00"
  const duration = document.createElement("span")
  duration.textContent = "0:00"
  times.append(current, duration)

  main.append(head, range, times)

  const toggle = document.createElement("button")
  toggle.type = "button"
  toggle.className = "tide-music-toggle"
  toggle.setAttribute("aria-label", "播放")
  toggle.innerHTML = PLAY_ICON

  const footer = document.createElement("div")
  footer.className = "tide-music-foot"
  footer.textContent = "点击播放 · 支持拖动进度"

  const card = document.createElement("div")
  card.className = "tide-music-card"
  card.append(disc, main, toggle)

  audio.controls = false
  audio.removeAttribute("controls")
  audio.preload = "metadata"
  audio.classList.add("tide-music-audio")

  wrapper.replaceChildren(card, footer, audio)
  if (download) {
    download.className = "tide-music-download"
    download.textContent = "下载音频"
    footer.appendChild(document.createTextNode(" · "))
    footer.appendChild(download)
  }

  const sync = () => {
    const dur = audio.duration
    const cur = audio.currentTime
    const pct = dur > 0 ? (cur / dur) * 100 : 0
    range.value = String(pct)
    range.style.setProperty("--pct", `${pct}%`)
    current.textContent = formatTime(cur)
    duration.textContent = formatTime(dur)
  }

  const setState = (state: string) => {
    card.dataset.state = state
    toggle.innerHTML = audio.paused ? PLAY_ICON : PAUSE_ICON
    toggle.setAttribute("aria-label", audio.paused ? "播放" : "暂停")
  }

  toggle.addEventListener("click", () => {
    if (audio.paused) {
      document.querySelectorAll<HTMLAudioElement>(".tide-music-audio").forEach((other) => {
        if (other !== audio) other.pause()
      })
      void audio.play().catch(() => setState("error"))
    } else {
      audio.pause()
    }
  })

  range.addEventListener("input", () => {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return
    audio.currentTime = (Number(range.value) / 100) * audio.duration
    sync()
  })

  audio.addEventListener("loadedmetadata", sync)
  audio.addEventListener("durationchange", sync)
  audio.addEventListener("timeupdate", sync)
  audio.addEventListener("play", () => setState("playing"))
  audio.addEventListener("pause", () => setState("paused"))
  audio.addEventListener("ended", () => {
    setState("ended")
    range.value = "0"
    range.style.setProperty("--pct", "0%")
    current.textContent = "0:00"
  })
  audio.addEventListener("error", () => {
    setState("error")
    footer.textContent = "音频加载失败，请检查地址是否可访问"
  })
  setState("idle")
  sync()
}

async function enhanceVideo(video: HTMLVideoElement) {
  if (video.dataset.tidePlayer === "1" || video.dataset.tidePlayer === "pending") return
  const src = video.getAttribute("src") || video.querySelector("source")?.getAttribute("src") || ""
  if (!src) return
  video.dataset.tidePlayer = "pending"
  try {
    await ensureArtplayer()
    const Artplayer = window.Artplayer
    if (!Artplayer) {
      video.dataset.tidePlayer = "native"
      return
    }
    const poster = video.getAttribute("poster") || ""
    const holder = document.createElement("div")
    holder.className = "tide-dplayer"
    video.parentNode?.insertBefore(holder, video)
    video.style.display = "none"
    const isHls = /\.m3u8(\?|#|$)/i.test(src)
    if (isHls) {
      await ensureHls()
      if (window.Hls) await new Promise((r) => setTimeout(r, 0))
    }
    const options: Record<string, unknown> = {
      container: holder,
      url: src,
      poster,
      volume: 0.6,
      autoplay: false,
      aspectRatio: true,
      setting: true,
      pip: true,
      playbackRate: true,
      fullscreen: true,
      fullscreenWeb: true,
      mini: true,
      mutex: true,
      hotkey: true,
      screenshot: false,
      lock: true,
      autoOrientation: true,
      theme: accentColor(),
      lang: "zh-cn",
    }
    if (isHls) {
      options.type = "m3u8"
      options.customType = {
        m3u8: (videoEl: HTMLVideoElement, url: string, art: any) => {
          if (window.Hls?.isSupported?.()) {
            const hls = new window.Hls()
            hls.loadSource(url)
            hls.attachMedia(videoEl)
            art.hls = hls
          } else if (videoEl.canPlayType("application/vnd.apple.mpegurl")) {
            videoEl.src = url
          }
        },
      }
    }
    try {
      const art = new Artplayer(options)
      video.dataset.tidePlayer = "1"
      art.on("video:error", () => {
        art.destroy?.(false)
        holder.remove()
        video.style.display = ""
        video.dataset.tidePlayer = "native"
      })
    } catch {
      holder.remove()
      video.style.display = ""
      video.dataset.tidePlayer = "native"
    }
  } catch {
    video.dataset.tidePlayer = "native"
  }
}

export function enhanceMedia(root: HTMLElement | null) {
  if (!root) return
  root.querySelectorAll<HTMLElement>(".tide-media-audio").forEach(enhanceAudio)
  root.querySelectorAll<HTMLVideoElement>(".tide-media-video video").forEach((video) => void enhanceVideo(video))
  enhanceMusic(root)
}
