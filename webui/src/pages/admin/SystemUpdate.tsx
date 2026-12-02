import { useState } from "react"
import { ArrowUpRight, RefreshCw } from "lucide-react"
import { api } from "@/lib/api"
import type { UpdateInfo } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { useToast } from "@/components/Toast"
import { Button } from "@/components/ui/button"

export function SystemUpdate() {
  const { site } = useApp()
  const toast = useToast()
  const [checking, setChecking] = useState(false)
  const [result, setResult] = useState<UpdateInfo | null>(null)

  async function check() {
    setChecking(true)
    try {
      const data = await api<UpdateInfo>("/admin/update")
      setResult(data)
      toast.success(data.updateAvailable ? `发现新版本 ${data.latestVersion}` : "当前已是最新稳定版本")
    } catch (error: any) {
      toast.error(error.message || "暂时无法检查更新")
    } finally {
      setChecking(false)
    }
  }

  return (
    <section className="rounded-xl border border-border p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-medium">版本更新</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">当前 v{site?.version || "—"}，从官方 Gitea 仓库读取最新稳定版。</p>
        </div>
        <Button variant="outline" size="sm" disabled={checking} onClick={check} className="h-8 shrink-0 rounded-lg px-3 text-xs">
          <RefreshCw className={`size-3.5 ${checking ? "animate-spin" : ""}`} /> {checking ? "检查中…" : "检查更新"}
        </Button>
      </div>
      {result && (
        <div className="mt-4 border-t border-border pt-4 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">{result.updateAvailable ? `可更新至 ${result.latestVersion}` : `最新稳定版 ${result.latestVersion}`}</span>
            {result.releaseUrl && (
              <a href={result.releaseUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                查看发布页 <ArrowUpRight className="size-3" />
              </a>
            )}
          </div>
          {result.publishedAt && <p className="mt-1 text-xs text-muted-foreground">发布于 {new Date(result.publishedAt).toLocaleString("zh-CN")}</p>}
          {result.notes && <p className="mt-3 line-clamp-5 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{result.notes}</p>}
        </div>
      )}
    </section>
  )
}
