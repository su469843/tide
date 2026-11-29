import { Link } from "react-router-dom"
import { Eye, Heart, Lock, MessageSquare, Pin } from "lucide-react"
import { CategoryBadge } from "@/components/CategoryBadge"
import { UserAvatar } from "@/components/UserAvatar"
import { displayName, numberShort, timeAgo } from "@/lib/format"
import type { Topic } from "@/lib/types"

export function TopicCard({ topic }: { topic: Topic; index?: number }) {
  const excerpt = (topic.rawBody || "").replace(/[#>*`_\-\[\]\(\)]/g, " ").replace(/\s+/g, " ").trim()
  return (
    <Link to={`/t/${topic.id}`} className="feed-item block px-1 py-5 sm:px-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <CategoryBadge category={topic.category} linked={false} />
        <span className="inline-flex items-center gap-1.5">
          <UserAvatar user={topic.user} className="size-5" />
          {displayName(topic.user)}
        </span>
        <span>·</span>
        <span>{timeAgo(topic.lastPostAt || topic.createdAt)}</span>
        {topic.pinned && <Pin className="size-3.5" />}
        {topic.locked && <Lock className="size-3.5" />}
      </div>
      <h3 className="feed-title mt-1.5 text-[17px] font-semibold leading-[1.5] tracking-[0.01em]">{topic.title}</h3>
      {excerpt && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{excerpt}</p>}
      <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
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
    </Link>
  )
}
