import { memo, type CSSProperties } from "react"
import { Link } from "react-router-dom"
import { Eye, Heart, Lock, MessageSquare, Pin } from "lucide-react"
import { CategoryBadge } from "@/components/CategoryBadge"
import { useFeedImages } from "@/context/AppContext"
import { UserAvatar } from "@/components/UserAvatar"
import { displayName, numberShort, thumbUrl, timeAgo } from "@/lib/format"
import type { Topic } from "@/lib/types"
import { cn } from "@/lib/utils"
import { topicPath } from "@/lib/topic-link"

const feedItemStyle: CSSProperties = {
  contentVisibility: "auto",
  containIntrinsicSize: "auto 140px",
}

export const TopicCard = memo(function TopicCard({ topic, index }: { topic: Topic; index?: number }) {
  const feedImages = useFeedImages()
  const excerpt = (topic.rawBody || "")
    .replace(/\[toc\]/gi, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[#>*`_\-\[\]\(\)]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  const showCover = feedImages !== "none"
  const smallThumb = feedImages === "right"
  const aura = feedImages === "aura"
  const cover = showCover ? topic.cover : ""
  return (
    <Link
      to={topicPath(topic.id)}
      style={feedItemStyle}
      className={cn(
        "feed-card feed-item group relative block overflow-hidden py-5",
        cover
          ? aura
            ? "feed-aura-card py-5"
            : smallThumb
              ? "feed-thumb min-h-[104px] rounded-[var(--radius)] py-4"
              : "feed-immersive min-h-[132px] rounded-[var(--radius)] py-5 sm:min-h-[148px]"
          : "px-1 sm:px-2",
        typeof index === "number" && "sm:grid sm:grid-cols-[30px_minmax(0,1fr)] sm:gap-4",
      )}
    >
      {typeof index === "number" && (
        <span
          aria-hidden
          className={cn(
            "hidden pt-[3px] font-mono text-[10px] tabular-nums leading-none text-muted-foreground/45 sm:block",
            cover && "pl-4 sm:pl-5",
          )}
        >
          {String(index).padStart(2, "0")}
        </span>
      )}
      {cover && (aura ? (
        <span aria-hidden className="feed-aura">
          <img src={thumbUrl(cover, 640)} alt="" loading="lazy" decoding="async" className="feed-aura-strip" />
          <img src={thumbUrl(cover, 640)} alt="" loading="lazy" decoding="async" className="feed-aura-preview" />
        </span>
      ) : (
        <span aria-hidden className="feed-immersive-thumb">
          <img
            src={thumbUrl(cover, 640)}
            alt=""
            loading="lazy"
            decoding="async"
            className="feed-immersive-bg pointer-events-none object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
          <span className="feed-immersive-mask pointer-events-none absolute inset-0" />
        </span>
      ))}
      <div className={cn("relative z-10 min-w-0", cover && "px-4 sm:px-5")}>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <CategoryBadge category={topic.category} linked={false} />
          <span className="inline-flex items-center gap-1.5">
            <UserAvatar user={topic.user} className="size-5" />
            {displayName(topic.user)}
          </span>
          <span>·</span>
          <span>{timeAgo(topic.lastPostAt || topic.createdAt)}</span>
          {topic.pinned && (
            <span className="inline-flex items-center gap-1 text-foreground" title={topic.pinScope === "global" ? "全站置顶" : "版块置顶"}>
              <Pin className="size-3.5" />
              <span className="text-[11px]">{topic.pinScope === "global" ? "全站置顶" : "版块置顶"}</span>
            </span>
          )}
          {topic.locked && <Lock className="size-3.5" />}
        </div>
        <h3 className="feed-title mt-1.5 truncate text-[17px] font-semibold leading-[1.5] tracking-[0.01em]" title={topic.title}>{topic.title}</h3>
        {excerpt && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{excerpt}</p>}
        {topic.tags && topic.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {topic.tags.slice(0, 4).map((t) => (
              <span key={t.id} className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                #{t.name}
              </span>
            ))}
          </div>
        )}
        <div className="mt-3 flex items-center gap-4 text-xs tabular-nums text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="size-3.5" /> {numberShort(topic.replyCount)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Heart className="size-3.5" /> {numberShort(topic.likeCount)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Eye className="size-3.5" /> {numberShort(topic.views)}
          </span>
        </div>
      </div>
    </Link>
  )
})
