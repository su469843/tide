import {
  createAudioObjectURL,
  fetchMusicAudio,
  getMusicCache,
  putMusicCache,
  releaseAudioObjectURL,
} from "@/lib/music-cache"

const MUSIC_API = "/api/plugins/tide_music-search"

const PLATFORM_LABELS: Record<string, string> = {
  qq: "QQ音乐",
  netease: "网易云音乐",
  kuwo: "酷我音乐",
  kugou: "酷狗音乐",
  migu: "咪咕音乐",
  qishui: "汽水音乐",
}

const PLAY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.54.84l10.29-6.86a1 1 0 0 0 0-1.68L9.54 4.3A1 1 0 0 0 8 5.14Z" fill="currentColor"/></svg>`
const PAUSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/></svg>`
const CHEVRON_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`

type Song = {
  name?: string
  artist?: string
  album?: string
  cover?: string
  duration?: number
}

type Lyric = {
  lrc?: string
}

type Envelope<T> = { ok?: boolean; data?: T; error?: string }

export type LyricLine = { time: number; text: string }

async function getJSON<T>(path: string, params: Record<string, string>): Promise<T> {
  const query = new URLSearchParams(params).toString()
  const res = await fetch(`${MUSIC_API}/${path}?${query}`, { credentials: "same-origin" })
  const payload = (await res.json().catch(() => null)) as Envelope<T> | null
  if (!res.ok || !payload?.ok) throw new Error(payload?.error || "音乐服务不可用")
  return (payload?.data || ({} as T)) as T
}

export function parseLRC(lrc: string): LyricLine[] {
  if (!lrc) return []
  const lines: LyricLine[] = []
  const tag = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g
  for (const raw of lrc.split(/\r?\n/)) {
    const times: number[] = []
    let match: RegExpExecArray | null
    let end = 0
    tag.lastIndex = 0
    while ((match = tag.exec(raw))) {
      const minute = Number(match[1]) || 0
      const second = Number(match[2]) || 0
      const fraction = match[3] ? Number((match[3] + "00").slice(0, 3)) / 1000 : 0
      times.push(minute * 60 + second + fraction)
      end = tag.lastIndex
    }
    if (!times.length) continue
    const text = raw.slice(end).trim()
    for (const time of times) lines.push({ time, text })
  }
  return lines.sort((a, b) => a.time - b.time)
}

function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s < 10 ? "0" : ""}${s}`
}

function safeCover(raw?: string) {
  if (!raw) return ""
  try {
    const u = new URL(raw, location.href)
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : ""
  } catch {
    return ""
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string) {
  const node = document.createElement(tag)
  if (className) node.className = className
  return node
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

function mountMusic(block: HTMLElement) {
  const directSrc = block.dataset.src || ""
  const platform = (block.dataset.platform || "").toLowerCase()
  const id = block.dataset.id || ""
  const label = directSrc ? "本站音频" : PLATFORM_LABELS[platform] || platform
  if (!directSrc && (!platform || !id || !PLATFORM_LABELS[platform])) {
    block.textContent = "音乐信息无效"
    return
  }

  block.classList.add("tide-music")

  const card = el("div", "tide-music-card")
  card.dataset.state = "idle"

  const disc = el("div", "tide-music-disc")
  const note = el("span", "tide-music-note")
  note.textContent = "♪"
  disc.append(note)

  const main = el("div", "tide-music-main")
  const head = el("div", "tide-music-head")
  const title = el("strong", "tide-music-title")
  title.textContent = directSrc ? block.dataset.title || audioTitle(directSrc) : "加载中…"
  const source = el("span", "tide-music-source")
  source.textContent = directSrc ? audioSource(directSrc) : label
  head.append(title, source)

  const range = el("input", "tide-music-range")
  range.type = "range"
  range.min = "0"
  range.max = "100"
  range.step = "0.1"
  range.value = "0"
  range.setAttribute("aria-label", "播放进度")

  const times = el("div", "tide-music-times")
  const current = el("span")
  current.textContent = "0:00"
  const duration = el("span")
  duration.textContent = "0:00"
  times.append(current, duration)
  main.append(head, range, times)

  const toggle = el("button", "tide-music-toggle")
  toggle.type = "button"
  toggle.setAttribute("aria-label", "播放")
  toggle.innerHTML = PLAY_ICON
  toggle.disabled = !directSrc

  card.append(disc, main, toggle)

  const lyrics = el("div", "tide-music-lyrics")
  lyrics.hidden = true
  const lyricsInner = el("div", "tide-music-lyrics-inner")
  lyrics.append(lyricsInner)

  const lyricsBar = el("button", "tide-music-lyrics-toggle")
  lyricsBar.type = "button"
  lyricsBar.hidden = true
  lyricsBar.setAttribute("aria-expanded", "false")
  const lyricsPreview = el("span", "tide-music-lyrics-preview")
  lyricsPreview.textContent = "歌词"
  const lyricsChevron = el("span", "tide-music-lyrics-chevron")
  lyricsChevron.innerHTML = CHEVRON_ICON
  lyricsBar.append(lyricsPreview, lyricsChevron)

  const foot = el("div", "tide-music-foot")
  foot.textContent = directSrc ? `${audioSource(directSrc)} · 点击播放` : `${label} · 点击播放，歌词随进度滚动`

  const audio = el("audio", "tide-music-audio")
  audio.preload = directSrc ? "metadata" : "none"
  if (directSrc) audio.src = directSrc

  block.replaceChildren(card, lyricsBar, lyrics, foot, audio)

  let lines: LyricLine[] = []
  let lineNodes: HTMLElement[] = []
  let activeIndex = -2
  let lyricsExpanded = false
  let songLoaded = false
  let urlLoaded = !!directSrc
  let blobReady = false
  let objectURL = ""
  let loading = false
  let failed = false

  const setState = (state: string) => {
    card.dataset.state = state
    toggle.innerHTML = audio.paused ? PLAY_ICON : PAUSE_ICON
    toggle.setAttribute("aria-label", audio.paused ? "播放" : "暂停")
  }

  const syncProgress = () => {
    const dur = audio.duration
    const cur = audio.currentTime
    const pct = dur > 0 ? (cur / dur) * 100 : 0
    range.value = String(pct)
    range.style.setProperty("--pct", `${pct}%`)
    current.textContent = formatTime(cur)
    duration.textContent = formatTime(dur)
  }

  const setLyricsExpanded = (expanded: boolean) => {
    lyricsExpanded = expanded
    lyrics.hidden = !expanded || lines.length === 0
    lyricsBar.setAttribute("aria-expanded", expanded ? "true" : "false")
    lyricsBar.setAttribute("aria-label", expanded ? "收起歌词" : "展开歌词")
    lyricsBar.classList.toggle("is-open", expanded)
  }

  const previewLyric = (index: number) => {
    if (!lines.length) return
    const line = index >= 0 ? lines[index] : lines.find((item) => item.text)
    lyricsPreview.textContent = line?.text || "…"
  }

  const highlight = () => {
    if (!lineNodes.length) return
    const t = audio.currentTime + 0.2
    let index = -1
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time <= t) index = i
      else break
    }
    if (index === activeIndex) return
    activeIndex = index
    lineNodes.forEach((node, i) => node.classList.toggle("active", i === index))
    previewLyric(index)
    if (!lyricsExpanded || index < 0) return
    const node = lineNodes[index]
    const top = node.offsetTop - lyrics.clientHeight / 2 + node.clientHeight / 2
    lyrics.scrollTo({ top: Math.max(0, top), behavior: "smooth" })
  }

  const renderLyrics = () => {
    lyricsInner.replaceChildren()
    lineNodes = []
    lines.forEach((line) => {
      const node = el("p", "tide-music-line")
      node.textContent = line.text || "…"
      lyricsInner.append(node)
      lineNodes.push(node)
    })
    lyricsBar.hidden = lines.length === 0
    lyrics.hidden = !lyricsExpanded || lines.length === 0
    activeIndex = -2
    previewLyric(-1)
    highlight()
  }

  lyricsBar.addEventListener("click", () => setLyricsExpanded(!lyricsExpanded))

  const loadSong = async () => {
    if (directSrc || songLoaded || loading) return
    loading = true
    try {
      const [song, lyric] = await Promise.all([
        getJSON<Song>("song", { platform, id }).catch(() => null),
        getJSON<Lyric>("lyric", { platform, id }).catch(() => null),
      ])
      songLoaded = true
      if (song) {
        title.textContent = song.name || "未知歌曲"
        const parts = [song.artist, song.album].filter(Boolean)
        source.textContent = parts.length ? `${parts.join(" · ")}` : label
        const cover = safeCover(song.cover)
        if (cover) {
          const img = el("img", "tide-music-cover")
          img.src = cover
          img.alt = ""
          img.loading = "lazy"
          img.addEventListener("load", () => disc.classList.add("has-cover"), { once: true })
          disc.append(img)
        }
        if (song.duration) duration.textContent = formatTime(song.duration)
      }
      if (lyric?.lrc) {
        lines = parseLRC(lyric.lrc)
        renderLyrics()
      }
      toggle.disabled = false
      // Resolve the source ahead of the first click so play() runs inside the
      // user gesture; otherwise autoplay policies may reject it.
      void prepareURL().catch(() => {})
    } catch {
      failed = true
      title.textContent = "音乐加载失败"
      foot.textContent = "音乐服务不可用，请稍后再试"
    } finally {
      loading = false
    }
  }

  const streamURL = () => `${MUSIC_API}/stream?${new URLSearchParams({ platform, id, quality: "standard" })}`

  const applyBlob = (blob: Blob) => {
    releaseAudioObjectURL(objectURL)
    objectURL = createAudioObjectURL(blob)
    audio.src = objectURL
    blobReady = true
  }

  const prepareURL = async () => {
    if (urlLoaded) return true
    try {
      const cached = await getMusicCache(platform, id, "standard")
      if (cached) applyBlob(cached)
    } catch {
      // Fall through to the stream when local storage is unavailable.
    }
    if (!blobReady) audio.src = streamURL()
    urlLoaded = true
    return true
  }

  const cacheCurrent = async () => {
    if (blobReady) return
    try {
      const result = await fetchMusicAudio(streamURL())
      if (!result) return
      applyBlob(result.blob)
      if (result.cacheable) void putMusicCache(platform, id, "standard", result.blob)
    } catch {
      // Keep the direct stream as the fallback source.
    }
  }

  toggle.addEventListener("click", () => {
    if (audio.paused) {
      if (!urlLoaded) {
        loading = true
        toggle.disabled = true
        foot.textContent = "正在准备音频…"
        void prepareURL()
          .then(async () => {
            if (blobReady) return
            foot.textContent = "正在缓存音频到本机…"
            await cacheCurrent()
            toggle.disabled = false
            return audio.play()
          })
          .then(() => {
            if (blobReady) foot.textContent = "已缓存到本机，下次播放无需重新下载"
          })
          .catch((err: Error) => {
            setState("error")
            foot.textContent = urlLoaded
              ? "已获取播放地址，请再点一次播放"
              : err?.message || "该歌曲暂不可播放"
          })
          .finally(() => {
            loading = false
            if (!audio.paused) return
            toggle.disabled = false
          })
        return
      }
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
    syncProgress()
    highlight()
  })

  audio.addEventListener("loadedmetadata", syncProgress)
  audio.addEventListener("durationchange", syncProgress)
  audio.addEventListener("timeupdate", () => {
    syncProgress()
    highlight()
  })
  audio.addEventListener("play", () => {
    document.querySelectorAll<HTMLAudioElement>(".tide-music-audio").forEach((other) => {
      if (other !== audio) other.pause()
    })
    setState("playing")
  })
  audio.addEventListener("pause", () => setState("paused"))
  audio.addEventListener("ended", () => {
    setState("ended")
    range.value = "0"
    range.style.setProperty("--pct", "0%")
    current.textContent = "0:00"
  })
  audio.addEventListener("error", () => {
    setState("error")
    foot.textContent = "播放失败，地址可能已失效"
  })

  const start = () => {
    if (failed || directSrc) return
    void loadSong()
  }

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect()
          start()
        }
      },
      { rootMargin: "200px" },
    )
    observer.observe(block)
  } else {
    start()
  }
}

export function enhanceMusic(root: HTMLElement | null) {
  if (!root) return
  root.querySelectorAll<HTMLElement>(".tide-media-music").forEach((block) => {
    if (block.dataset.tideMusicMounted === "1") return
    block.dataset.tideMusicMounted = "1"
    mountMusic(block)
  })
}
