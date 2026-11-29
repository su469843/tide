import { useCallback, useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, Eye, Heart, Lock, MessageSquare, Pin, Send } from "lucide-react"
import { api } from "@/lib/api"
import type { Post, Topic } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { CategoryBadge } from "@/components/CategoryBadge"
import { UserAvatar } from "@/components/UserAvatar"
import { Markdown } from "@/components/Markdown"
import { Spinner } from "@/components/Spinner"
import { Empty } from "@/components/Empty"
import { displayName, numberShort, timeAgo } from "@/lib/format"
import { cn } from "@/lib/utils"

interface TopicData {
  topic: Topic
  posts: Post[]
  liked: boolean
  likedPosts: number[]
}

export function TopicPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const { user, refreshSite } = useApp()
  const [data, setData] = useState<TopicData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [liked, setLiked] = useState(false)
  const [likeCount, setLikeCount] = useState(0)
  const [likedPosts, setLikedPosts] = useState<number[]>([])
  const [body, setBody] = useState("")
  const [posting, setPosting] = useState(false)
  const [replyError, setReplyError] = useState("")

  const load = useCallback(() => {
    let alive = true
    setLoading(true)
    setError("")
    api<TopicData>(`/topics/${id}`)
      .then((d) => {
        if (!alive) return
        setData(d)
        setLiked(d.liked)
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

  async function toggleTopicLike() {
    if (!user) return
    try {
      const r = await api<{ liked: boolean; likeCount: number }>(`/topics/${id}/like`, { method: "POST" })
      setLiked(r.liked)
      setLikeCount(r.likeCount)
    } catch {
      /* ignore */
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

  async function submitReply(e: React.FormEvent) {
    e.preventDefault()
    if (!body.trim() || posting) return
    setPosting(true)
    setReplyError("")
    try {
      const post = await api<Post>(`/topics/${id}/posts`, { json: { body } })
      setData((d) => (d ? { ...d, posts: [...d.posts, post], topic: { ...d.topic, replyCount: d.topic.replyCount + 1 } } : d))
      setBody("")
      refreshSite()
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

  return (
    <div className="mx-auto w-full max-w-[720px]">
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

        <div className="mt-6 border-t border-border pt-6">
          <Markdown html={topic.bodyHtml} />
        </div>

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
        </div>
      </article>

      <section className="mt-10">
        <h2 className="flex items-baseline gap-2 text-[13px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          全部回复 <span className="normal-case tracking-normal">({posts.length})</span>
        </h2>

        {posts.length === 0 ? (
          <Empty title="还没有回复" description="来抢沙发，留下第一条讨论。" />
        ) : (
          <div className="mt-2 divide-y divide-border border-t border-border">
            {posts.map((p) => (
              <div key={p.id} className="py-5">
                <div className="flex items-center gap-2 text-[13px]">
                  <Link to={`/u/${p.user?.id || ""}`} className="flex items-center gap-2">
                    <UserAvatar user={p.user} className="size-6" />
                    <span className="font-medium text-foreground">{displayName(p.user)}</span>
                  </Link>
                  <span className="text-muted-foreground">· {timeAgo(p.createdAt)}</span>
                  <span className="ml-auto text-xs text-muted-foreground">#{p.floor}</span>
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
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="写下你的回复…"
                rows={3}
                className="resize-none border-0 px-0 shadow-none focus-visible:ring-0"
              />
              <div className="flex items-center justify-between border-t border-border pt-2">
                <span className="text-xs text-muted-foreground">{body.length}/20000</span>
                <Button type="submit" size="sm" disabled={posting || !body.trim()} className="h-8 rounded-lg px-3 text-[13px]">
                  <Send className="size-3.5" /> {posting ? "发送中…" : "回复"}
                </Button>
              </div>
              {replyError && <p className="text-sm text-destructive">{replyError}</p>}
            </div>
          </form>
        )}
      </section>
    </div>
  )
}
