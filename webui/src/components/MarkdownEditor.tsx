import { useRef, useState } from "react"
import {
  Bold,
  ChevronDown,
  Code2,
  Disc3,
  Eye,
  Film,
  Heading2,
  ListTree,
  LockKeyhole,
  MessageSquareText,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Paperclip,
  PencilLine,
  Quote,
  SlidersHorizontal,
  SquareCode,
  Strikethrough,
} from "lucide-react"
import { api } from "@/lib/api"
import { EmojiPicker } from "@/components/EmojiPicker"
import { MediaDialog } from "@/components/MediaDialog"
import { Markdown } from "@/components/Markdown"
import { MentionPicker } from "@/components/MentionPicker"
import { useToast } from "@/components/Toast"
import { useApp } from "@/context/AppContext"
import { cn } from "@/lib/utils"
import { withJpegAlias } from "@/lib/upload"

type Tool = "bold" | "italic" | "strike" | "heading" | "quote" | "code" | "list" | "ordered" | "link"

const TOOL_META: Record<Tool, { label: string; icon: typeof Bold }> = {
  bold: { label: "加粗", icon: Bold },
  italic: { label: "斜体", icon: Italic },
  strike: { label: "删除线", icon: Strikethrough },
  heading: { label: "标题", icon: Heading2 },
  quote: { label: "引用", icon: Quote },
  code: { label: "代码", icon: Code2 },
  list: { label: "无序列表", icon: List },
  ordered: { label: "有序列表", icon: ListOrdered },
  link: { label: "链接", icon: Link2 },
}

export function MarkdownEditor({
  value,
  onChange,
  placeholder = "支持 Markdown：**加粗**、`代码`、列表、引用与图片…",
  rows = 12,
  maxLength = 20000,
  autoFocus,
  className,
  kind = "post",
}: {
  value?: string
  onChange: (next: string) => void
  placeholder?: string
  rows?: number
  maxLength?: number
  autoFocus?: boolean
  className?: string
  kind?: "post" | "reply"
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const attachRef = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const { site } = useApp()
  const uploadPolicy = kind === "reply" ? site?.uploads?.reply : site?.uploads?.post
  const maxMB = uploadPolicy?.maxMb || 10
  const uploadTypes = withJpegAlias(uploadPolicy?.types?.length ? uploadPolicy.types : ["jpg", "jpeg", "png", "gif", "webp", "pdf", "zip", "txt", "md"])
  const imageTypes = uploadTypes.filter((t) => ["jpg", "jpeg", "png", "gif", "webp"].includes(t))
  const acceptAll = uploadTypes.map((t) => `.${t}`).join(",")
  const acceptImages = (imageTypes.length > 0 ? imageTypes : ["jpg", "jpeg", "png", "gif", "webp"]).map((t) => `.${t}`).join(",")
  const [internal, setInternal] = useState("")
  const current = value ?? internal
  const [mode, setMode] = useState<"write" | "preview">("write")
  const [preview, setPreview] = useState("")
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState("")
  const [mediaOpen, setMediaOpen] = useState(false)
  const [mediaTab, setMediaTab] = useState<"image" | "video" | "audio" | "music" | "file" | "embed">("image")

  function change(next: string) {
    if (value === undefined) setInternal(next)
    onChange(next)
  }

  function selection() {
    const el = ref.current
    const start = el?.selectionStart ?? current.length
    const end = el?.selectionEnd ?? current.length
    return { el, start, end }
  }

  function replace(next: string, caretStart: number, caretEnd: number) {
    change(next)
    requestAnimationFrame(() => {
      const el = ref.current
      if (!el) return
      el.focus()
      el.setSelectionRange(caretStart, caretEnd)
    })
  }

  function wrap(prefix: string, suffix: string, fallback: string) {
    const { start, end } = selection()
    const picked = current.slice(start, end) || fallback
    const next = current.slice(0, start) + prefix + picked + suffix + current.slice(end)
    replace(next, start + prefix.length, start + prefix.length + picked.length)
  }

  function prefixLines(prefix: string) {
    const { el, start, end } = selection()
    const lineStart = current.lastIndexOf("\n", Math.max(0, start - 1)) + 1
    const chunk = current.slice(lineStart, end)
    const lines = chunk.split("\n").map((line) => prefix + line).join("\n")
    const next = current.slice(0, lineStart) + lines + current.slice(end)
    const added = lines.length - chunk.length
    replace(next, start + prefix.length, end + added)
    el?.focus()
  }

  function insertText(text: string) {
    const { start, end } = selection()
    const next = current.slice(0, start) + text + current.slice(end)
    replace(next, start + text.length, start + text.length)
  }

  function insertCodeBlock() {
    if (mode === "preview") return
    const { start, end } = selection()
    const picked = current.slice(start, end) || "// 在此输入代码"
    const block = "```go\n" + picked + "\n```"
    const next = current.slice(0, start) + block + current.slice(end)
    replace(next, start + 3, start + 5)
  }

  function applyTool(tool: Tool) {
    if (mode === "preview") return
    switch (tool) {
      case "bold":
        return wrap("**", "**", "加粗文字")
      case "italic":
        return wrap("*", "*", "斜体文字")
      case "strike":
        return wrap("~~", "~~", "删除文字")
      case "code":
        return wrap("`", "`", "代码")
      case "link":
        return wrap("[", "](https://)", "链接文字")
      case "heading":
        return prefixLines("## ")
      case "quote":
        return prefixLines("> ")
      case "list":
        return prefixLines("- ")
      case "ordered":
        return prefixLines("1. ")
    }
  }

  async function uploadFile(file: File) {
    const ext = (file.name.split(".").pop() || "").toLowerCase().replace("jpeg", "jpg")
    if (!uploadTypes.includes(ext)) {
      const msg = `不支持该文件类型，可上传 ${uploadTypes.join("、")}`
      setError(msg)
      toast.error(msg)
      return
    }
    if (file.size > maxMB * 1024 * 1024) {
      const msg = `文件不能超过 ${maxMB}MB`
      setError(msg)
      toast.error(msg)
      return
    }
    setError("")
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch(`/api/uploads?kind=${kind}`, { method: "POST", body: fd, credentials: "same-origin" })
      const payload = await res.json().catch(() => null)
      if (!res.ok || payload?.ok === false) throw new Error(payload?.error || "上传失败")
      const data = payload.data || {}
      const name = String(data.name || file.name || "附件").replace(/[\[\]]/g, "")
      const uploadKind = data.kind || (data.isImage ? "image" : "file")
      if (uploadKind === "image") {
        insertText(`![${name}](${data.url})`)
        toast.success("图片已插入")
      } else if (uploadKind === "audio") {
        insertText(`[audio](${data.url})`)
        toast.success("音频已插入")
      } else if (uploadKind === "video") {
        insertText(`[video](${data.url})`)
        toast.success("视频已插入")
      } else {
        insertText(`[附件：${name}](${data.url})`)
        toast.success("附件已插入")
      }
    } catch (e: any) {
      const msg = e?.message || "上传失败"
      setError(msg)
      toast.error(msg)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ""
      if (attachRef.current) attachRef.current.value = ""
    }
  }

  const [toolsOpen, setToolsOpen] = useState(false)

  async function showPreview() {
    setMode("preview")
    setLoadingPreview(true)
    setError("")
    try {
      const data = await api<{ html: string }>("/preview", { json: { body: current } })
      setPreview(data.html || "")
    } catch (e: any) {
      setError(e?.message || "预览加载失败")
    } finally {
      setLoadingPreview(false)
    }
  }

  return (
    <div className={cn("overflow-hidden rounded-lg border border-input bg-transparent", className)}>
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-secondary/40 px-1.5 py-1">
        <button
          type="button"
          onClick={() => setToolsOpen((v) => !v)}
          aria-expanded={toolsOpen}
          aria-label={toolsOpen ? "收起格式工具栏" : "展开格式工具栏"}
          className="mr-0.5 inline-flex h-6 items-center gap-1 rounded px-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-background hover:text-foreground sm:hidden"
        >
          <SlidersHorizontal className="size-3.5" /> 格式
          <ChevronDown className={cn("size-3 transition-transform", toolsOpen && "rotate-180")} />
        </button>
        <div className="mr-1 flex items-center rounded-md bg-background p-0.5">
          <button
            type="button"
            onClick={() => setMode("write")}
            className={cn(
              "inline-flex h-6 items-center gap-1 rounded px-2 text-[11px] transition-colors",
              mode === "write" ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <PencilLine className="size-3" /> 编辑
          </button>
          <button
            type="button"
            onClick={showPreview}
            className={cn(
              "inline-flex h-6 items-center gap-1 rounded px-2 text-[11px] transition-colors",
              mode === "preview" ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Eye className="size-3" /> 预览
          </button>
        </div>
        <div className={cn("flex flex-wrap items-center gap-0.5 sm:contents", !toolsOpen && "hidden sm:flex")}>
        {(Object.keys(TOOL_META) as Tool[]).map((key) => {
          const meta = TOOL_META[key]
          const Icon = meta.icon
          return (
            <button
              key={key}
              type="button"
              title={meta.label}
              aria-label={meta.label}
              disabled={mode === "preview"}
              onClick={() => applyTool(key)}
              className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-35"
            >
              <Icon className="size-3.5" />
            </button>
          )
        })}
        <span className="mx-1 h-4 w-px bg-border" />
        <button
          type="button"
          title="插入代码块（可修改语言）"
          aria-label="插入代码块"
          disabled={mode === "preview"}
          onClick={insertCodeBlock}
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-35"
        >
          <SquareCode className="size-3.5" />
        </button>
        <button
          type="button"
          title="上传图片"
          aria-label="上传图片"
          disabled={uploading || mode === "preview"}
          onClick={() => {
            setMediaTab("image")
            setMediaOpen(true)
          }}
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-35"
        >
          {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
        </button>
        <button
          type="button"
          title={`上传附件（≤${maxMB}MB）`}
          aria-label="上传附件"
          disabled={uploading || mode === "preview"}
          onClick={() => {
            setMediaTab("file")
            setMediaOpen(true)
          }}
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-35"
        >
          <Paperclip className="size-3.5" />
        </button>
        <button
          type="button"
          title="插入音视频、外链或第三方视频"
          aria-label="插入音视频、外链或第三方视频"
          disabled={mode === "preview"}
          onClick={() => {
            setMediaTab("video")
            setMediaOpen(true)
          }}
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-35"
        >
          <Film className="size-3.5" />
        </button>
        <button
          type="button"
          title="插入音乐（带同步歌词）"
          aria-label="插入音乐"
          disabled={mode === "preview"}
          onClick={() => {
            setMediaTab("music")
            setMediaOpen(true)
          }}
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-35"
        >
          <Disc3 className="size-3.5" />
        </button>
        <span className="mx-1 h-4 w-px bg-border" />
        <button
          type="button"
          title="登录后可见（选中内容）"
          aria-label="登录后可见"
          disabled={mode === "preview"}
          onClick={() => wrap("[login]", "[/login]", "登录后可见的内容")}
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-35"
        >
          <LockKeyhole className="size-3.5" />
        </button>
        <button
          type="button"
          title="回复后可见（选中内容）"
          aria-label="回复后可见"
          disabled={mode === "preview"}
          onClick={() => wrap("[reply]", "[/reply]", "回复后可见的内容")}
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-35"
        >
          <MessageSquareText className="size-3.5" />
        </button>
        <button
          type="button"
          title="插入目录（根据标题生成）"
          aria-label="插入目录"
          disabled={mode === "preview"}
          onClick={() => insertText("[toc]\n\n")}
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-35"
        >
          <ListTree className="size-3.5" />
        </button>
        <MentionPicker onPick={insertText} disabled={mode === "preview"} />
        <EmojiPicker onPick={insertText} />
        </div>
        <span className="ml-auto hidden pr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground sm:block">
          Markdown
        </span>
      </div>

      {mode === "write" ? (
        <textarea
          ref={ref}
          autoFocus={autoFocus}
          value={current}
          maxLength={maxLength}
          rows={rows}
          onChange={(e) => change(e.target.value)}
          onPaste={(e) => {
            const file = e.clipboardData.files?.[0]
            if (file) {
              e.preventDefault()
              uploadFile(file)
            }
          }}
          placeholder={placeholder}
          className="block w-full resize-y bg-transparent px-3.5 py-3 text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground/70"
          style={{ minHeight: rows * 26 }}
        />
      ) : (
        <div className="min-h-[180px] px-3.5 py-3" style={{ minHeight: rows * 26 }}>
          {loadingPreview ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> 正在生成预览…
            </div>
          ) : preview ? (
            <Markdown html={preview} />
          ) : (
            <p className="py-6 text-sm text-muted-foreground">还没有可预览的内容。</p>
          )}
        </div>
      )}

      <MediaDialog open={mediaOpen} onOpenChange={setMediaOpen} onInsert={insertText} initialTab={mediaTab} />
      <div className="flex items-center justify-between border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground">
        <span>{error || `支持 Markdown，图片与附件单文件 ≤${maxMB}MB`}</span>
        <span className="tabular-nums">
          {current.length}/{maxLength}
        </span>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={acceptImages}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) uploadFile(file)
        }}
      />
      <input
        ref={attachRef}
        type="file"
        accept={acceptAll}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) uploadFile(file)
        }}
      />
    </div>
  )
}
