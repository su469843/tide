import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, Bookmark, Eye, Flag, Hash, Heart, Loader2, Lock, MessageSquare, MoreHorizontal, Pencil, Pin, Send, Trash2, Unlock, X } from "lucide-react"
import { api } from "@/lib/api"
import type { Category, Post, Topic } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { CategoryBadge } from "@/components/CategoryBadge"
import { UserAvatar } from "@/components/UserAvatar"
import { Markdown } from "@/components/Markdown"
import { PollCard } from "@/components/PollCard"
import { RedPacketPanel } from "@/components/RedPacketPanel"
import { MarkdownEditor } from "@/components/MarkdownEditor"
import { Spinner } from "@/components/Spinner"
import { Empty } from "@/components/Empty"
import { CaptchaDialog } from "@/components/CaptchaDialog"
import { usePageSEO, siteURL } from "@/components/RouteMetadata"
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
import { topicPath } from "@/lib/topic-link"
import { cn } from "@/lib/utils"

interface TopicData {
  topic: Topic
  posts: Post[]
  liked: boolean
  bookmarked: boolean
  likedPosts: number[]
}

export function TopicPage() {
  const { id: rawId = "" } = useParams()
  const id = rawId.replace(/\.html$/i, "")
  const navigate = useNavigate()
  const { hash } = useLocation()
  const { user, site, coinName, refreshSite } = useApp()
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
  const [replyTarget, setReplyTarget] = useState<{ id: number; name: string } | null>(null)
  const [expanded, setExpanded] = useState<number[]>([])
  const [posting, setPosting] = useState(false)
  const [replyError, setReplyError] = useState("")
  const [captchaOpen, setCaptchaOpen] = useState(false)
  const pendingReplyRef = useRef(false)
  const captchaOn = !!(site?.security?.enabled && site.security.post)
  const [bookmarked, setBookmarked] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editTitle, setEditTitle] = useState("")
  const [editBody, setEditBody] = useState("")
  const [saving, setSaving] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [editPost, setEditPost] = useState<Post | null>(null)
  const [reportTarget, setReportTarget] = useState<{ type: "topic" | "post"; id: number } | null>(null)
  const [reportReason, setReportReason] = useState("")
  const [reportMsg, setReportMsg] = useState("")
  const [cats, setCats] = useState<Category[]>([])
  const [editCategoryId, setEditCategoryId] = useState("")
  const [editTags, setEditTags] = useState<string[]>([])
  const [tagDraft, setTagDraft] = useState("")
  const [knownTags, setKnownTags] = useState<{ id: number; name: string; count: number }[]>([])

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

  async function unlockTopic() {
    setUnlocking(true)
    try {
      await api(`/topics/${id}/unlock`, { method: "POST" })
      toast.success("已解锁")
      load()
    } catch (e: any) {
      toast.error(e?.message || "解锁失败")
    } finally {
      setUnlocking(false)
    }
  }

  useEffect(() => {
    Promise.all([api<{ items: Category[] }>("/categories"), api<{ items: { id: number; name: string; count: number }[] }>("/tags")])
      .then(([c, t]) => {
        setCats(c.items || [])
        setKnownTags(t.items || [])
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!data || !hash.startsWith("#p")) return
    const postID = Number(hash.slice(2))
    const target = data.posts.find((p) => p.id === postID)
    if (target?.parentId) {
      setExpanded((prev) => (prev.includes(target.parentId!) ? prev : [...prev, target.parentId!]))
    }
    const timer = window.setTimeout(() => {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" })
    }, 60)
    return () => window.clearTimeout(timer)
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
    setEditCategoryId(String(data.topic.categoryId || data.topic.category?.id || ""))
    setEditTags((data.topic.tags || []).map((t) => t.name))
    setTagDraft("")
    setEditOpen(true)
  }

  function addEditTag(raw: string) {
    const name = raw.trim().replace(/^#/, "").replace(/\s+/g, " ").slice(0, 20)
    if (!name) return
    setEditTags((list) => (list.includes(name) || list.length >= 5 ? list : [...list, name]))
    setTagDraft("")
  }

  function onEditTagKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === "," || e.key === "，") {
      e.preventDefault()
      addEditTag(tagDraft)
    } else if (e.key === "Backspace" && !tagDraft && editTags.length > 0) {
      setEditTags((list) => list.slice(0, -1))
    }
  }

  async function moderateTopic(patch: { pinScope?: Topic["pinScope"]; locked?: boolean }) {
    try {
      const updated = await api<Topic>(`/topics/${id}`, { method: "PUT", json: patch })
      setData((d) => (d ? { ...d, topic: { ...d.topic, ...updated } } : d))
      toast.success(
        patch.pinScope !== undefined
          ? patch.pinScope === "none"
            ? "已取消置顶"
            : patch.pinScope === "global"
              ? "主题已全站置顶"
              : "主题已在当前版块置顶"
          : patch.locked
            ? "主题已锁定"
            : "主题已解锁",
      )
    } catch (e: any) {
      toast.error(e.message || "操作失败")
    }
  }

  async function saveTopic(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const updated = await api<Topic>(`/topics/${id}`, {
        method: "PUT",
        json: {
          title: editTitle,
          body: editBody,
          ...(editCategoryId ? { categoryId: Number(editCategoryId) } : {}),
          tags: editTags,
        },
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

  async function performReply(token: string) {
    setPosting(true)
    setReplyError("")
    const wasGatedReply = !!data?.topic.gated && data?.topic.visibility === "reply"
    try {
      const post = await api<Post>(`/topics/${id}/posts`, {
        json: { body, parentId: replyTarget?.id || 0, captchaToken: token },
      })
      setData((d) => (d ? { ...d, posts: [...d.posts, post], topic: { ...d.topic, replyCount: d.topic.replyCount + 1 } } : d))
      setBody("")
      setReplyTarget(null)
      setAdvancedReply(false)
      refreshSite()
      if (wasGatedReply) {
        const fresh = await api<TopicData>(`/topics/${id}`).catch(() => null)
        if (fresh) {
          setData(fresh)
          setLiked(fresh.liked)
          setBookmarked(!!fresh.bookmarked)
          setLikeCount(fresh.topic.likeCount)
          setLikedPosts(fresh.likedPosts || [])
        }
      }
      toast.success("回复已发布")
    } catch (e: any) {
      setReplyError(e.message || "回复失败")
    } finally {
      setPosting(false)
    }
  }

  function submitReply(e: React.FormEvent) {
    e.preventDefault()
    if (!body.trim() || posting) return
    setReplyError("")
    if (captchaOn) {
      pendingReplyRef.current = true
      setCaptchaOpen(true)
      return
    }
    void performReply("")
  }

  const pageSEO = useMemo(() => {
    const topic = data?.topic
    if (!topic) return null
    const name = site?.name || "潮汐 Tide"
    const canonicalPath = topicPath(topic.id)
    const url = siteURL(site) + canonicalPath
    const visibility = topic.visibility || "login"
    const description = topic.gated
      ? `该主题需${visibility === "reply" ? "回复" : "登录"}后查看完整内容。`
      : topic.rawBody
          .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
          .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
          .replace(/[#>*_`~|-]/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 160) || `阅读${name}中的主题讨论。`
    const author = topic.user
      ? { "@type": "Person", name: displayName(topic.user), url: siteURL(site) + `/u/${topic.user.id}` }
      : { "@type": "Person", name: "匿名" }
    return {
      title: `${topic.title} · ${name}`,
      description,
      canonicalPath,
      type: "article",
      image: topic.cover,
      keywords: topic.tags?.map((tag) => tag.name).join(","),
      jsonLd: {
        "@type": "DiscussionForumPosting",
        headline: topic.title,
        url,
        mainEntityOfPage: url,
        datePublished: topic.createdAt,
        dateModified: topic.updatedAt,
        author,
        commentCount: topic.replyCount,
        interactionStatistic: [
          { "@type": "InteractionCounter", interactionType: "https://schema.org/CommentAction", userInteractionCount: topic.replyCount },
          { "@type": "InteractionCounter", interactionType: "https://schema.org/LikeAction", userInteractionCount: topic.likeCount },
          { "@type": "InteractionCounter", interactionType: "https://schema.org/ViewAction", userInteractionCount: topic.views },
        ],
        articleSection: topic.category?.name,
      },
    }
  }, [data?.topic, site])
  usePageSEO(pageSEO)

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
  const postIDs = new Set(posts.map((p) => p.id))
  const childrenOf = new Map<number, Post[]>()
  const roots: Post[] = []
  for (const p of posts) {
    if (p.parentId && postIDs.has(p.parentId) && p.parentId !== p.id) {
      const list = childrenOf.get(p.parentId) || []
      list.push(p)
      childrenOf.set(p.parentId, list)
    } else {
      roots.push(p)
    }
  }
  const readMin = Math.max(1, Math.round((topic.rawBody || "").length / 400))
  const canManage = !!user && (user.role === "admin" || !!user.permissions?.includes("*") || !!user.permissions?.includes("content.manage"))
  const isAuthor = !!user && user.id === topic.user?.id

  function startReply(p: Post) {
    setReplyTarget({ id: p.id, name: displayName(p.user) })
    document.getElementById("reply-box")?.scrollIntoView({ behavior: "smooth", block: "center" })
    window.setTimeout(() => replyRef.current?.focus(), 240)
  }

  function renderPost(p: Post, isChild: boolean) {
    return (
      <div
        key={p.id}
        id={`p${p.id}`}
        className={cn(
          "relative grid scroll-mt-20 grid-cols-[36px_minmax(0,1fr)] gap-3",
          isChild ? "py-3.5" : "py-5",
        )}
      >
        <div className="relative z-10 flex h-fit justify-center">
          <span className="bg-background px-1 font-mono text-[10px] tabular-nums leading-5 text-muted-foreground/60">
            #{p.floor}
          </span>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <Link to={`/u/${p.user?.id || ""}`} className="flex items-center gap-2">
              <UserAvatar user={p.user} className={isChild ? "size-5" : "size-6"} />
              <span className="font-medium text-foreground">{displayName(p.user)}</span>
            </Link>
            {isChild && p.replyTo && (
              <span className="text-[12px] text-muted-foreground">
                回复 <span className="text-foreground/70">{displayName(p.replyTo)}</span>
              </span>
            )}
            <span className="text-muted-foreground">· {timeAgo(p.createdAt)}</span>
          </div>
          <Markdown html={p.bodyHtml} className={isChild ? "mt-2 text-[13.5px]" : "mt-3"} />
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
              {user && !topic.locked && (
                <button
                  onClick={() => startReply(p)}
                  className="rounded px-1.5 py-0.5 text-xs transition-colors hover:bg-secondary hover:text-foreground"
                >
                  回复
                </button>
              )}
              {user && (user.id === p.user?.id || canManage) && (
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
    )
  }

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <CaptchaDialog
        open={captchaOpen}
        scene="post"
        onOpenChange={(open) => {
          setCaptchaOpen(open)
          if (!open) pendingReplyRef.current = false
        }}
        onPass={(token) => {
          if (pendingReplyRef.current) {
            pendingReplyRef.current = false
            void performReply(token)
          }
        }}
      />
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
              <Pin className="size-3" /> {topic.pinScope === "global" ? "全站置顶" : "版块置顶"}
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
          {(topic.payCoins ?? 0) > 0 && topic.unlocked === false ? (
            <div className="rounded-xl border border-dashed border-border bg-secondary/30 px-5 py-8 text-center">
              <Lock className="mx-auto size-5 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">{topic.gatedReason || `付费 ${topic.payCoins} ${coinName} 后可见`}</p>
              <p className="mt-1 text-xs text-muted-foreground">解锁后可查看完整正文与全部回复，收入归作者。</p>
              {!user ? (
                <Button asChild size="sm" className="mt-4 h-8 rounded-lg px-3 text-[13px]">
                  <Link to={`/login?next=${encodeURIComponent(topicPath(topic.id))}`}>登录购买</Link>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  className="mt-4 h-8 rounded-lg px-3 text-[13px]"
                  disabled={unlocking}
                  onClick={unlockTopic}
                >
                  {unlocking ? <Loader2 className="size-4 animate-spin" /> : <Unlock className="size-4" />}
                  支付 {topic.payCoins} {coinName} 解锁
                </Button>
              )}
            </div>
          ) : topic.gated ? (
            <div className="rounded-xl border border-dashed border-border bg-secondary/30 px-5 py-8 text-center">
              <Lock className="mx-auto size-5 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">{topic.gatedReason || "登录后可见全部内容"}</p>
              <p className="mt-1 text-xs text-muted-foreground">参与讨论后，这里的内容会完整呈现。</p>
              {!user ? (
                <Button asChild size="sm" className="mt-4 h-8 rounded-lg px-3 text-[13px]">
                  <Link to={`/login?next=${encodeURIComponent(topicPath(topic.id))}`}>登录查看</Link>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-4 h-8 rounded-lg px-3 text-[13px]"
                  onClick={() => document.getElementById("reply-box")?.scrollIntoView({ behavior: "smooth", block: "center" })}
                >
                  回复后查看
                </Button>
              )}
            </div>
          ) : (
            <Markdown html={topic.bodyHtml} />
          )}
        </div>

        {topic.poll && (
          <PollCard
            topicId={topic.id}
            poll={topic.poll}
            onChange={(poll) => setData((d) => (d ? { ...d, topic: { ...d.topic, poll } } : d))}
          />
        )}

        <RedPacketPanel topicId={topic.id} authorId={topic.user?.id || topic.userId} />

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
                {user && (isAuthor || canManage) && (
                  <>
                    <DropdownMenuItem onClick={openEditTopic}>
                      <Pencil className="size-4" /> 编辑主题
                    </DropdownMenuItem>
                    {canManage && (
                      <>
                        <DropdownMenuItem onClick={() => moderateTopic({ pinScope: "global" })}>
                          <Pin className={cn("size-4", topic.pinScope === "global" && "fill-current")} /> 全站置顶
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => moderateTopic({ pinScope: "category" })}>
                          <Pin className={cn("size-4", topic.pinScope === "category" && "fill-current")} /> 版块置顶
                        </DropdownMenuItem>
                        {topic.pinned && (
                          <DropdownMenuItem onClick={() => moderateTopic({ pinScope: "none" })}>
                            <Pin className="size-4" /> 取消置顶
                          </DropdownMenuItem>
                        )}
                      </>
                    )}
                    {(isAuthor || canManage) && (
                      <DropdownMenuItem onClick={() => moderateTopic({ locked: !topic.locked })}>
                        {topic.locked ? <Unlock className="size-4" /> : <Lock className="size-4" />}
                        {topic.locked ? "解锁主题" : "锁定主题"}
                      </DropdownMenuItem>
                    )}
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

        {topic.gated ? (
          <p className="mt-2 rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            {user ? "回复后即可查看全部回复。" : "登录并参与讨论后即可查看全部回复。"}
          </p>
        ) : posts.length === 0 ? (
          <Empty title="还没有回复" description="来抢沙发，留下第一条讨论。" />
        ) : (
          <div className="relative mt-2 border-t border-border">
            <div aria-hidden className="absolute inset-y-0 left-[17px] w-px bg-border" />
            {roots.map((p) => {
              const kids = childrenOf.get(p.id) || []
              const showAll = expanded.includes(p.id)
              const visibleKids = showAll ? kids : kids.slice(0, 3)
              return (
                <div key={p.id} className="border-b border-border last:border-b-0">
                  {renderPost(p, false)}
                  {kids.length > 0 && (
                    <div className="relative ml-[36px] border-l border-border pl-3 sm:pl-4">
                      {visibleKids.map((c) => renderPost(c, true))}
                      {kids.length > 3 && !showAll && (
                        <button
                          onClick={() => setExpanded((prev) => [...prev, p.id])}
                          className="py-3 text-[12.5px] text-muted-foreground transition-colors hover:text-foreground"
                        >
                          查看全部 {kids.length} 条回复
                        </button>
                      )}
                      {kids.length > 3 && showAll && (
                        <button
                          onClick={() => setExpanded((prev) => prev.filter((x) => x !== p.id))}
                          className="py-3 text-[12.5px] text-muted-foreground transition-colors hover:text-foreground"
                        >
                          收起回复
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section id="reply-box" className="mt-8 scroll-mt-20 rounded-xl border border-border p-4">
        {!user ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">登录后即可参与讨论</p>
            <div className="flex gap-2">
              <Button asChild size="sm" variant="outline" className="h-8 rounded-lg px-3 text-[13px]">
                <Link to={`/login?next=${encodeURIComponent(topicPath(topic.id))}`}>登录</Link>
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
              {replyTarget && (
                <div className="flex items-center justify-between rounded-md border border-border bg-secondary/40 px-2.5 py-1.5 text-[12.5px]">
                  <span className="min-w-0 truncate text-muted-foreground">
                    回复 <span className="font-medium text-foreground">{replyTarget.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    className="ml-2 grid size-4 shrink-0 place-items-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                    aria-label="取消回复该楼层"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              )}
              {advancedReply ? (
                <MarkdownEditor
                  value={body}
                  onChange={setBody}
                  rows={6}
                  maxLength={20000}
                  autoFocus
                  kind="reply"
                  placeholder="写下你的回复，支持 Markdown、图片、附件与表情…"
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
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="editTitle">标题</Label>
                <Input id="editTitle" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={120} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="editCategory">版块</Label>
                <select
                  id="editCategory"
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {cats.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="editTags">标签</Label>
              {editTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {editTags.map((tag) => (
                    <span key={tag} className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/60 py-1 pl-2 pr-1 text-[12px]">
                      <Hash className="size-3 text-muted-foreground" />
                      {tag}
                      <button
                        type="button"
                        onClick={() => setEditTags((list) => list.filter((x) => x !== tag))}
                        className="grid size-4 place-items-center rounded text-muted-foreground hover:bg-background hover:text-foreground"
                        aria-label={`移除标签 ${tag}`}
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <Input
                id="editTags"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={onEditTagKey}
                placeholder={editTags.length >= 5 ? "已达到 5 个标签上限" : "输入标签后回车添加"}
                disabled={editTags.length >= 5}
              />
              {tagDraft.trim() === "" && knownTags.length > 0 && editTags.length < 5 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {knownTags.filter((t) => !editTags.includes(t.name)).slice(0, 6).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => addEditTag(t.name)}
                      className="rounded-md border border-border px-2 py-1 text-[12px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
                    >
                      #{t.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="editBody">正文</Label>
              <MarkdownEditor value={editBody} onChange={setEditBody} rows={10} maxLength={20000} kind="post" />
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
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0
    function paint() {
      frame = 0
      const doc = document.documentElement
      const max = doc.scrollHeight - doc.clientHeight
      const progress = max > 0 ? Math.min(1, Math.max(0, doc.scrollTop / max)) : 0
      if (barRef.current) barRef.current.style.transform = `scaleX(${progress})`
    }
    function requestPaint() {
      if (frame) return
      frame = requestAnimationFrame(paint)
    }
    paint()
    window.addEventListener("scroll", requestPaint, { passive: true })
    window.addEventListener("resize", requestPaint)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener("scroll", requestPaint)
      window.removeEventListener("resize", requestPaint)
    }
  }, [])

  return (
    <div className="fixed inset-x-0 top-[60px] z-30 h-[2px] bg-transparent" aria-hidden>
      <div ref={barRef} className="h-full origin-left bg-foreground/70 will-change-transform" />
    </div>
  )
}
