import { useState } from "react"
import { Loader2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const API = "/api/plugins/tide_music-search"

const PLATFORMS = [
  { id: "all", label: "全部平台" },
  { id: "qq", label: "QQ音乐" },
  { id: "netease", label: "网易云音乐" },
  { id: "kuwo", label: "酷我音乐" },
  { id: "kugou", label: "酷狗音乐" },
  { id: "migu", label: "咪咕音乐" },
  { id: "qishui", label: "汽水音乐" },
]

type SongItem = {
  platform: string
  id: string
  name: string
  artist?: string
  album?: string
  cover?: string
  duration?: number
  playable?: boolean
}

function formatDuration(sec?: number) {
  if (!sec || sec < 0) return ""
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s < 10 ? "0" : ""}${s}`
}

export function MusicSearch({ onInsert, onClose }: { onInsert: (markup: string) => void; onClose: () => void }) {
  const [platform, setPlatform] = useState("all")
  const [keyword, setKeyword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [results, setResults] = useState<SongItem[] | null>(null)

  async function search() {
    const value = keyword.trim()
    if (!value) {
      setError("请输入歌曲名或歌手")
      return
    }
    setLoading(true)
    setError("")
    try {
      const query = new URLSearchParams({ keyword: value, platform, limit: "20" }).toString()
      const res = await fetch(`${API}/search?${query}`, { credentials: "same-origin" })
      const payload = await res.json().catch(() => null)
      if (!res.ok || !payload?.ok) throw new Error(payload?.error || "音乐插件未启用或不可用")
      const list = (payload?.data?.list || []) as SongItem[]
      setResults(list)
      if (!list.length) setError("没有找到相关歌曲")
    } catch (e: any) {
      setResults(null)
      setError(e?.message || "搜索失败")
    } finally {
      setLoading(false)
    }
  }

  function insert(item: SongItem) {
    onInsert(`[music](${item.platform}:${item.id})`)
    onClose()
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <select
          value={platform}
          onChange={(e) => setPlatform(e.target.value)}
          className="h-9 shrink-0 rounded-lg border border-border bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {PLATFORMS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              void search()
            }
          }}
          placeholder="歌曲名 / 歌手"
          className="h-9"
        />
        <Button type="button" size="sm" className="h-9 shrink-0 rounded-lg" onClick={() => void search()} disabled={loading}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
        </Button>
      </div>

      {error && <p className="rounded-md bg-secondary/60 px-3 py-2 text-xs text-muted-foreground">{error}</p>}

      {results && results.length > 0 && (
        <div className="max-h-[46vh] space-y-1.5 overflow-y-auto pr-1">
          {results.map((item) => (
            <div
              key={`${item.platform}:${item.id}`}
              className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/20 p-2"
            >
              {item.cover ? (
                <img src={item.cover} alt="" loading="lazy" className="size-10 shrink-0 rounded-lg object-cover" />
              ) : (
                <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-muted-foreground">♪</div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{item.name}</p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {[item.artist, item.album].filter(Boolean).join(" · ") || "未知"}
                  {item.duration ? ` · ${formatDuration(item.duration)}` : ""}
                </p>
              </div>
              {item.playable === false && (
                <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">不可播放</span>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className={cn("h-7 shrink-0 rounded-lg px-2 text-xs")}
                onClick={() => insert(item)}
              >
                插入
              </Button>
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        插入后帖子内显示播放器与同步歌词。部分平台受版权限制可能无法直接播放。
      </p>
    </div>
  )
}
