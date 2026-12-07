import { useEffect, useRef, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { ArrowLeft, BarChart3, Check, ChevronDown, Hash, Plus, Send, X } from "lucide-react"
import { api } from "@/lib/api"
import type { Category, Topic } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Empty } from "@/components/Empty"
import { CaptchaDialog } from "@/components/CaptchaDialog"
import { MarkdownEditor } from "@/components/MarkdownEditor"
import { useToast } from "@/components/Toast"
import { cn } from "@/lib/utils"
import { topicPath } from "@/lib/topic-link"

interface TagRow {
  id: number
  name: string
  slug: string
  count: number
}

export function ComposePage() {
  const { user, site, coinName, refreshSite } = useApp()
  const toast = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [cats, setCats] = useState<Category[]>([])
  const [categoryId, setCategoryId] = useState("")
  const [visibility, setVisibility] = useState<"public" | "login" | "reply">("public")
  const [payCoins, setPayCoins] = useState("")
  const [title, setTitle] = useState("")
  const bodyRef = useRef("")
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [tagQuery, setTagQuery] = useState("")
  const [knownTags, setKnownTags] = useState<TagRow[]>([])
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [captchaOpen, setCaptchaOpen] = useState(false)
  const [pollOpen, setPollOpen] = useState(false)
  const [pollQuestion, setPollQuestion] = useState("")
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""])
  const [pollMultiple, setPollMultiple] = useState(false)
  const pendingRef = useRef(false)
  const captchaOn = !!(site?.security?.enabled && site.security.topic)

  useEffect(() => {
    Promise.all([
      api<{ items: Category[] }>("/categories"),
      api<{ items: TagRow[] }>("/tags"),
    ])
      .then(([catData, tagData]) => {
        const items = catData.items || []
        setCats(items)
        const want = params.get("category")
        const found = items.find((c) => c.slug === want)
        setCategoryId(String(found?.id || items[0]?.id || ""))
        setKnownTags(tagData.items || [])
      })
      .catch(() => {})
  }, [params])

  useEffect(() => {
    const fallback = site?.content?.visibility
    if (fallback) setVisibility(fallback)
  }, [site?.content?.visibility])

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

  function addTag(raw: string) {
    const name = raw.trim().replace(/^#/, "").replace(/\s+/g, " ").slice(0, 20)
    if (!name) return
    setSelectedTags((list) => (list.includes(name) || list.length >= 5 ? list : [...list, name]))
    setTagQuery("")
  }

  function removeTag(name: string) {
    setSelectedTags((list) => list.filter((t) => t !== name))
  }

  function onTagKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === "," || e.key === "，") {
      e.preventDefault()
      addTag(tagQuery)
    } else if (e.key === "Backspace" && !tagQuery && selectedTags.length > 0) {
      removeTag(selectedTags[selectedTags.length - 1])
    }
  }

  function updatePollOption(index: number, value: string) {
    setPollOptions((list) => list.map((option, i) => (i === index ? value : option)))
  }

  function addPollOption() {
    setPollOptions((list) => (list.length >= 10 ? list : [...list, ""]))
  }

  function removePollOption(index: number) {
    setPollOptions((list) => (list.length <= 2 ? list : list.filter((_, i) => i !== index)))
  }

  function pollPayload() {
    const options = pollOptions.map((option) => option.trim()).filter(Boolean)
    if (!pollOpen || !pollQuestion.trim() || options.length < 2) return undefined
    return { question: pollQuestion.trim(), options, multiple: pollMultiple }
  }

  async function perform(token: string) {
    setSubmitting(true)
    try {
      const topic = await api<Topic>("/topics", {
        json: { categoryId: Number(categoryId), title, body: bodyRef.current, tags: selectedTags, visibility, payCoins: payCoins ? Number(payCoins) : 0, captchaToken: token, poll: pollPayload() },
      })
      await refreshSite()
      toast.success("主题已发布")
      navigate(topicPath(topic.id))
    } catch (e: any) {
      setError(e.message || "发布失败")
    } finally {
      setSubmitting(false)
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    if (!categoryId) {
      setError("请选择版块")
      return
    }
    if (captchaOn) {
      pendingRef.current = true
      setCaptchaOpen(true)
      return
    }
    void perform("")
  }

  const suggestions = knownTags
    .filter((t) => !selectedTags.includes(t.name))
    .filter((t) => !tagQuery.trim() || t.name.toLowerCase().includes(tagQuery.trim().toLowerCase()))
    .slice(0, 8)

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
            <div className="flex items-center justify-between">
              <Label htmlFor="tags">标签</Label>
              <span className="text-[11px] text-muted-foreground">最多 5 个</span>
            </div>
            <div className="flex h-10 items-center gap-1.5 overflow-x-auto rounded-md border border-input px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {selectedTags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-secondary/70 py-1 pl-2 pr-1 text-[12px]"
                >
                  <Hash className="size-3 text-muted-foreground" />
                  {tag}
                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    aria-label={`移除标签 ${tag}`}
                    className="grid size-4 place-items-center rounded text-muted-foreground hover:bg-background hover:text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
              <input
                id="tags"
                value={tagQuery}
                onChange={(e) => setTagQuery(e.target.value)}
                onKeyDown={onTagKey}
                placeholder={selectedTags.length >= 5 ? "已达到 5 个标签上限" : selectedTags.length ? "继续添加…" : "搜索或输入新标签，回车添加"}
                disabled={selectedTags.length >= 5}
                className="h-8 min-w-[132px] flex-1 border-0 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed"
              />
            </div>
            {selectedTags.length < 5 && (tagQuery || suggestions.length > 0) && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {tagQuery.trim() && !knownTags.some((t) => t.name === tagQuery.trim()) && (
                  <button
                    type="button"
                    onClick={() => addTag(tagQuery)}
                    className="inline-flex items-center gap-1 rounded-md border border-dashed border-border px-2 py-1 text-[12px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
                  >
                    <Check className="size-3" /> 新建「{tagQuery.trim().slice(0, 20)}」
                  </button>
                )}
                {suggestions.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => addTag(tag.name)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[12px] text-muted-foreground transition-colors",
                      "hover:border-foreground/30 hover:bg-secondary hover:text-foreground",
                    )}
                  >
                    #{tag.name}
                    <span className="font-mono text-[10px] tabular-nums opacity-60">{tag.count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>正文</Label>
            <MarkdownEditor onChange={(v) => (bodyRef.current = v)} rows={14} maxLength={20000} placeholder="写下你的主题，支持 Markdown、图片、附件与表情…" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>投票</Label>
              <button
                type="button"
                onClick={() => setPollOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-[12px] text-muted-foreground transition-colors hover:text-foreground"
              >
                <BarChart3 className="size-3.5" /> {pollOpen ? "移除投票" : "添加投票"}
              </button>
            </div>
            {pollOpen && (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <Input
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="投票问题，例如：你最期待下一个版本做哪个功能？"
                  maxLength={200}
                />
                <div className="space-y-2">
                  {pollOptions.map((option, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <Input
                        value={option}
                        onChange={(e) => updatePollOption(index, e.target.value)}
                        placeholder={`选项 ${index + 1}`}
                        maxLength={100}
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => removePollOption(index)}
                          aria-label={`删除选项 ${index + 1}`}
                          className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                        >
                          <X className="size-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={addPollOption}
                    disabled={pollOptions.length >= 10}
                    className="inline-flex items-center gap-1 text-[12px] text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Plus className="size-3.5" /> 添加选项
                  </button>
                  <label className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={pollMultiple}
                      onChange={(e) => setPollMultiple(e.target.checked)}
                      className="size-3.5 accent-foreground"
                    />
                    允许多选
                  </label>
                </div>
              </div>
            )}
          </div>

          <details className="group rounded-lg border border-border">
            <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-sm [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2 text-muted-foreground">
                可见范围
                <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[11px] text-foreground">
                  {visibility === "public" ? "公开" : visibility === "login" ? "登录可见" : "回复可见"}
                </span>
              </span>
              <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-2 px-3 pb-3 pt-1">
              <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-border p-1">
                {[
                  { key: "public", label: "公开" },
                  { key: "login", label: "登录可见" },
                  { key: "reply", label: "回复可见" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setVisibility(opt.key as typeof visibility)}
                    aria-pressed={visibility === opt.key}
                    className={cn(
                      "rounded-md px-2 py-1.5 text-[13px] transition-colors",
                      visibility === opt.key ? "bg-foreground text-background" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {visibility === "public" ? "所有人可见，搜索引擎可收录。" : visibility === "login" ? "游客只能看到标题，登录后可见全文。" : "游客与未回复用户只能看到标题，回复后可见全文。"}
              </p>
            </div>
          </details>

          {site?.paywall?.enabled && (
            <details className="group rounded-lg border border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-sm [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2 text-muted-foreground">
                  付费可见
                  <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[11px] text-foreground">
                    {payCoins && Number(payCoins) > 0 ? `${payCoins} ${coinName}` : "关闭"}
                  </span>
                </span>
                <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-2 px-3 pb-3 pt-1">
                <Label htmlFor="pay-coins" className="text-xs">解锁价格（{coinName}）</Label>
                <Input
                  id="pay-coins"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={1000000}
                  value={payCoins}
                  onChange={(e) => setPayCoins(e.target.value)}
                  placeholder="0 表示免费"
                />
                <p className="text-xs text-muted-foreground">
                  设置后，其他成员需支付该金额才能查看正文与回复；你与管理员始终可看，收入归你。
                </p>
              </div>
            </details>
          )}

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

      <CaptchaDialog
        open={captchaOpen}
        scene="topic"
        onOpenChange={(open) => {
          setCaptchaOpen(open)
          if (!open) pendingRef.current = false
        }}
        onPass={(token) => {
          if (pendingRef.current) {
            pendingRef.current = false
            void perform(token)
          }
        }}
      />
    </div>
  )
}
