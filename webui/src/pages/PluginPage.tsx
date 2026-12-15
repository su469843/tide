import { useEffect, useState } from "react"
import { useLocation } from "react-router-dom"
import { Link, useParams } from "react-router-dom"
import { api } from "@/lib/api"
import type { PluginPage as PluginPageData } from "@/lib/types"
import { PluginBlocks } from "@/components/PluginBlocks"
import { usePageSEO } from "@/components/RouteMetadata"
import { Spinner } from "@/components/Spinner"
import { Empty } from "@/components/Empty"
import { Button } from "@/components/ui/button"

function safeText(value: unknown, max = 80): string {
  if (typeof value === "string") return value.slice(0, max)
  if (typeof value === "number") return String(value)
  return ""
}

// 插件页面容器：插件只需在 /api/plugins/<id>/page 返回声明式 JSON，
// 这里只认白名单块类型，永远不直接渲染插件 HTML。
export function PluginPage() {
  const { id = "" } = useParams()
  const location = useLocation()
  const [data, setData] = useState<PluginPageData | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    let alive = true
    setData(null)
    setError("")
    api<PluginPageData>(`/plugins/${encodeURIComponent(id)}/page${location.search}`)
      .then((page) => alive && setData(page))
      .catch((reason) => alive && setError(reason?.message || "页面暂不可用"))
    return () => {
      alive = false
    }
  }, [id, location.search])

  usePageSEO(data ? { title: data.title, description: data.description } : null)

  if (error) {
    return (
      <Empty
        title="页面不可用"
        description={error}
        action={
          <Button asChild size="sm">
            <Link to="/">返回首页</Link>
          </Button>
        }
      />
    )
  }
  if (!data) return <Spinner />

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <header className="border-b border-border pb-6">
        <span className="text-[11px] text-muted-foreground">插件页面</span>
        <h1 className="mt-2 text-[26px] font-semibold tracking-tight">{safeText(data.title)}</h1>
        {data.description ? (
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{safeText(data.description, 300)}</p>
        ) : null}
      </header>
      <PluginBlocks blocks={data.blocks} />
    </div>
  )
}
