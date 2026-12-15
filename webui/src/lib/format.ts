export function timeAgo(input?: string | null): string {
  if (!input) return ""
  const then = new Date(input).getTime()
  if (Number.isNaN(then)) return ""
  const diff = Date.now() - then
  const sec = Math.floor(diff / 1000)
  if (sec < 60) return "刚刚"
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} 分钟前`
  const hour = Math.floor(min / 60)
  if (hour < 24) return `${hour} 小时前`
  const day = Math.floor(hour / 24)
  if (day < 30) return `${day} 天前`
  const d = new Date(then)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

export function numberShort(n: number): string {
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, "") + "w"
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k"
  return String(n ?? 0)
}

export function displayName(u?: { nickname?: string } | null): string {
  const nickname = u?.nickname?.trim()
  if (nickname) return nickname
  return "匿名"
}

// thumbUrl 给站内上传图片加按需缩略图参数；外链原样返回。
export function thumbUrl(url?: string | null, width = 640): string {
  if (!url) return ""
  let target = url
  // 旧帖子封面常是绝对地址：同源 /uploads/ 也转成相对路径，才能带上缩略参数。
  if (/^https?:\/\//i.test(url)) {
    try {
      const parsed = new URL(url)
      if (typeof window !== "undefined" && parsed.origin === window.location.origin && parsed.pathname.startsWith("/uploads/")) {
        target = parsed.pathname + parsed.search
      }
    } catch {
      // 无效地址保持原样
    }
  }
  if (!target.startsWith("/uploads/")) return url
  return target + (target.includes("?") ? "&" : "?") + `w=${width}`
}

export function initials(name?: string): string {
  if (!name) return "?"
  return name.trim().slice(0, 1).toUpperCase()
}

const palette: Record<string, string> = {
  sky: "bg-sky-500/12 text-sky-700 dark:text-sky-300 ring-sky-500/25",
  violet: "bg-violet-500/12 text-violet-700 dark:text-violet-300 ring-violet-500/25",
  emerald: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 ring-emerald-500/25",
  amber: "bg-amber-500/14 text-amber-700 dark:text-amber-300 ring-amber-500/25",
  rose: "bg-rose-500/12 text-rose-700 dark:text-rose-300 ring-rose-500/25",
  cyan: "bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 ring-cyan-500/25",
}

export function categoryTone(color?: string): string {
  return palette[color || ""] || palette.cyan
}
