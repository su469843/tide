import { useRef, useState } from "react"
import {
  Bold,
  Code2,
  Eye,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  PencilLine,
  Quote,
  Strikethrough,
} from "lucide-react"
import { api } from "@/lib/api"
import { EmojiPicker } from "@/components/EmojiPicker"
import { useToast } from "@/components/Toast"
import { cn } from "@/lib/utils"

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
}: {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  rows?: number
  maxLength?: number
  autoFocus?: boolean
  className?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const [mode, setMode] = useState<"write" | "preview">("write")
  const [preview, setPreview] = useState("")
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState("")

  function selection() {
    const el = ref.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    return { el, start, end }
  }

  function replace(next: string, caretStart: number, caretEnd: number) {
    onChange(next)
    requestAnimationFrame(() => {
      const el = ref.current
      if (!el) return
      el.focus()
      el.setSelectionRange(caretStart, caretEnd)
    })
  }

  function wrap(prefix: string, suffix: string, fallback: string) {
    const { start, end } = selection()
    const picked = value.slice(start, end) || fallback
    const next = value.slice(0, start) + prefix + picked + suffix + value.slice(end)
    replace(next, start + prefix.length, start + prefix.length + picked.length)
  }

  function prefixLines(prefix: string) {
    const { el, start, end } = selection()
    const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1
    const chunk = value.slice(lineStart, end)
    const lines = chunk.split("\n").map((line) => prefix + line).join("\n")
    const next = value.slice(0, lineStart) + lines + value.slice(end)
    const added = lines.length - chunk.length
    replace(next, start + prefix.length, end + added)
    el?.focus()
  }

  function insertText(text: string) {
    const { start, end } = selection()
    const next = value.slice(0, start) + text + value.slice(end)
    replace(next, start + text.length, start + text.length)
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

  async function uploadImage(file: File) {
    if (!file.type.startsWith("image/")) {
      setError("请选择图片文件")
      return
    }
    if (file.size > 6 * 1024 * 1024) {
      setError("图片不能超过 6MB")
      return
    }
    setError("")
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/uploads", { method: "POST", body: fd, credentials: "same-origin" })
      const payload = await res.json().catch(() => null)
      if (!res.ok || payload?.ok === false) throw new Error(payload?.error || "图片上传失败")
      insertText(`![图片](${payload.data.url})`)
      toast.success("图片已插入")
    } catch (e: any) {
      const msg = e?.message || "图片上传失败"
      setError(msg)
      toast.error(msg)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  async function showPreview() {
    setMode("preview")
    setLoadingPreview(true)
    setError("")
    try {
      const data = await api<{ html: string }>("/preview", { json: { body: value } })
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
          title="上传图片"
          aria-label="上传图片"
          disabled={uploading || mode === "preview"}
          onClick={() => fileRef.current?.click()}
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-35"
        >
          {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
        </button>
        <EmojiPicker onPick={insertText} />
        <span className="ml-auto hidden pr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground sm:block">
          Markdown
        </span>
      </div>

      {mode === "write" ? (
        <textarea
          ref={ref}
          autoFocus={autoFocus}
          value={value}
          maxLength={maxLength}
          rows={rows}
          onChange={(e) => onChange(e.target.value)}
          onPaste={(e) => {
            const file = e.clipboardData.files?.[0]
            if (file) {
              e.preventDefault()
              uploadImage(file)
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
            <div className="markdown-body" dangerouslySetInnerHTML={{ __html: preview }} />
          ) : (
            <p className="py-6 text-sm text-muted-foreground">还没有可预览的内容。</p>
          )}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground">
        <span>{error || "支持 Markdown，可直接粘贴图片上传"}</span>
        <span className="tabular-nums">
          {value.length}/{maxLength}
        </span>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) uploadImage(file)
        }}
      />
    </div>
  )
}
