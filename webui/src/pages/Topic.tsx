import { useCallback, useEffect, useRef, useState } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, Bookmark, Eye, Flag, Heart, Lock, MessageSquare, MoreHorizontal, Pencil, Pin, Send, Trash2 } from "lucide-react"
import { api } from "@/lib/api"
import type { Post, Topic } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { CategoryBadge } from "@/components/CategoryBadge"
import { UserAvatar } from "@/components/UserAvatar"
import { Markdown } from "@/components/Markdown"
import { MarkdownEditor } from "@/components/MarkdownEditor"
import { Spinner } from "@/components/Spinner"
import { Empty } from "@/components/Empty"
import { EmojiPicker } from "@/components/EmojiPicker"
import { useToast } from "@/components/Toast"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { displayName, numberShort, timeAgo } from "@/lib/format"
import { cn } from "@/lib/utils"

interface TopicData {
  topic: Topic
  posts: Post[]
  liked: boolean
  bookmarked: boolean
  likedPosts: number[]
}

export function TopicPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const { hash } = useLocation()
  const { user, refreshSite } = useApp()
  const toast = useToast()
  const replyRef = useRef<HTMLTextAreaElement>(null)
  const [data, setData] = useState<TopicData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [liked, setLiked] = useState(false)
  const [likeCount, setLikeCount] = useState(0)
  const [likedPosts, setLikedPosts] = useState<number[]>([])
  const [body, setBody] = useState("")
  const [advancedReply, setAdvancedReply] = useState(false)
  const [posting, setPosting] = useState(false)
  const [replyError, setReplyError] = useState("")
  const [bookmarked, setBookmarked] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editTitle, setEditTitle] = useState("")
  const [editBody, setEditBody] = useState("")
  const [saving, setSaving] = useState(false)
  const [editPost, setEditPost] = useState<Post | null>(null)
  const [reportTarget, setReportTarget] = useState<{ type: "topic" | "post"; id: number } | null>(null)
  const [reportReason, setReportReason] = useState("")
  const [reportMsg, setReportMsg] = useState("")

  const load = useCallback(() => {
    let alive = true
    setLoading(true)
    setError("")
    api<TopicData>(`/topics/${id}`)
      .then((d) => {
        if (!alive) return
        setData(d)
        setLiked(d.liked)
        setBookmarked(!!d.bookmarked)
        setLikeCount(d.topic.likeCount)
        setLikedPosts(d.likedPosts || [])
      })
      .catch((e) => alive && setError(e.message || "加载失败"))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [id])

  useEffect(() => load(), [load])

  useEffect(() => {
    if (!data || !hash.startsWith("#p")) return
    const el = document.getElementById(hash.slice(1))
    if (el) el.scrollIntoView({ block: "start" })
  }, [data, hash])

  async function toggleTopicLike() {
    if (!user) return
    try {
      const r = await api<{ liked: boolean; likeCount: number }>(`/topics/${id}/like`, { method: "POST" })
      setLiked(r.liked)
      setLikeCount(r.likeCount)
    } catch (e: any) {
      toast.error(e.message || "操作失败")
    }
  }

  async function togglePostLike(postID: number) {
    if (!user) return
    try {
      const r = await api<{ liked: boolean; likeCount: number }>(`/posts/${postID}/like`, { method: "POST" })
      setLikedPosts((prev) => (r.liked ? [...prev, postID] : prev.filter((x) => x !== postID)))
      setData((d) =>
        d ? { ...d, posts: d.posts.map((p) => (p.id === postID ? { ...p, likeCount: r.likeCount } : p)) } : d,
      )
    } catch {
      /* ignore */
    }
  }

  async function toggleBookmark() {
    if (!user) return
    try {
      const r = await api<{ bookmarked: boolean }>(`/topics/${id}/bookmark`, { method: "POST" })
      setBookmarked(r.bookmarked)
      toast.success(r.bookmarked ? "已加入收藏" : "已取消收藏")
    } catch (e: any) {
      toast.error(e.message || "操作失败")
    }
  }

  function openEditTopic() {
    if (!data) return
    setEditTitle(data.topic.title)
    setEditBody(data.topic.rawBody)
    setEditOpen(true)
  }

  async function saveTopic(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const updated = await api<Topic>(`/topics/${id}`, {
        method: "PUT",
        json: { title: editTitle, body: editBody },
      })
      setData((d) => (d ? { ...d, topic: { ...d.topic, ...updated } } : d))
      setEditOpen(false)
      toast.success("主题已更新")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function removeTopic() {
    if (!window.confirm("确定删除这个主题吗？删除后不可恢复。")) return
    try {
      await api(`/topics/${id}`, { method: "DELETE" })
      navigate("/", { replace: true })
      toast.success("主题已删除")
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  async function savePost(e: React.FormEvent) {
    e.preventDefault()
    if (!editPost) return
    setSaving(true)
    try {
      const updated = await api<Post>(`/posts/${editPost.id}`, {
        method: "PUT",
        json: { body: editPost.rawBody },
      })
      setData((d) => (d ? { ...d, posts: d.posts.map((p) => (p.id === updated.id ? updated : p)) } : d))
      setEditPost(null)
      toast.success("回复已更新")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function removePost(postID: number) {
    if (!window.confirm("确定删除这条回复吗？")) return
    try {
      await api(`/posts/${postID}`, { method: "DELETE" })
      setData((d) =>
        d
          ? { ...d, posts: d.posts.filter((p) => p.id !== postID), topic: { ...d.topic, replyCount: Math.max(0, d.topic.replyCount - 1) } }
          : d,
      )
      toast.success("回复已删除")
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  function insertEmoji(code: string) {
    const el = replyRef.current
    if (!el) {
      setBody((v) => v + code)
      return
    }
    const start = el.selectionStart ?? body.length
    const end = el.selectionEnd ?? body.length
    const next = body.slice(0, start) + code + body.slice(end)
    setBody(next)
    requestAnimationFrame(() => {
      el.focus()
      el.selectionStart = el.selectionEnd = start + code.length
    })
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault()
    if (!reportTarget) return
    setReportMsg("")
    try {
      await api("/reports", {
        json: { targetType: reportTarget.type, targetId: reportTarget.id, reason: reportReason },
      })
      setReportTarget(null)
      setReportReason("")
      toast.success("举报已提交，管理员会尽快处理")
    } catch (e: any) {
      setReportMsg(e.message || "提交失败")
    }
  }

  async function submitReply(e: React.FormEvent) {
    e.preventDefault()
    if (!body.trim() || posting) return
    setPosting(true)
    setReplyError("")
    try {
      const post = await api<Post>(`/topics/${id}/posts`, { json: { body } })
      setData((d) => (d ? { ...d, posts: [...d.posts, post], topic: { ...d.topic, replyCount: d.topic.replyCount + 1 } } : d))
      setBody("")
      setAdvancedReply(false)
      refreshSite()
      toast.success("回复已发布")
    } catch (e: any) {
      setReplyError(e.message || "回复失败")
    } finally {
      setPosting(false)
    }
  }

  if (loading) return <Spinner />
  if (error || !data)
    return (
      <Empty
        title="主题不存在"
        description={error || "该主题可能已被删除。"}
        action={
          <Button asChild size="sm">
            <Link to="/">返回首页</Link>
          </Button>
        }
      />
    )

  const { topic, posts } = data
  const readMin = Math.max(1, Math.round((topic.rawBody || "").length / 400))

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <ReadingProgress />
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> 返回
        </button>
        <CategoryBadge category={topic.category} />
      </div>

      <article className="mt-5">
        <h1 className="text-[25px] font-semibold leading-[1.4] tracking-tight sm:text-[28px]">{topic.title}</h1>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
          <Link to={`/u/${topic.user?.id || ""}`} className="group flex items-center gap-2">
            <UserAvatar user={topic.user} className="size-6" />
            <span className="font-medium text-foreground group-hover:underline group-hover:underline-offset-4">
              {displayName(topic.user)}
            </span>
          </Link>
          <span className="text-muted-foreground">· {timeAgo(topic.createdAt)}</span>
          <span className="text-muted-foreground">· 约 {readMin} 分钟</span>
          {topic.pinned && (
            <Badge variant="secondary" className="gap-1 rounded-md px-1.5 py-0 text-[11px] font-normal">
              <Pin className="size-3" /> 置顶
            </Badge>
          )}
          {topic.locked && (
            <Badge variant="outline" className="gap-1 rounded-md px-1.5 py-0 text-[11px] font-normal">
              <Lock className="size-3" /> 已锁定
            </Badge>
          )}
        </div>

        {topic.tags && topic.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {topic.tags.map((t) => (
              <Link
                key={t.id}
                to={`/?tag=${encodeURIComponent(t.slug)}`}
                className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
              >
                #{t.name}
              </Link>
            ))}
          </div>
        )}

        <div className="mt-6 border-t border-border pt-6">
          <Markdown html={topic.bodyHtml} />
        </div>

        <Signature bio={topic.user?.bio} className="mt-6" />

        <div className="mt-8 flex items-center gap-5 border-y border-border py-3 text-[13px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <MessageSquare className="size-4" /> {topic.replyCount} 回复
          </span>
          <button
            onClick={toggleTopicLike}
            disabled={!user}
            className={cn(
              "inline-flex items-center gap-1.5 transition-colors hover:text-foreground disabled:cursor-default",
              liked && "text-coral",
            )}
          >
            <Heart className={cn("size-4", liked && "fill-current")} /> {likeCount}
          </button>
          <span className="inline-flex items-center gap-1.5">
            <Eye className="size-4" /> {numberShort(topic.views)}
          </span>
          <div className="ml-auto flex items-center gap-1">
            <button
              onClick={toggleBookmark}
              disabled={!user}
              aria-label={bookmarked ? "取消收藏" : "收藏"}
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-default",
                bookmarked && "text-foreground",
              )}
            >
              <Bookmark className={cn("size-4", bookmarked && "fill-current")} />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  aria-label="更多操作"
                  className="inline-flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <MoreHorizontal className="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                {user && (user.id === topic.user?.id || user.role === "admin") && (
                  <>
                    <DropdownMenuItem onClick={openEditTopic}>
                      <Pencil className="size-4" /> 编辑主题
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={removeTopic} className="text-destructive focus:text-destructive">
                      <Trash2 className="size-4" /> 删除主题
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem
                  disabled={!user}
                  onClick={() => {
                    setReportMsg("")
                    setReportTarget({ type: "topic", id: topic.id })
                  }}
                >
                  <Flag className="size-4" /> 举报主题
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </article>

      <section className="mt-10">
        <h2 className="flex items-baseline gap-2 text-[13px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          全部回复 <span className="normal-case tracking-normal">({posts.length})</span>
        </h2>

        {posts.length === 0 ? (
          <Empty title="还没有回复" description="来抢沙发，留下第一条讨论。" />
        ) : (
          <div className="relative mt-2 border-t border-border">
            <div aria-hidden className="absolute inset-y-0 left-[17px] w-px bg-border" />
            {posts.map((p) => (
              <div
                key={p.id}
                id={`p${p.id}`}
                className="relative grid scroll-mt-20 grid-cols-[36px_minmax(0,1fr)] gap-3 border-b border-border py-5 last:border-b-0"
              >
                <div className="relative z-10 flex h-fit justify-center">
                  <span className="bg-background px-1 font-mono text-[10px] tabular-nums leading-5 text-muted-foreground/60">
                    #{p.floor}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[13px]">
                    <Link to={`/u/${p.user?.id || ""}`} className="flex items-center gap-2">
                      <UserAvatar user={p.user} className="size-6" />
                      <span className="font-medium text-foreground">{displayName(p.user)}</span>
                    </Link>
                    <span className="text-muted-foreground">· {timeAgo(p.createdAt)}</span>
                  </div>
                  <Markdown html={p.bodyHtml} className="mt-3" />
                  <div className="mt-2 flex items-center text-muted-foreground">
                    <button
                      onClick={() => togglePostLike(p.id)}
                      disabled={!user}
                      className={cn(
                        "inline-flex items-center gap-1.5 text-xs transition-colors hover:text-foreground disabled:cursor-default",
                        likedPosts.includes(p.id) && "text-coral",
                      )}
                    >
                      <Heart className={cn("size-3.5", likedPosts.includes(p.id) && "fill-current")} /> {p.likeCount}
                    </button>
                    <div className="ml-3 flex items-center gap-1">
                      {user && (user.id === p.user?.id || user.role === "admin") && (
                        <>
                          <button
                            onClick={() => setEditPost(p)}
                            className="rounded px-1.5 py-0.5 text-xs transition-colors hover:bg-secondary hover:text-foreground"
                          >
                            编辑
                          </button>
                          <button
                            onClick={() => removePost(p.id)}
                            className="rounded px-1.5 py-0.5 text-xs transition-colors hover:bg-secondary hover:text-destructive"
                          >
                            删除
                          </button>
                        </>
                      )}
                      {user && user.id !== p.user?.id && (
                        <button
                          onClick={() => {
                            setReportMsg("")
                            setReportTarget({ type: "post", id: p.id })
                          }}
                          className="rounded px-1.5 py-0.5 text-xs transition-colors hover:bg-secondary hover:text-foreground"
                        >
                          举报
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-8 rounded-xl border border-border p-4">
        {!user ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">登录后即可参与讨论</p>
            <div className="flex gap-2">
              <Button asChild size="sm" variant="outline" className="h-8 rounded-lg px-3 text-[13px]">
                <Link to={`/login?next=${encodeURIComponent(`/t/${topic.id}`)}`}>登录</Link>
              </Button>
              <Button asChild size="sm" className="h-8 rounded-lg px-3 text-[13px]">
                <Link to="/register">注册</Link>
              </Button>
            </div>
          </div>
        ) : topic.locked ? (
          <p className="text-sm text-muted-foreground">该主题已被锁定，暂时无法回复。</p>
        ) : (
          <form onSubmit={submitReply} className="flex gap-3">
            <UserAvatar user={user} className="size-8" />
            <div className="min-w-0 flex-1 space-y-2">
              {advancedReply ? (
                <MarkdownEditor
                  value={body}
                  onChange={setBody}
                  rows={6}
                  maxLength={20000}
                  autoFocus
                  placeholder="写下你的回复，支持 Markdown、图片与表情…"
                />
              ) : (
                <Textarea
                  ref={replyRef}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="写下你的回复…"
                  rows={3}
                  className="resize-none border-0 px-0 shadow-none focus-visible:ring-0"
                />
              )}
              <div className="flex items-center justify-between border-t border-border pt-2">
                <div className="flex items-center gap-1.5">
                  {!advancedReply && <EmojiPicker onPick={insertEmoji} />}
                  <button
                    type="button"
                    onClick={() => setAdvancedReply((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <Pencil className="size-3" /> {advancedReply ? "简洁回复" : "高级回复"}
                  </button>
                  {!advancedReply && <span className="text-xs text-muted-foreground">{body.length}/20000</span>}
                </div>
                <Button type="submit" size="sm" disabled={posting || !body.trim()} className="h-8 rounded-lg px-3 text-[13px]">
                  <Send className="size-3.5" /> {posting ? "发送中…" : "回复"}
                </Button>
              </div>
              {replyError && <p className="text-sm text-destructive">{replyError}</p>}
            </div>
          </form>
        )}
      </section>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[86dvh] overflow-y-auto sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle>编辑主题</DialogTitle>
            <DialogDescription>修改标题与正文，保存后立即生效。</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveTopic} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="editTitle">标题</Label>
              <Input id="editTitle" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={120} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editBody">正文</Label>
              <MarkdownEditor value={editBody} onChange={setEditBody} rows={10} maxLength={20000} />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEditOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "保存中…" : "保存"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editPost} onOpenChange={(v) => !v && setEditPost(null)}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>编辑回复</DialogTitle>
          </DialogHeader>
          <form onSubmit={savePost} className="space-y-4">
            <MarkdownEditor
              value={editPost?.rawBody || ""}
              onChange={(next) => setEditPost((p) => (p ? { ...p, rawBody: next } : p))}
              rows={8}
              maxLength={20000}
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEditPost(null)}>
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "保存中…" : "保存"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reportTarget} onOpenChange={(v) => !v && setReportTarget(null)}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>举报内容</DialogTitle>
            <DialogDescription>请说明举报原因，管理员会尽快核实处理。</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitReport} className="space-y-4">
            <Textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              rows={4}
              maxLength={500}
              placeholder="例如：广告、人身攻击、违法内容…"
              required
            />
            {reportMsg && <p className="text-sm text-muted-foreground">{reportMsg}</p>}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setReportTarget(null)}>
                取消
              </Button>
              <Button type="submit">提交举报</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}


function Signature({ bio, className }: { bio?: string; className?: string }) {
  const text = bio?.trim()
  if (!text) return null
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 border-l-2 border-border pl-3 text-[12.5px] leading-relaxed text-muted-foreground",
        className,
      )}
    >
      <span className="mt-[2px] shrink-0 font-mono text-[10px] tracking-[0.14em] text-muted-foreground/55">签名</span>
      <span className="min-w-0">{text}</span>
    </div>
  )
}

function ReadingProgress() {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    function update() {
      const doc = document.documentElement
      const max = doc.scrollHeight - doc.clientHeight
      setProgress(max > 0 ? Math.min(1, Math.max(0, doc.scrollTop / max)) : 0)
    }
    update()
    window.addEventListener("scroll", update, { passive: true })
    window.addEventListener("resize", update)
    return () => {
      window.removeEventListener("scroll", update)
      window.removeEventListener("resize", update)
    }
  }, [])

  return (
    <div className="fixed inset-x-0 top-[60px] z-30 h-[2px] bg-transparent" aria-hidden>
      <div
        className="h-full origin-left bg-foreground/70 transition-transform duration-75 ease-out"
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  )
}
