import { useMemo } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { ArrowLeft, ExternalLink, ShieldAlert } from "lucide-react"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { TideMark } from "@/components/TideMark"

function parseTarget(raw: string | null) {
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== "http:" && url.protocol !== "https:") return null
    return url
  } catch {
    return null
  }
}

export function GoPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { site } = useApp()
  const target = useMemo(() => parseTarget(params.get("u")), [params])

  function continueVisit() {
    if (!target) return
    window.open(target.toString(), "_blank", "noopener,noreferrer")
  }

  return (
    <div className="mx-auto flex min-h-[58vh] w-full max-w-[520px] flex-col justify-center py-10">
      <div className="rounded-2xl border border-border bg-background p-6 sm:p-8">
        <div className="flex items-center gap-2.5 text-muted-foreground">
          {site?.theme?.logo ? (
            <img src={site.theme.logo} alt={site.name} className="h-5 w-auto max-w-[120px] object-contain" />
          ) : (
            <TideMark className="size-5" />
          )}
          <span className="text-[13px] font-medium text-foreground">{site?.name || "潮汐 Tide"}</span>
        </div>

        <div className="mt-8 grid size-12 place-items-center rounded-full border border-border">
          <ShieldAlert className="size-5" />
        </div>
        <h1 className="mt-5 text-[24px] font-semibold tracking-tight">即将离开本站</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          这是一个站外链接。目标网站的内容与隐私策略不受本站控制，请确认来源可信后再继续。
        </p>

        <div className="mt-5 rounded-xl border border-border bg-secondary/35 p-3.5">
          {target ? (
            <>
              <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">目标网站</p>
              <p className="mt-1 truncate font-mono text-[13px] font-medium">{target.hostname}</p>
              <p className="mt-1 line-clamp-2 break-all font-mono text-[11px] text-muted-foreground">{target.toString()}</p>
            </>
          ) : (
            <p className="text-[13px] text-destructive">链接地址无效，已阻止跳转。</p>
          )}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={() => navigate(-1)} className="rounded-lg">
            <ArrowLeft className="size-4" /> 返回上一页
          </Button>
          {target ? (
            <Button type="button" onClick={continueVisit} className="rounded-lg">
              <ExternalLink className="size-4" /> 在新标签页继续
            </Button>
          ) : (
            <Button asChild className="rounded-lg">
              <Link to="/">返回首页</Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
