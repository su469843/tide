import { useEffect, useState } from "react"
import { ArrowRight, Link2, Plus, Trash2 } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/Spinner"
import { useToast } from "@/components/Toast"

interface Redirect {
  id: number
  from: string
  to: string
  code: number
  enabled: boolean
  hits: number
  createdAt: string
}

const EMPTY = { from: "", to: "", code: 301, enabled: true }

export function UrlSection() {
  const toast = useToast()
  const [items, setItems] = useState<Redirect[] | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)

  const load = () => {
    api<{ items: Redirect[] }>("/admin/redirects")
      .then((d) => setItems(d.items || []))
      .catch((e) => toast.error(e.message || "加载 URL 规则失败"))
  }
  useEffect(load, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await api("/admin/redirects", { method: "POST", json: form })
      setForm(EMPTY)
      toast.success("跳转规则已创建")
      load()
    } catch (e: any) {
      toast.error(e.message || "创建失败")
    } finally {
      setSaving(false)
    }
  }

  async function toggle(item: Redirect) {
    try {
      await api(`/admin/redirects/${item.id}`, { method: "PUT", json: { ...item, enabled: !item.enabled } })
      load()
    } catch (e: any) {
      toast.error(e.message || "更新失败")
    }
  }

  async function remove(item: Redirect) {
    if (!confirm(`删除跳转 ${item.from} → ${item.to}？`)) return
    try {
      await api(`/admin/redirects/${item.id}`, { method: "DELETE" })
      toast.success("规则已删除")
      load()
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  if (!items) return <Spinner />

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="text-sm font-medium">URL 跳转规则</div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          将站内旧路径或短链指向新地址，支持站内路径与外部 http(s) 链接。系统路由与 API 路径保留不可占用。
        </p>
        <form onSubmit={submit} className="mt-4 grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_90px_auto]">
          <div className="space-y-1">
            <Label className="text-xs">源路径</Label>
            <Input placeholder="/old-path" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">目标地址</Label>
            <Input placeholder="/new-path 或 https://example.com" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">状态码</Label>
            <select
              value={form.code}
              onChange={(e) => setForm({ ...form, code: Number(e.target.value) })}
              className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
            >
              <option value={301}>301</option>
              <option value={302}>302</option>
              <option value={307}>307</option>
              <option value={308}>308</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button type="submit" size="sm" disabled={saving}>
              <Plus className="size-3.5" /> 新增
            </Button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-medium">
          <Link2 className="size-4" /> 已有规则
          <span className="ml-auto text-xs font-normal text-muted-foreground">{items.length} 条</span>
        </div>
        <div className="divide-y divide-border">
          {items.length === 0 && <p className="px-4 py-6 text-center text-xs text-muted-foreground">暂无跳转规则。</p>}
          {items.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <button
                type="button"
                onClick={() => toggle(item)}
                className={`rounded-full px-2 py-0.5 text-[11px] ${item.enabled ? "bg-emerald-500/10 text-emerald-600" : "bg-secondary text-muted-foreground"}`}
              >
                {item.enabled ? "启用" : "停用"}
              </button>
              <span className="font-mono text-[12.5px]">{item.from}</span>
              <ArrowRight className="size-3.5 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-muted-foreground">{item.to}</span>
              <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{item.code}</span>
              <span className="w-16 text-right text-xs tabular-nums text-muted-foreground">{item.hits} 次</span>
              <button type="button" onClick={() => remove(item)} className="text-muted-foreground transition-colors hover:text-destructive">
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}