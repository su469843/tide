import { useEffect, useRef, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { ArrowLeft, Send } from "lucide-react"
import { api } from "@/lib/api"
import type { Category, Topic } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Empty } from "@/components/Empty"
import { EmojiPicker } from "@/components/EmojiPicker"
import { useToast } from "@/components/Toast"

function parseTags(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(/[,，\s]+/)
        .map((t) => t.trim().replace(/^#/, ""))
        .filter(Boolean),
    ),
  ).slice(0, 5)
}

export function ComposePage() {
  const { user, refreshSite } = useApp()
  const toast = useToast()
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [cats, setCats] = useState<Category[]>([])
  const [categoryId, setCategoryId] = useState("")
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [tags, setTags] = useState("")
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    api<{ items: Category[] }>("/categories")
      .then((d) => {
        const items = d.items || []
        setCats(items)
        const want = params.get("category")
        const found = items.find((c) => c.slug === want)
        setCategoryId(String(found?.id || items[0]?.id || ""))
      })
      .catch(() => {})
  }, [params])

  if (!user) {
    return (
      <Empty
        title="登录后发帖"
        description="加入讨论，分享你的想法。"
        action={
          <div className="flex gap-2">
            <Button asChild size="sm">
              <Link to={`/login?next=${encodeURIComponent("/new")}`}>登录</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/register">注册</Link>
            </Button>
          </div>
        }
      />
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    if (!categoryId) {
      setError("请选择版块")
      return
    }
    setSubmitting(true)
    try {
      const topic = await api<Topic>("/topics", {
        json: { categoryId: Number(categoryId), title, body, tags: parseTags(tags) },
      })
      await refreshSite()
      toast.success("主题已发布")
      navigate(`/t/${topic.id}`)
    } catch (e: any) {
      setError(e.message || "发布失败")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="-ml-2">
          <ArrowLeft className="size-4" /> 返回
        </Button>
      </div>

      <div>
        <h1 className="text-[26px] font-semibold tracking-tight">发布新主题</h1>
        <p className="mt-1 text-sm text-muted-foreground">分享一个想法、一个问题，或者一段见闻。</p>
      </div>

      <Card className="mt-6 gap-0 rounded-xl p-5 shadow-none sm:p-6">
        <form onSubmit={submit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="category">版块</Label>
            <select
              id="category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="title">标题</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="一句话说清楚你想讨论什么"
              maxLength={120}
            />
            <p className="text-right text-xs text-muted-foreground">{title.length}/120</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="tags">标签</Label>
            <Input
              id="tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="用空格或逗号分隔，最多 5 个"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="body">正文</Label>
              <EmojiPicker
                align="right"
                onPick={(code) => {
                  const el = bodyRef.current
                  if (!el) {
                    setBody((v) => v + code)
                    return
                  }
                  const start = el.selectionStart ?? body.length
                  const end = el.selectionEnd ?? body.length
                  setBody(body.slice(0, start) + code + body.slice(end))
                  requestAnimationFrame(() => {
                    el.focus()
                    el.selectionStart = el.selectionEnd = start + code.length
                  })
                }}
              />
            </div>
            <Textarea
              id="body"
              ref={bodyRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="支持 Markdown：**加粗**、`代码`、列表、引用…"
              rows={12}
              className="min-h-56"
            />
            <p className="text-right text-xs text-muted-foreground">{body.length}/20000</p>
          </div>

          {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => navigate(-1)}>
              取消
            </Button>
            <Button type="submit" disabled={submitting}>
              <Send className="size-4" /> {submitting ? "发布中…" : "发布主题"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
