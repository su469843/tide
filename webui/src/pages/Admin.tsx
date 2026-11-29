import { useCallback, useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  Plus,
  Trash2,
  Pencil,
  Shield,
  Users,
  FileText,
  MessageSquare,
  LayoutGrid,
  Menu,
  X,
  LayoutDashboard,
  FolderTree,
  Settings as SettingsIcon,
  Lock,
  Pin,
  Home,
  Flag,
  ScrollText,
} from "lucide-react"
import { api } from "@/lib/api"
import type { AuditLog, Category, Paged, Report, Topic, User } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Spinner } from "@/components/Spinner"
import { UserAvatar } from "@/components/UserAvatar"
import { displayName, numberShort, timeAgo } from "@/lib/format"
import { cn } from "@/lib/utils"

const COLORS = ["sky", "violet", "emerald", "amber", "rose", "cyan"]

interface Stats {
  users: number
  topics: number
  posts: number
  categories: number
  activeUsers7d: number
}

const emptyForm = { name: "", slug: "", description: "", color: "cyan", position: 0 }

type Section = "overview" | "content" | "categories" | "members" | "reports" | "audit" | "settings"

const sections: { key: Section; label: string; desc: string; icon: typeof Users }[] = [
  { key: "overview", label: "概览", desc: "站点运行与内容概况", icon: LayoutDashboard },
  { key: "content", label: "内容", desc: "最近发布的主题", icon: FileText },
  { key: "categories", label: "版块", desc: "组织结构与排序", icon: FolderTree },
  { key: "members", label: "成员", desc: "角色与账号状态", icon: Users },
  { key: "reports", label: "举报", desc: "处理用户举报", icon: Flag },
  { key: "audit", label: "审计", desc: "管理员操作日志", icon: ScrollText },
  { key: "settings", label: "设置", desc: "站点名称、头像、域名与注册策略", icon: SettingsIcon },
]

export function AdminPage() {
  const { user } = useApp()
  const [params, setParams] = useSearchParams()
  const rawTab = params.get("tab") as Section | null
  const section: Section = sections.some((s) => s.key === rawTab) ? (rawTab as Section) : "overview"

  const [stats, setStats] = useState<Stats | null>(null)
  const [cats, setCats] = useState<Category[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [topics, setTopics] = useState<Topic[]>([])
  const [settings, setSettings] = useState({
    name: "",
    tagline: "",
    domain: "",
    avatarMode: "cartoon",
    avatarCustom: "",
    registrationOpen: true,
  })
  const [loading, setLoading] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState({ ...emptyForm })
  const [formErr, setFormErr] = useState("")
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState("")

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [s, c, u, st] = await Promise.all([
        api<Stats>("/admin/stats"),
        api<{ items: Category[] }>("/categories"),
        api<{ items: User[] }>("/admin/users"),
        api<{
          name: string
          tagline: string
          domain: string
          avatarMode: string
          avatarCustom: string
          registrationOpen: boolean
        }>("/admin/settings"),
      ])
      setStats(s)
      setCats(c.items || [])
      setUsers(u.items || [])
      setSettings(st)
    } catch {
      /* ignore */
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user?.role === "admin") loadAll()
  }, [user, loadAll])

  useEffect(() => {
    if (user?.role !== "admin") return
    let alive = true
    api<Paged<Topic>>("/topics?sort=latest&page=1&size=20")
      .then((d) => alive && setTopics(d.items || []))
      .catch(() => alive && setTopics([]))
    return () => {
      alive = false
    }
  }, [user])

  function go(next: Section) {
    setParams(next === "overview" ? {} : { tab: next }, { replace: true })
    setDrawerOpen(false)
    setMsg("")
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-[420px] rounded-xl border border-border p-8 text-center">
        <Lock className="mx-auto size-8 text-muted-foreground" />
        <h1 className="mt-4 text-xl font-semibold">请先登录</h1>
        <p className="mt-1 text-sm text-muted-foreground">管理后台仅对已登录的管理员开放。</p>
        <Button asChild className="mt-6 h-9 rounded-lg px-4 text-[13px]">
          <Link to={`/login?next=${encodeURIComponent("/admin")}`}>去登录</Link>
        </Button>
      </div>
    )
  }
  if (user.role !== "admin") {
    return (
      <div className="mx-auto w-full max-w-[420px] rounded-xl border border-border p-8 text-center">
        <Shield className="mx-auto size-8 text-muted-foreground" />
        <h1 className="mt-4 text-xl font-semibold">需要管理员权限</h1>
        <p className="mt-1 text-sm text-muted-foreground">当前账号无权访问管理后台。</p>
        <Button asChild className="mt-6 h-9 rounded-lg px-4 text-[13px]" variant="outline">
          <Link to="/">返回首页</Link>
        </Button>
      </div>
    )
  }

  function openCreate() {
    setEditingId(null)
    setForm({ ...emptyForm, position: cats.length + 1 })
    setFormErr("")
    setDialogOpen(true)
  }
  function openEdit(c: Category) {
    setEditingId(c.id)
    setForm({ name: c.name, slug: c.slug, description: c.description, color: c.color || "cyan", position: c.position })
    setFormErr("")
    setDialogOpen(true)
  }

  async function saveCategory(e: React.FormEvent) {
    e.preventDefault()
    setFormErr("")
    setSaving(true)
    try {
      if (editingId) {
        await api(`/admin/categories/${editingId}`, { method: "PUT", json: form })
      } else {
        await api("/admin/categories", { method: "POST", json: form })
      }
      setDialogOpen(false)
      await loadAll()
    } catch (e: any) {
      setFormErr(e.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function removeCategory(c: Category) {
    if (!window.confirm(`确定删除版块「${c.name}」吗？`)) return
    try {
      await api(`/admin/categories/${c.id}`, { method: "DELETE" })
      await loadAll()
    } catch (e: any) {
      setMsg(e.message || "删除失败")
    }
  }

  async function updateUser(u: User, patch: { role?: string; status?: string }) {
    try {
      await api(`/admin/users/${u.id}`, { method: "PUT", json: patch })
      await loadAll()
    } catch (e: any) {
      setMsg(e.message || "操作失败")
    }
  }

  async function moderateTopic(t: Topic, patch: { pinned?: boolean; locked?: boolean }) {
    try {
      const updated = await api<Topic>(`/admin/topics/${t.id}`, { method: "PUT", json: patch })
      setTopics((prev) => prev.map((x) => (x.id === t.id ? { ...x, ...updated } : x)))
    } catch (e: any) {
      setMsg(e.message || "操作失败")
    }
  }

  async function removeTopic(t: Topic) {
    if (!window.confirm(`确定删除主题「${t.title}」吗？`)) return
    try {
      await api(`/admin/topics/${t.id}`, { method: "DELETE" })
      setTopics((prev) => prev.filter((x) => x.id !== t.id))
    } catch (e: any) {
      setMsg(e.message || "删除失败")
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault()
    setMsg("")
    try {
      await api("/admin/settings", { method: "PUT", json: settings })
      setMsg("设置已保存")
    } catch (e: any) {
      setMsg(e.message || "保存失败")
    }
  }

  const current = sections.find((s) => s.key === section)!

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center gap-2.5 px-4 sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2 size-9 rounded-lg lg:hidden"
            onClick={() => setDrawerOpen(true)}
            aria-label="打开管理菜单"
          >
            <Menu className="size-[18px]" />
          </Button>
          <span className="shrink-0 text-[13px] font-medium">管理后台</span>
          <span className="shrink-0 text-[13px] text-muted-foreground/50">/</span>
          <span className="truncate text-[13px] text-muted-foreground">{current.label}</span>
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <Button asChild variant="ghost" size="icon" className="size-9 rounded-lg" aria-label="打开前台">
              <Link to="/">
                <Home className="size-[17px]" />
              </Link>
            </Button>
            {user && <UserAvatar user={user} className="size-8" />}
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8 lg:grid lg:grid-cols-[184px_minmax(0,1fr)] lg:gap-12">
        <aside className="hidden lg:block">
          <div className="sticky top-[80px]">
            <p className="px-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">管理</p>
            <nav className="mt-2 space-y-0.5">
              {sections.map((s) => (
                <button
                  key={s.key}
                  onClick={() => go(s.key)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                    section === s.key
                      ? "bg-secondary font-medium text-foreground"
                      : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                  )}
                >
                  <s.icon className="size-4" />
                  {s.label}
                </button>
              ))}
            </nav>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="mb-6">
            <h1 className="text-[24px] font-semibold tracking-tight">{current.label}</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">{current.desc}</p>
          </header>

          {msg && (
            <p className="mb-4 rounded-lg border border-border bg-secondary px-3 py-2 text-[13px] text-foreground">{msg}</p>
          )}

          {loading ? (
            <Spinner />
          ) : section === "overview" ? (
            <Overview stats={stats} settings={settings} onGo={go} />
          ) : section === "content" ? (
            <ContentSection topics={topics} onRemove={removeTopic} onModerate={moderateTopic} />
          ) : section === "categories" ? (
            <CategorySection cats={cats} onCreate={openCreate} onEdit={openEdit} onRemove={removeCategory} />
          ) : section === "members" ? (
            <MembersSection users={users} me={user} onUpdate={updateUser} />
          ) : section === "reports" ? (
            <ReportsSection />
          ) : section === "audit" ? (
            <AuditSection />
          ) : (
            <SettingsSection settings={settings} setSettings={setSettings} onSave={saveSettings} />
          )}
        </div>
      </div>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent className="p-0">
          <div className="flex h-14 items-center justify-between border-b border-border px-4">
            <SheetTitle>管理后台</SheetTitle>
            <SheetDescription>站点管理导航</SheetDescription>
            <button
              onClick={() => setDrawerOpen(false)}
              className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              aria-label="关闭菜单"
            >
              <X className="size-4" />
            </button>
          </div>
          <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
            {sections.map((s) => (
              <button
                key={s.key}
                onClick={() => go(s.key)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                  section === s.key
                    ? "bg-secondary font-medium text-foreground"
                    : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                )}
              >
                <s.icon className="size-4" />
                {s.label}
              </button>
            ))}
          </nav>
          <div className="border-t border-border p-2">
            <Link
              to="/"
              aria-label="打开前台"
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <Home className="size-4" /> 打开前台
            </Link>
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[86dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "编辑版块" : "新建版块"}</DialogTitle>
            <DialogDescription>版块标识用于链接地址，创建后不可修改。</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveCategory} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="catName">名称</Label>
                <Input id="catName" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="catSlug">标识</Label>
                <Input
                  id="catSlug"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  placeholder="tech"
                  disabled={!!editingId}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="catDesc">描述</Label>
              <Textarea id="catDesc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="catColor">色彩</Label>
                <select
                  id="catColor"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  className="flex h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
                >
                  {COLORS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="catPos">排序</Label>
                <Input
                  id="catPos"
                  type="number"
                  value={form.position}
                  onChange={(e) => setForm({ ...form, position: Number(e.target.value) })}
                />
              </div>
            </div>
            {formErr && <p className="text-sm text-destructive">{formErr}</p>}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={saving} className="h-9 rounded-lg px-4 text-[13px]">
                {saving ? "保存中…" : "保存"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Overview({ stats, settings, onGo }: { stats: Stats | null; settings: { name: string; tagline: string; registrationOpen: boolean }; onGo: (s: Section) => void }) {
  const cards = [
    { label: "成员", value: stats?.users || 0, icon: Users },
    { label: "主题", value: stats?.topics || 0, icon: FileText },
    { label: "回复", value: stats?.posts || 0, icon: MessageSquare },
    { label: "版块", value: stats?.categories || 0, icon: LayoutGrid },
  ]
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-background p-4 sm:p-5">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <c.icon className="size-3.5" /> {c.label}
            </div>
            <p className="mt-2 text-[22px] font-semibold tabular-nums leading-none">{numberShort(c.value)}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border p-4 sm:p-5">
          <p className="text-[13px] font-medium">站点状态</p>
          <dl className="mt-3 space-y-2 text-[13px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">站点名称</dt>
              <dd className="truncate font-medium">{settings.name || "潮汐 Tide"}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">新用户注册</dt>
              <dd>
                <Badge variant={settings.registrationOpen ? "secondary" : "outline"} className="rounded-md px-1.5 py-0 text-[11px] font-normal">
                  {settings.registrationOpen ? "开放" : "关闭"}
                </Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">近 7 天活跃</dt>
              <dd className="font-medium tabular-nums">{numberShort(stats?.activeUsers7d || 0)}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-border p-4 sm:p-5">
          <p className="text-[13px] font-medium">快捷操作</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" className="h-9 rounded-lg px-3 text-[13px]" onClick={() => onGo("categories")}>
              <Plus className="size-3.5" /> 管理版块
            </Button>
            <Button variant="secondary" size="sm" className="h-9 rounded-lg px-3 text-[13px]" onClick={() => onGo("members")}>
              <Users className="size-3.5" /> 查看成员
            </Button>
            <Button variant="secondary" size="sm" className="h-9 rounded-lg px-3 text-[13px]" onClick={() => onGo("settings")}>
              <SettingsIcon className="size-3.5" /> 站点设置
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ContentSection({
  topics,
  onRemove,
  onModerate,
}: {
  topics: Topic[]
  onRemove: (t: Topic) => void
  onModerate: (t: Topic, patch: { pinned?: boolean; locked?: boolean }) => void
}) {
  return (
    <div>
      <div className="flex items-end justify-between gap-3 border-b border-border pb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
        <span>最近主题</span>
        <span>{topics.length} 条</span>
      </div>
      <div className="divide-y divide-border">
        {topics.map((t) => (
          <div key={t.id} className="flex items-start gap-3 py-3.5">
            <div className="min-w-0 flex-1">
              <Link to={`/t/${t.id}`} className="line-clamp-2 text-sm font-medium leading-snug hover:underline hover:underline-offset-4">
                {t.title}
              </Link>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                <span>{t.category?.name}</span>
                <span>·</span>
                <span>{displayName(t.user)}</span>
                <span>·</span>
                <span>{timeAgo(t.createdAt)}</span>
                <span>·</span>
                <span>{numberShort(t.replyCount)} 回复</span>
              </p>
            </div>
            <div className="flex shrink-0 items-center">
              <button
                onClick={() => onModerate(t, { pinned: !t.pinned })}
                className={cn(
                  "grid size-9 place-items-center rounded-lg transition-colors hover:bg-secondary",
                  t.pinned ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
                aria-label={t.pinned ? "取消置顶" : "置顶"}
              >
                <Pin className={cn("size-4", t.pinned && "fill-current")} />
              </button>
              <button
                onClick={() => onModerate(t, { locked: !t.locked })}
                className={cn(
                  "grid size-9 place-items-center rounded-lg transition-colors hover:bg-secondary",
                  t.locked ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
                aria-label={t.locked ? "解锁" : "锁定"}
              >
                <Lock className="size-4" />
              </button>
              <button
                onClick={() => onRemove(t)}
                className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
                aria-label="删除主题"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </div>
        ))}
        {topics.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">暂无主题</p>}
      </div>
    </div>
  )
}

function CategorySection({
  cats,
  onCreate,
  onEdit,
  onRemove,
}: {
  cats: Category[]
  onCreate: () => void
  onEdit: (c: Category) => void
  onRemove: (c: Category) => void
}) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[13px] text-muted-foreground">共 {cats.length} 个版块</p>
        <Button size="sm" className="h-9 rounded-lg px-3 text-[13px]" onClick={onCreate}>
          <Plus className="size-3.5" /> 新建版块
        </Button>
      </div>
      <div className="divide-y divide-border border-y border-border">
        {cats.map((c) => (
          <div key={c.id} className="flex items-start justify-between gap-3 py-4">
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-2">
                <span className="text-sm font-medium">{c.name}</span>
                <span className="text-xs text-muted-foreground">/{c.slug}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{c.topicCount} 主题</span>
              </p>
              {c.description && <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{c.description}</p>}
            </div>
            <div className="flex shrink-0 items-center">
              <button
                onClick={() => onEdit(c)}
                className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label="编辑版块"
              >
                <Pencil className="size-4" />
              </button>
              <button
                onClick={() => onRemove(c)}
                className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
                aria-label="删除版块"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </div>
        ))}
        {cats.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">还没有版块</p>}
      </div>
    </div>
  )
}

function MembersSection({ users, me, onUpdate }: { users: User[]; me: User; onUpdate: (u: User, p: { role?: string; status?: string }) => void }) {
  return (
    <div>
      <div className="hidden items-center gap-3 border-b border-border pb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground md:flex">
        <span className="flex-1">成员</span>
        <span className="w-24">角色</span>
        <span className="w-20">状态</span>
        <span className="w-24">加入时间</span>
        <span className="w-20 text-right">操作</span>
      </div>
      <div className="divide-y divide-border">
        {users.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center gap-3 py-3.5 md:flex-nowrap">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <UserAvatar user={u} className="size-8" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{displayName(u)}</p>
                <p className="text-xs text-muted-foreground">
                  UID {u.id}
                  {u.status !== "active" && " · 已禁用"}
                </p>
              </div>
            </div>
            <div className="w-24">
              <select
                value={u.role}
                onChange={(e) => onUpdate(u, { role: e.target.value })}
                disabled={u.id === me.id}
                className="h-8 w-full rounded-lg border border-input bg-background px-1.5 text-[13px] disabled:opacity-60"
              >
                <option value="member">成员</option>
                <option value="admin">管理员</option>
              </select>
            </div>
            <div className="hidden w-20 md:block">
              <span className="text-[13px] text-muted-foreground">{u.status === "active" ? "正常" : "禁用"}</span>
            </div>
            <div className="hidden w-24 text-xs text-muted-foreground md:block">
              {new Date(u.createdAt).toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" })}
            </div>
            <div className="w-20 text-right">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-lg px-2 text-[13px]"
                disabled={u.id === me.id}
                onClick={() => onUpdate(u, { status: u.status === "active" ? "banned" : "active" })}
              >
                {u.status === "active" ? "禁用" : "启用"}
              </Button>
            </div>
          </div>
        ))}
        {users.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">暂无成员</p>}
      </div>
    </div>
  )
}

function ReportsSection() {
  const [status, setStatus] = useState("open")
  const [items, setItems] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState("")

  const load = useCallback(() => {
    setLoading(true)
    api<Paged<Report>>(`/admin/reports?status=${status}&size=50`)
      .then((d) => setItems(d.items || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false))
  }, [status])

  useEffect(() => {
    load()
  }, [load])

  async function act(id: number, next: "resolved" | "dismissed") {
    setMsg("")
    try {
      await api(`/admin/reports/${id}`, { method: "PUT", json: { status: next } })
      setItems((prev) => prev.filter((x) => x.id !== id))
      setMsg(next === "resolved" ? "已标记为已处理" : "已忽略该举报")
    } catch (e: any) {
      setMsg(e.message || "操作失败")
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5">
        {[
          { key: "open", label: "待处理" },
          { key: "resolved", label: "已处理" },
          { key: "dismissed", label: "已忽略" },
          { key: "all", label: "全部" },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setStatus(t.key)}
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
              status === t.key ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {msg && <p className="rounded-lg border border-border bg-secondary px-3 py-2 text-[13px]">{msg}</p>}
      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">暂无举报</p>
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border">
          {items.map((r) => (
            <div key={r.id} className="flex flex-wrap items-start gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="text-[13px]">
                  <span className="font-medium">{displayName(r.reporter)}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    举报了 {r.targetType === "topic" ? "主题" : "回复"} #{r.targetId}
                  </span>
                </p>
                <p className="mt-1 text-sm">{r.reason}</p>
                <p className="mt-1 text-xs text-muted-foreground">{timeAgo(r.createdAt)}</p>
              </div>
              {r.status === "open" ? (
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" className="h-8 rounded-lg" onClick={() => act(r.id, "dismissed")}>
                    忽略
                  </Button>
                  <Button size="sm" className="h-8 rounded-lg" onClick={() => act(r.id, "resolved")}>
                    已处理
                  </Button>
                </div>
              ) : (
                <Badge variant="secondary" className="rounded-md font-normal">
                  {r.status === "resolved" ? "已处理" : "已忽略"}
                </Badge>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function AuditSection() {
  const [items, setItems] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api<{ items: AuditLog[] }>("/admin/audit?limit=100")
      .then((d) => setItems(d.items || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <Spinner />
  if (items.length === 0) return <p className="py-12 text-center text-sm text-muted-foreground">暂无审计记录</p>

  return (
    <div className="divide-y divide-border rounded-xl border border-border">
      {items.map((log) => (
        <div key={log.id} className="flex items-start gap-3 px-4 py-3">
          <span className="mt-0.5 font-mono text-[10px] tabular-nums text-muted-foreground/60">
            {new Date(log.createdAt).toLocaleString("zh-CN", { hour12: false })}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px]">
              <span className="font-medium">{displayName(log.actor)}</span>{" "}
              <span className="font-mono text-xs text-muted-foreground">{log.action}</span>{" "}
              <span className="text-muted-foreground">
                {log.targetType} #{log.targetId}
              </span>
            </p>
            {log.detail && <p className="mt-0.5 truncate text-xs text-muted-foreground">{log.detail}</p>}
          </div>
        </div>
      ))}
    </div>
  )
}

function SettingsSection({
  settings,
  setSettings,
  onSave,
}: {
  settings: {
    name: string
    tagline: string
    domain: string
    avatarMode: string
    avatarCustom: string
    registrationOpen: boolean
  }
  setSettings: (s: {
    name: string
    tagline: string
    domain: string
    avatarMode: string
    avatarCustom: string
    registrationOpen: boolean
  }) => void
  onSave: (e: React.FormEvent) => void
}) {
  return (
    <form onSubmit={onSave} className="max-w-xl space-y-6">
      <div className="space-y-2">
        <Label htmlFor="siteName">站点名称</Label>
        <Input id="siteName" value={settings.name} onChange={(e) => setSettings({ ...settings, name: e.target.value })} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="tagline">站点标语</Label>
        <Input id="tagline" value={settings.tagline} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="avatarMode">新用户默认头像</Label>
        <select
          id="avatarMode"
          value={settings.avatarMode}
          onChange={(e) => setSettings({ ...settings, avatarMode: e.target.value })}
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <option value="cartoon">随机卡通头像</option>
          <option value="custom">指定头像地址</option>
          <option value="gravatar">Gravatar 邮箱头像</option>
          <option value="qq">QQ 头像（注册时填写 QQ 号）</option>
        </select>
        <p className="text-xs text-muted-foreground">仅影响新注册用户；用户可在账号设置中随时更换头像。</p>
        {settings.avatarMode === "cartoon" && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {Array.from({ length: 12 }, (_, i) => (
              <img
                key={i}
                src={`/avatars/${String(i + 1).padStart(2, "0")}.svg`}
                alt=""
                className="size-8 rounded-full border border-border"
                loading="lazy"
              />
            ))}
          </div>
        )}
      </div>
      {settings.avatarMode === "custom" && (
        <div className="space-y-2">
          <Label htmlFor="avatarCustom">自定义头像地址</Label>
          <Input
            id="avatarCustom"
            value={settings.avatarCustom}
            onChange={(e) => setSettings({ ...settings, avatarCustom: e.target.value })}
            placeholder="https://example.com/avatar.png"
          />
        </div>
      )}
      {settings.avatarMode === "qq" && (
        <p className="rounded-lg border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
          注册页会显示 QQ 号选填项；未填写 QQ 号的新用户将获得随机卡通头像。
        </p>
      )}
      <div className="space-y-2">
        <Label htmlFor="domain">站点域名</Label>
        <Input
          id="domain"
          value={settings.domain}
          onChange={(e) => setSettings({ ...settings, domain: e.target.value })}
          placeholder="https://bbs.example.com"
        />
        <p className="text-xs text-muted-foreground">用于生成分享链接与邮件中的绝对地址，留空则使用当前访问域名。</p>
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3.5">
        <input
          type="checkbox"
          checked={settings.registrationOpen}
          onChange={(e) => setSettings({ ...settings, registrationOpen: e.target.checked })}
          className="mt-0.5 size-4 rounded border-border accent-[var(--primary)]"
        />
        <span>
          <span className="block text-sm font-medium">开放新用户注册</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">关闭后，注册入口将提示站点暂停接受新成员。</span>
        </span>
      </label>
      <Button type="submit" className="h-9 rounded-lg px-4 text-[13px]">
        保存设置
      </Button>
    </form>
  )
}
