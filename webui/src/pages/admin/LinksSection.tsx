import { useEffect, useState } from "react"
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useToast } from "@/components/Toast"
import { useApp } from "@/context/AppContext"

type FriendLink = {
  id: number
  name: string
  url: string
  description: string
  position: number
  enabled: boolean
}

const empty: Omit<FriendLink, "id"> = { name: "", url: "", description: "", position: 0, enabled: true }

export function LinksSection() {
  const toast = useToast()
  const { refreshSite } = useApp()
  const [items, setItems] = useState<FriendLink[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<FriendLink | null>(null)
  const [form, setForm] = useState(empty)
  const [saving, setSaving] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const data = await api<{ items: FriendLink[] }>("/admin/links")
      setItems(data.items || [])
    } catch (e: any) {
      toast.error(e.message || "加载失败")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  function create() {
    setEditing(null)
    setForm({ ...empty, position: items.length + 1 })
    setOpen(true)
  }

  function edit(link: FriendLink) {
    setEditing(link)
    setForm({ name: link.name, url: link.url, description: link.description, position: link.position, enabled: link.enabled })
    setOpen(true)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      if (editing) await api(`/admin/links/${editing.id}`, { method: "PUT", json: form })
      else await api("/admin/links", { method: "POST", json: form })
      setOpen(false)
      await load()
      refreshSite()
      toast.success(editing ? "友链已更新" : "友链已添加")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function remove(link: FriendLink) {
    if (!window.confirm(`确定删除友链「${link.name}」吗？`)) return
    try {
      await api(`/admin/links/${link.id}`, { method: "DELETE" })
      await load()
      refreshSite()
      toast.success("友链已删除")
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">友情链接</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">展示在首页页脚的轻量友链，最多展示 24 条。</p>
        </div>
        <Button onClick={create} className="h-9 rounded-lg px-3 text-[13px]">
          <Plus className="size-3.5" /> 添加友链
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border">
        {loading ? (
          <p className="py-10 text-center text-sm text-muted-foreground">加载中…</p>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">还没有友情链接</p>
        ) : (
          items.map((link) => (
            <div key={link.id} className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 last:border-b-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium">{link.name}</span>
                  {!link.enabled && <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">已隐藏</span>}
                </div>
                <a href={link.url} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate font-mono text-[11px] text-muted-foreground hover:text-foreground">
                  <ExternalLink className="size-3 shrink-0" /> {link.url}
                </a>
                {link.description && <p className="mt-0.5 truncate text-xs text-muted-foreground">{link.description}</p>}
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => edit(link)} aria-label="编辑友链" className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
                  <Pencil className="size-4" />
                </button>
                <button onClick={() => remove(link)} aria-label="删除友链" className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-destructive">
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "编辑友链" : "添加友链"}</DialogTitle>
            <DialogDescription>链接会显示在首页页脚，建议填写简短名称。</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="linkName">名称</Label>
                <Input id="linkName" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={40} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="linkPosition">排序</Label>
                <Input id="linkPosition" type="number" value={form.position} onChange={(e) => setForm({ ...form, position: Number(e.target.value) })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="linkUrl">地址</Label>
              <Input id="linkUrl" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://example.com" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="linkDesc">描述</Label>
              <Textarea id="linkDesc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} maxLength={120} />
            </div>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border p-3">
              <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} className="size-4 rounded border-border accent-[var(--primary)]" />
              <span className="text-sm">在页脚展示</span>
            </label>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>取消</Button>
              <Button type="submit" disabled={saving}>{saving ? "保存中…" : "保存"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
