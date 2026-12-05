import { useEffect, useState } from "react"
import { Globe, Loader2 } from "lucide-react"
import { api } from "@/lib/api"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

interface WhoisResult {
  domain: string
  registrar?: string
  registrant?: string
  statuses: string[]
  registered?: string
  updated?: string
  expires?: string
  nameservers: string[]
  source?: string
  lookedUpAt?: string
}

function formatDate(value?: string) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" })
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-foreground">{children}</dd>
    </>
  )
}

export function WhoisSupport() {
  const [domain, setDomain] = useState<string | null>(null)
  const [data, setData] = useState<WhoisResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = (event.target as HTMLElement | null)?.closest?.(".tide-whois-btn")
      if (!(target instanceof HTMLElement)) return
      const next = target.dataset.domain
      if (!next) return
      event.preventDefault()
      event.stopPropagation()
      setDomain(next)
      setData(null)
      setError("")
      setLoading(true)
      api<WhoisResult>(`/tools/whois?domain=${encodeURIComponent(next)}`)
        .then((result) => setData(result))
        .catch((reason: any) => setError(reason?.message || "暂时无法查询该域名"))
        .finally(() => setLoading(false))
    }
    document.addEventListener("click", onClick)
    return () => document.removeEventListener("click", onClick)
  }, [])

  return (
    <Dialog open={!!domain} onOpenChange={(open) => !open && setDomain(null)}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Globe className="size-4" /> WHOIS
          </DialogTitle>
          <DialogDescription>
            {domain ? <span className="font-mono text-foreground">{domain}</span> : null}
            {data?.source ? <span className="ml-2 rounded bg-secondary px-1.5 py-0.5 text-[10px]">{data.source}</span> : null}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" /> 正在查询注册信息…
          </div>
        ) : error ? (
          <p className="rounded-lg bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{error}</p>
        ) : data ? (
          <div className="space-y-4">
            <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[13px]">
              <Row label="注册商">{data.registrar || "—"}</Row>
              <Row label="注册人">{data.registrant || "未公开"}</Row>
              <Row label="注册时间">{formatDate(data.registered)}</Row>
              <Row label="更新时间">{formatDate(data.updated)}</Row>
              <Row label="到期时间">{formatDate(data.expires)}</Row>
              <Row label="域名状态">
                {data.statuses && data.statuses.length > 0 ? (
                  <span className="flex flex-wrap gap-1.5">
                    {data.statuses.map((status) => (
                      <span key={status} className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">
                        {status}
                      </span>
                    ))}
                  </span>
                ) : (
                  "—"
                )}
              </Row>
              <Row label="DNS 服务器">
                {data.nameservers && data.nameservers.length > 0 ? (
                  <span className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[12px]">
                    {data.nameservers.map((name) => (
                      <span key={name}>{name}</span>
                    ))}
                  </span>
                ) : (
                  "—"
                )}
              </Row>
            </dl>
            <p className="border-t border-border pt-3 text-[11px] leading-relaxed text-muted-foreground">
              数据来自公开的 RDAP 域名注册信息，部分注册人信息可能因隐私保护而隐藏，仅供参考。
            </p>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
