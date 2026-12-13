import { Link } from "react-router-dom"
import { ArrowRight, Puzzle } from "lucide-react"
import { useApp } from "@/context/AppContext"
import { usePageSEO } from "@/components/RouteMetadata"
import { Empty } from "@/components/Empty"

// 「更多」聚合页：第三方插件默认把入口放在这里，避免顶部导航无限增长。
export function MorePage() {
  const { site } = useApp()
  const items = site?.pluginMore || []
  usePageSEO({ title: "更多", description: "站点扩展与插件入口。" })

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <header className="border-b border-border pb-6">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Puzzle className="size-3.5" /> 扩展
        </span>
        <h1 className="mt-2 text-[26px] font-semibold tracking-tight">更多</h1>
        <p className="mt-2 text-sm text-muted-foreground">站点启用的插件入口，按需进入。</p>
      </header>

      {items.length === 0 ? (
        <Empty title="暂无更多入口" description="插件如果提供了独立页面，会出现在这里。" />
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {items.map((item) => (
            <li key={item.pluginId}>
              <Link to={item.path} className="flex items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-secondary/40">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{item.label}</span>
                  <span className="mt-0.5 block truncate font-mono text-[11px] text-muted-foreground">{item.pluginId}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
