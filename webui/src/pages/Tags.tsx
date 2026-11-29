import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowLeft, Hash } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/Spinner"
import { Empty } from "@/components/Empty"

interface TagRow {
  id: number
  name: string
  slug: string
  count: number
}

export function TagsPage() {
  const [items, setItems] = useState<TagRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api<{ items: TagRow[] }>("/tags")
      .then((d) => setItems(d.items || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Tide · Index</p>
          <h1 className="mt-2 text-[26px] font-semibold tracking-tight">标签</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">按主题聚合的讨论索引。</p>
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
        ) : items.length === 0 ? (
          <Empty title="还没有标签" description="发帖时添加标签，这里会自动汇总。" />
        ) : (
          <div className="flex flex-wrap gap-2 py-5">
            {items.map((t) => (
              <Link
                key={t.id}
                to={`/?tag=${encodeURIComponent(t.slug)}`}
                className="group inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-[13px] transition-colors hover:border-foreground/30 hover:bg-secondary"
              >
                <Hash className="size-3.5 text-muted-foreground" />
                <span className="font-medium">{t.name}</span>
                <span className="font-mono text-[10px] tabular-nums text-muted-foreground">{t.count}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
