import { useEffect, useRef, useState } from "react"
import { Disc3, FileUp, Link2, Loader2, Music2, PlaySquare, ImagePlus, Paperclip } from "lucide-react"
import { useApp } from "@/context/AppContext"
import { useToast } from "@/components/Toast"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { withJpegAlias } from "@/lib/upload"
import { MusicSearch } from "@/components/MusicSearch"

export type MediaTab = "image" | "video" | "audio" | "music" | "file" | "embed"

const TAB_META: Record<MediaTab, { label: string; icon: typeof ImagePlus; hint: string }> = {
  image: { label: "图片", icon: ImagePlus, hint: "上传图片或粘贴图片地址，插入为 Markdown 图片。" },
  video: { label: "视频", icon: PlaySquare, hint: "上传 mp4/webm，或粘贴直链，插入原生播放器。" },
  audio: { label: "音频", icon: Music2, hint: "上传 mp3/m4a，或粘贴直链，插入音频播放器。" },
  music: { label: "音乐", icon: Disc3, hint: "搜索第三方平台歌曲，插入带同步歌词的播放器。" },
  file: { label: "附件", icon: Paperclip, hint: "上传文档或压缩包，插入下载链接。" },
  embed: { label: "第三方", icon: Link2, hint: "粘贴 B 站、YouTube、Vimeo 或网易云链接。" },
}

const EMBED_HOSTS = ["bilibili.com", "b23.tv", "youtube.com", "youtu.be", "vimeo.com", "music.163.com"]

function embedPreview(raw: string): string {
  try {
    const u = new URL(raw)
    const host = u.hostname.replace(/^www\./, "").toLowerCase()
    const path = u.pathname.replace(/^\/+|\/+$/g, "")
    if (host === "bilibili.com" || host === "m.bilibili.com") {
      const id = path.startsWith("video/") ? path.slice(6).split("/")[0] : ""
      if (id) return `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(id)}`
    }
    if (host === "youtube.com" && u.searchParams.get("v")) {
      return `https://www.youtube.com/embed/${encodeURIComponent(u.searchParams.get("v") || "")}`
    }
    if (host === "youtu.be" && path) return `https://www.youtube.com/embed/${encodeURIComponent(path)}`
    if (host === "vimeo.com" && path) return `https://player.vimeo.com/video/${encodeURIComponent(path)}`
    if (host === "music.163.com") {
      const id = u.searchParams.get("id")
      if (id) return `https://music.163.com/outchain/player?type=2&id=${encodeURIComponent(id)}`
    }
  } catch {
    return ""
  }
  return ""
}

function hostLabel(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./, "")
  } catch {
    return ""
  }
}

export function MediaDialog({
  open,
  onOpenChange,
  onInsert,
  initialTab = "image",
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onInsert: (markup: string) => void
  initialTab?: MediaTab
}) {
  const { site } = useApp()
  const toast = useToast()
  const policy = site?.uploads?.post
  const maxMB = policy?.maxMb || 10
  const allowed = withJpegAlias(policy?.types?.length ? policy.types : ["jpg", "jpeg", "png", "gif", "webp", "mp4", "webm", "mp3", "m4a", "pdf", "zip", "txt", "md"])
  const [tab, setTab] = useState<MediaTab>(initialTab)
  const [url, setUrl] = useState("")
  const [name, setName] = useState("")
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setTab(initialTab)
      setError("")
      setUrl("")
      setName("")
    }
  }, [open, initialTab])

  useEffect(() => {
    setUrl("")
    setName("")
    setError("")
  }, [tab])

  const acceptFor = (t: MediaTab) => {
    const map: Record<MediaTab, string[]> = {
      image: ["jpg", "jpeg", "png", "gif", "webp", "svg"],
      video: ["mp4", "webm", "ogv", "mov", "m4v"],
      audio: ["mp3", "m4a", "wav", "ogg", "flac", "aac"],
      music: [],
      file: allowed,
      embed: [],
    }
    return map[t].filter((x) => allowed.includes(x) || t === "file").map((x) => `.${x}`).join(",")
  }

  async function pickFile(file: File) {
    const ext = (file.name.split(".").pop() || "").toLowerCase()
    if (tab !== "file" && !allowed.includes(ext)) {
      setError(`不支持该文件类型，可上传 ${allowed.join("、")}`)
      return
    }
    if (file.size > maxMB * 1024 * 1024) {
      setError(`文件不能超过 ${maxMB}MB`)
      return
    }
    setError("")
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/uploads?kind=post", { method: "POST", body: fd, credentials: "same-origin" })
      const payload = await res.json().catch(() => null)
      if (!res.ok || payload?.ok === false) throw new Error(payload?.error || "上传失败")
      const data = payload.data || {}
      setUrl(String(data.url || ""))
      setName(String(data.name || file.name || ""))
      toast.success("文件已上传，确认后插入")
    } catch (e: any) {
      setError(e?.message || "上传失败")
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  function insert() {
    const value = url.trim()
    if (!value) {
      setError("请填写链接或上传文件")
      return
    }
    const label = (name || value.split("/").pop() || "文件").replace(/[\[\]]/g, "").slice(0, 80)
    let markup = ""
    if (tab === "image") markup = `![${label}](${value})`
    else if (tab === "video") markup = `[video](${value})`
    else if (tab === "audio") {
      const title = (name || "").trim()
      const labeled = title && !/[?&]title=/.test(value) ? `${value}${value.includes("?") ? "&" : "?"}title=${encodeURIComponent(title)}` : value
      markup = `[audio](${labeled})`
    }
    else if (tab === "file") markup = `[附件：${label}](${value})`
    else markup = `[embed](${value})`
    onInsert(markup)
    onOpenChange(false)
  }

  const preview = embedPreview(url)
  const embedHost = hostLabel(url)
  const embedKnown = EMBED_HOSTS.some((h) => embedHost === h || embedHost.endsWith("." + h))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88dvh] max-w-[560px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>插入内容</DialogTitle>
          <DialogDescription className="text-xs">{TAB_META[tab].hint}</DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={(v) => setTab(v as MediaTab)}>
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1 overflow-hidden rounded-xl bg-secondary/60 p-1 sm:flex sm:justify-start sm:overflow-x-auto">
            {(Object.keys(TAB_META) as MediaTab[]).map((key) => {
              const Icon = TAB_META[key].icon
              return (
                <TabsTrigger
                  key={key}
                  value={key}
                  className="min-w-0 justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[12px] sm:gap-1.5 sm:px-3"
                >
                  <Icon className="hidden size-3.5 shrink-0 sm:block" />
                  <span className="truncate">{TAB_META[key].label}</span>
                </TabsTrigger>
              )
            })}
          </TabsList>

          {(["image", "video", "audio", "file", "embed"] as MediaTab[]).map((key) => (
            <TabsContent key={key} value={key} className="mt-4 space-y-4">
              {key !== "embed" && (
                <div className="rounded-xl border border-dashed border-border bg-secondary/20 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-muted-foreground">
                      单文件 ≤ {maxMB}MB
                      {key !== "file" && ` · 支持 ${acceptFor(key).replaceAll(".", " ").trim()}`}
                    </div>
                    <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg" onClick={() => fileRef.current?.click()} disabled={uploading}>
                      {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <FileUp className="size-3.5" />} 上传文件
                    </Button>
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept={acceptFor(key)}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void pickFile(f)
                    }}
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor={`media-url-${key}`}>{key === "embed" ? "第三方链接" : "文件地址"}</Label>
                <Input
                  id={`media-url-${key}`}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder={key === "embed" ? "https://www.bilibili.com/video/BV..." : "https://... 或上传后的站内地址"}
                />
                {key === "file" && (
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="附件显示名称（可选）" maxLength={80} />
                )}
              </div>

              {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}

              {url.trim() && (
                <div className="rounded-xl border border-border bg-secondary/20 p-3">
                  {key === "image" ? (
                    <img src={url} alt="预览" className="max-h-56 w-full rounded-lg object-contain" />
                  ) : key === "video" ? (
                    <video src={url} controls className="max-h-56 w-full rounded-lg bg-black" />
                  ) : key === "audio" ? (
                    <audio src={url} controls className="w-full" />
                  ) : key === "file" ? (
                    <a href={url} target="_blank" rel="noreferrer" className="text-sm underline underline-offset-4">
                      {name || url}
                    </a>
                  ) : preview ? (
                    <iframe
                      src={preview}
                      title="嵌入预览"
                      className="aspect-video w-full rounded-lg border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                      allowFullScreen
                    />
                  ) : (
                    <p className={cn("text-xs", embedKnown ? "text-muted-foreground" : "text-destructive")}>
                      {embedKnown ? "该链接会在发布后以嵌入播放器展示。" : "暂不支持自动识别该站点，仍可插入为嵌入链接。"}
                    </p>
                  )}
                </div>
              )}

              {key === "embed" && (
                <div className="rounded-lg bg-secondary/40 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                  支持 B 站、YouTube、Vimeo、网易云音乐。其他站点会以 iframe 嵌入，若目标站点禁止嵌入将显示空白。
                </div>
              )}
            </TabsContent>
          ))}

          <TabsContent value="music" className="mt-4">
            <MusicSearch onInsert={onInsert} onClose={() => onOpenChange(false)} />
          </TabsContent>
        </Tabs>

        {tab !== "music" && (
          <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="button" onClick={insert} disabled={!url.trim() || uploading}>
              插入
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
