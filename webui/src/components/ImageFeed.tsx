import { Link } from "react-router-dom"
import type { Topic } from "@/lib/types"
import { displayName, thumbUrl } from "@/lib/format"
import { topicPath } from "@/lib/topic-link"

// 图片流：封面撑开卡片高度，交给 CSS columns 做真瀑布流，不跑 JS 测量。
export function ImageFeed({ topics }: { topics: Topic[] }) {
  return (
    <div className="image-feed">
      {topics.map((topic, index) => {
        const cover = topic.cover ? thumbUrl(topic.cover, 720) : ""
        const ratio = [0.72, 1.15, 0.86, 1.35, 0.8, 1.05][index % 6]
        return (
          <Link
            key={topic.id}
            to={topicPath(topic.id)}
            className="image-card"
            data-views={topic.views || 0}
            data-author={displayName(topic.user)}
            title={topic.title}
          >
            {cover ? (
              <img src={cover} alt="" loading="lazy" decoding="async" className="image-card-cover" />
            ) : (
              <span className="image-card-empty" style={{ aspectRatio: String(ratio) }} aria-hidden>
                {topic.title.slice(0, 1)}
              </span>
            )}
            <span className="image-card-shade" aria-hidden />
            <span className="image-card-title">{topic.title}</span>
            <span className="image-card-meta">
              {displayName(topic.user)} · {topic.replyCount}
            </span>
          </Link>
        )
      })}
    </div>
  )
}
