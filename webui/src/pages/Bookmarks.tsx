import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { Bookmark, ArrowLeft } from "lucide-react"
import { api } from "@/lib/api"
import type { Paged, Topic } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { TopicCard } from "@/components/TopicCard"
import { Spinner } from "@/components/Spinner"
import { Empty } from "@/components/Empty"
import { Pagination } from "@/components/Pagination"

const SIZE = 15

export function BookmarksPage() {
  const { user } = useApp()
  const [page, setPage] = useState(1)
  const [data, setData] = useState<Paged<Topic>>({ items: [], total: 0 })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) {
      setLoading(false)
      return
    }
    let alive = true
    setLoading(true)
    api<Paged<Topic>>(`/bookmarks?page=${page}&size=${SIZE}`)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData({ items: [], total: 0 }))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [user, page])

  if (!user) {
    return (
      <Empty
        title="登录后查看收藏"
        description="收藏感兴趣的主题，随时回来继续阅读。"
        action={
          <Button asChild size="sm">
            <Link to={`/login?next=${encodeURIComponent("/bookmarks")}`}>登录</Link>
          </Button>
        }
      />
    )
  }

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Tide · Saved</p>
          <h1 className="mt-2 text-[26px] font-semibold tracking-tight">我的收藏</h1>
        </div>
        <Button variant="ghost" size="sm" asChild className="-mr-2">
          <Link to="/">
            <ArrowLeft className="size-4" /> 返回
          </Link>
        </Button>
      </div>

      <div className="mt-6 border-t border-border">
        {loading ? (
          <Spinner />
        ) : data.items.length === 0 ? (
          <Empty
            title="还没有收藏"
            description="在主题页点击书签图标，即可保存到这里。"
            action={
              <Button asChild size="sm" variant="outline">
                <Link to="/">去逛逛</Link>
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {data.items.map((t, i) => (
              <TopicCard key={t.id} topic={t} index={(page - 1) * SIZE + i + 1} />
            ))}
          </div>
        )}
      </div>

      <Pagination page={page} total={data.total} size={SIZE} onChange={setPage} />
    </div>
  )
}
