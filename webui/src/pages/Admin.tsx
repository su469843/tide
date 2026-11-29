import { useCallback, useEffect, useRef, useState } from "react"
import { Link, Navigate, useSearchParams } from "react-router-dom"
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
  Smile,
  Tags,
  KeyRound,
  Palette,
  Images,
  ExternalLink,
} from "lucide-react"
import { api } from "@/lib/api"
import type { AuditLog, Category, EmojiItem, EmojiPack, Paged, Post, Report, Tag, Topic, User } from "@/lib/types"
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
import { useToast } from "@/components/Toast"
import { clearEmojiCache } from "@/lib/emoji"
import { ThemeSection } from "@/pages/admin/ThemeSection"
import { ThemeLibrary } from "@/pages/admin/ThemeLibrary"
import { MediaSection } from "@/pages/admin/MediaSection"
import { SYSTEM_NAME, SYSTEM_OFFICIAL_LABEL, SYSTEM_OFFICIAL_URL, SYSTEM_REPO_LABEL, SYSTEM_REPO_URL } from "@/lib/site-meta"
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

type Section =
  | "overview"
  | "theme"
  | "theme-settings"
  | "media"
  | "content"
  | "categories"
  | "tags"
  | "emojis"
  | "members"
  | "reports"
  | "audit"
  | "settings"

const sections: { key: Section; label: string; desc: string; icon: typeof Users }[] = [
  { key: "overview", label: "概览", desc: "站点运行与内容概况", icon: LayoutDashboard },
  { key: "theme", label: "主题管理", desc: "浏览当前启用的前台主题", icon: Palette },
  { key: "theme-settings", label: "主题设置", desc: "配置当前主题的品牌、悬浮菜单、配图与暗色动画", icon: Palette },
  { key: "media", label: "媒体库", desc: "筛选图片并清理未关联文件", icon: Images },
  { key: "content", label: "内容管理", desc: "主题与回复的检索、置顶、锁定和删除", icon: FileText },
  { key: "categories", label: "版块管理", desc: "组织结构、名称与排序", icon: FolderTree },
  { key: "tags", label: "标签管理", desc: "整理主题标签与聚合入口", icon: Tags },
  { key: "emojis", label: "表情管理", desc: "回复可用的表情包与图片", icon: Smile },
  { key: "members", label: "成员管理", desc: "角色与账号状态", icon: Users },
  { key: "reports", label: "举报处理", desc: "处理用户举报", icon: Flag },
  { key: "audit", label: "操作审计", desc: "管理员操作日志", icon: ScrollText },
  { key: "settings", label: "系统设置", desc: "站点信息、注册策略与默认头像", icon: SettingsIcon },
]

const sectionGroups: { label: string; keys: Section[] }[] = [
  { label: "运营", keys: ["overview", "theme", "media", "content", "categories", "tags", "emojis"] },
  { label: "社区", keys: ["members", "reports"] },
  { label: "系统", keys: ["audit", "settings"] },
]

export function AdminPage() {
  const { user } = useApp()
  const toast = useToast()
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
  }

  if (!user) return <Navigate to={`/login?next=${encodeURIComponent("/admin")}`} replace />
  if (user.role !== "admin") return <Navigate to="/" replace />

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
      toast.success(editingId ? "版块已更新" : "版块已创建")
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
      toast.success("版块已删除")
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  async function updateUser(u: User, patch: { role?: string; status?: string }) {
    try {
      await api(`/admin/users/${u.id}`, { method: "PUT", json: patch })
      await loadAll()
      toast.success("成员信息已更新")
    } catch (e: any) {
      toast.error(e.message || "操作失败")
    }
  }

  async function moderateTopic(t: Topic, patch: { pinned?: boolean; locked?: boolean }) {
    try {
      const updated = await api<Topic>(`/admin/topics/${t.id}`, { method: "PUT", json: patch })
      setTopics((prev) => prev.map((x) => (x.id === t.id ? { ...x, ...updated } : x)))
      toast.success("主题状态已更新")
    } catch (e: any) {
      toast.error(e.message || "操作失败")
    }
  }

  async function removeTopic(t: Topic) {
    if (!window.confirm(`确定删除主题「${t.title}」吗？`)) return
    try {
      await api(`/admin/topics/${t.id}`, { method: "DELETE" })
      setTopics((prev) => prev.filter((x) => x.id !== t.id))
      toast.success("主题已删除")
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault()
    try {
      await api("/admin/settings", { method: "PUT", json: settings })
      toast.success("系统设置已保存")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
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
            <nav className="space-y-4">
              {sectionGroups.map((g) => (
                <div key={g.label}>
                  <p className="px-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{g.label}</p>
                  <div className="mt-1.5 space-y-0.5">
                    {g.keys.map((key) => {
                      const item = sections.find((x) => x.key === key)!
                      return (
                        <button
                          key={item.key}
                          onClick={() => go(item.key)}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                            section === item.key
                              ? "bg-secondary font-medium text-foreground"
                              : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                          )}
                        >
                          <item.icon className="size-4" />
                          {item.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="mb-6">
            <h1 className="text-[24px] font-semibold tracking-tight">{current.label}</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">{current.desc}</p>
          </header>

          {loading ? (
            <Spinner />
          ) : section === "overview" ? (
            <Overview stats={stats} settings={settings} onGo={go} />
          ) : section === "theme" ? (
            <ThemeLibrary onOpen={() => go("theme-settings")} />
          ) : section === "theme-settings" ? (
            <ThemeSection onBack={() => go("theme")} />
          ) : section === "media" ? (
            <MediaSection />
          ) : section === "content" ? (
            <ContentSection topics={topics} onRemove={removeTopic} onModerate={moderateTopic} />
          ) : section === "categories" ? (
            <CategorySection cats={cats} onCreate={openCreate} onEdit={openEdit} onRemove={removeCategory} />
          ) : section === "tags" ? (
            <TagsSection />
          ) : section === "emojis" ? (
            <EmojiSection />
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
          <nav className="flex-1 space-y-4 overflow-y-auto p-2">
            {sectionGroups.map((g) => (
              <div key={g.label}>
                <p className="px-3 py-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{g.label}</p>
                <div className="space-y-0.5">
                  {g.keys.map((key) => {
                    const item = sections.find((x) => x.key === key)!
                    return (
                      <button
                        key={item.key}
                        onClick={() => go(item.key)}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                          section === item.key
                            ? "bg-secondary font-medium text-foreground"
                            : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                        )}
                      >
                        <item.icon className="size-4" />
                        {item.label}
                      </button>
                    )
                  })}
                </div>
              </div>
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
  const toast = useToast()
  const [tab, setTab] = useState<"topics" | "posts">("topics")
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (tab !== "posts") return
    let alive = true
    setLoading(true)
    api<Paged<Post>>("/admin/posts?size=50")
      .then((d) => alive && setPosts(d.items || []))
      .catch(() => alive && setPosts([]))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [tab])

  async function removePost(p: Post) {
    if (!window.confirm("确定删除这条回复吗？")) return
    try {
      await api(`/admin/posts/${p.id}`, { method: "DELETE" })
      setPosts((prev) => prev.filter((x) => x.id !== p.id))
      toast.success("回复已删除")
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-1.5">
        {[
          { key: "topics" as const, label: "主题" },
          { key: "posts" as const, label: "回复" },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
              tab === t.key ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "topics" ? (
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
      ) : loading ? (
        <Spinner />
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border">
          {posts.map((p) => (
            <div key={p.id} className="flex items-start gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="line-clamp-3 whitespace-pre-wrap text-[13px] leading-relaxed">{p.rawBody}</p>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  <span>{displayName(p.user)}</span>
                  <span>·</span>
                  <Link to={`/t/${p.topicId}#p${p.id}`} className="hover:text-foreground hover:underline">
                    主题 #{p.topicId} · {p.floor} 楼
                  </Link>
                  <span>·</span>
                  <span>{timeAgo(p.createdAt)}</span>
                </p>
              </div>
              <button
                onClick={() => removePost(p)}
                className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
                aria-label="删除回复"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
          {posts.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">暂无回复</p>}
        </div>
      )}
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

function TagsSection() {
  const toast = useToast()
  const [items, setItems] = useState<Tag[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState("")

  const load = useCallback(() => {
    setLoading(true)
    api<{ items: Tag[] }>("/admin/tags")
      .then((d) => setItems(d.items || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function save(t: Tag) {
    try {
      await api(`/admin/tags/${t.id}`, { method: "PUT", json: { name: draft } })
      setItems((prev) => prev.map((x) => (x.id === t.id ? { ...x, name: draft } : x)))
      setEditing(null)
      toast.success("标签已更新")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    }
  }

  async function remove(t: Tag) {
    if (!window.confirm(`确定删除标签「${t.name}」吗？主题将保留，但不再关联该标签。`)) return
    try {
      await api(`/admin/tags/${t.id}`, { method: "DELETE" })
      setItems((prev) => prev.filter((x) => x.id !== t.id))
      toast.success("标签已删除")
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  if (loading) return <Spinner />
  if (items.length === 0) return <p className="py-12 text-center text-sm text-muted-foreground">还没有标签</p>

  return (
    <div className="divide-y divide-border rounded-xl border border-border">
      {items.map((t) => (
        <div key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            {editing === t.id ? (
              <Input value={draft} onChange={(e) => setDraft(e.target.value)} className="h-8 max-w-[220px] text-[13px]" maxLength={20} />
            ) : (
              <p className="flex flex-wrap items-baseline gap-2 text-sm">
                <span className="font-medium">#{t.name}</span>
                <span className="font-mono text-[11px] text-muted-foreground">{t.slug}</span>
              </p>
            )}
          </div>
          <span className="text-xs tabular-nums text-muted-foreground">{t.topicCount || 0} 主题</span>
          {editing === t.id ? (
            <div className="flex gap-1.5">
              <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2 text-[13px]" onClick={() => setEditing(null)}>
                取消
              </Button>
              <Button size="sm" className="h-8 rounded-lg px-3 text-[13px]" onClick={() => save(t)} disabled={!draft.trim()}>
                保存
              </Button>
            </div>
          ) : (
            <div className="flex items-center">
              <Button
                size="sm"
                variant="ghost"
                className="h-8 rounded-lg px-2 text-[13px]"
                onClick={() => {
                  setEditing(t.id)
                  setDraft(t.name)
                }}
              >
                <Pencil className="size-3.5" /> 重命名
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 rounded-lg px-2 text-[13px] text-muted-foreground hover:text-destructive"
                onClick={() => remove(t)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function EmojiSection() {
  const toast = useToast()
  const [packs, setPacks] = useState<EmojiPack[]>([])
  const [loading, setLoading] = useState(true)
  const [packOpen, setPackOpen] = useState(false)
  const [packForm, setPackForm] = useState({ id: 0, slug: "", name: "", position: 0 })
  const [itemOpen, setItemOpen] = useState(false)
  const [itemForm, setItemForm] = useState({ id: 0, packId: 0, name: "", code: "", src: "", position: 0 })
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    api<{ packs: EmojiPack[] }>("/admin/emoji")
      .then((d) => setPacks(d.packs || []))
      .catch(() => setPacks([]))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  function openPack(p?: EmojiPack) {
    setPackForm(p ? { id: p.id, slug: p.slug, name: p.name, position: p.position } : { id: 0, slug: "", name: "", position: packs.length + 1 })
    setPackOpen(true)
  }

  function openItem(packId: number, item?: EmojiItem) {
    setItemForm(
      item
        ? { id: item.id, packId: item.packId, name: item.name, code: item.code, src: item.src, position: item.position }
        : { id: 0, packId, name: "", code: "", src: "", position: 0 },
    )
    setItemOpen(true)
  }

  async function savePack(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      if (packForm.id) {
        await api(`/admin/emoji/packs/${packForm.id}`, { method: "PUT", json: { name: packForm.name, position: packForm.position } })
      } else {
        await api("/admin/emoji/packs", { method: "POST", json: packForm })
      }
      setPackOpen(false)
      clearEmojiCache()
      load()
      toast.success(packForm.id ? "表情包已更新" : "表情包已创建")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function saveItem(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      if (itemForm.id) {
        await api(`/admin/emoji/items/${itemForm.id}`, {
          method: "PUT",
          json: { name: itemForm.name, src: itemForm.src, position: itemForm.position },
        })
      } else {
        await api("/admin/emoji/items", { method: "POST", json: itemForm })
      }
      setItemOpen(false)
      clearEmojiCache()
      load()
      toast.success(itemForm.id ? "表情已更新" : "表情已添加")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function togglePack(p: EmojiPack) {
    try {
      await api(`/admin/emoji/packs/${p.id}`, { method: "PUT", json: { enabled: !p.enabled } })
      setPacks((prev) => prev.map((x) => (x.id === p.id ? { ...x, enabled: !x.enabled } : x)))
      clearEmojiCache()
      toast.success(p.enabled ? "表情包已停用" : "表情包已启用")
    } catch (e: any) {
      toast.error(e.message || "操作失败")
    }
  }

  async function toggleItem(item: EmojiItem) {
    try {
      await api(`/admin/emoji/items/${item.id}`, { method: "PUT", json: { enabled: !item.enabled } })
      setPacks((prev) =>
        prev.map((p) => ({
          ...p,
          items: (p.items || []).map((x) => (x.id === item.id ? { ...x, enabled: !x.enabled } : x)),
        })),
      )
      clearEmojiCache()
      toast.success(item.enabled ? "表情已停用" : "表情已启用")
    } catch (e: any) {
      toast.error(e.message || "操作失败")
    }
  }

  async function removePack(p: EmojiPack) {
    if (!window.confirm(`确定删除表情包「${p.name}」及其全部表情吗？`)) return
    try {
      await api(`/admin/emoji/packs/${p.id}`, { method: "DELETE" })
      clearEmojiCache()
      load()
      toast.success("表情包已删除")
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  async function removeItem(item: EmojiItem) {
    if (!window.confirm(`确定删除表情「${item.name}」吗？`)) return
    try {
      await api(`/admin/emoji/items/${item.id}`, { method: "DELETE" })
      clearEmojiCache()
      load()
      toast.success("表情已删除")
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  if (loading) return <Spinner />

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">表情包会出现在主题与回复的表情选择器中，停用后立即从选择器隐藏。</p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="h-9 rounded-lg px-3 text-[13px]" onClick={() => openPack()}>
            <Plus className="size-3.5" /> 表情包
          </Button>
          <Button
            size="sm"
            className="h-9 rounded-lg px-3 text-[13px]"
            disabled={packs.length === 0}
            onClick={() => openItem(packs[0]?.id || 0)}
          >
            <Plus className="size-3.5" /> 添加表情
          </Button>
        </div>
      </div>

      {packs.map((p) => (
        <section key={p.id} className="overflow-hidden rounded-xl border border-border">
          <div className="flex flex-wrap items-center gap-2 border-b border-border bg-secondary/30 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {p.name}
                <span className="font-mono text-[11px] font-normal text-muted-foreground">{p.slug}</span>
                <span className="text-[11px] font-normal text-muted-foreground">{p.items?.length || 0} 个</span>
                {!p.enabled && <Badge variant="outline" className="rounded-md font-normal">已停用</Badge>}
              </p>
            </div>
            <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2 text-[13px]" onClick={() => openItem(p.id)}>
              <Plus className="size-3.5" /> 表情
            </Button>
            <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2 text-[13px]" onClick={() => openPack(p)}>
              <Pencil className="size-3.5" /> 编辑
            </Button>
            <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2 text-[13px]" onClick={() => togglePack(p)}>
              {p.enabled ? "停用" : "启用"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 rounded-lg px-2 text-[13px] text-muted-foreground hover:text-destructive"
              onClick={() => removePack(p)}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
          <div className="grid grid-cols-5 gap-1 p-2 sm:grid-cols-8 md:grid-cols-10">
            {(p.items || []).map((it) => (
              <div key={it.id} className="group relative">
                <button
                  type="button"
                  onClick={() => openItem(p.id, it)}
                  title={`${it.name} ${it.code}`}
                  className={cn(
                    "flex w-full flex-col items-center gap-1 rounded-lg p-2 transition-colors hover:bg-secondary",
                    !it.enabled && "opacity-40",
                  )}
                >
                  <img src={it.src} alt={it.name} className="size-8 object-contain" loading="lazy" />
                  <span className="w-full truncate text-center text-[10px] text-muted-foreground">{it.name}</span>
                </button>
                <div className="absolute right-0.5 top-0.5 flex gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => toggleItem(it)}
                    className="grid size-5 place-items-center rounded bg-background/90 text-[10px] text-muted-foreground hover:text-foreground"
                    title={it.enabled ? "停用" : "启用"}
                  >
                    {it.enabled ? "●" : "○"}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(it)}
                    className="grid size-5 place-items-center rounded bg-background/90 text-muted-foreground hover:text-destructive"
                    title="删除"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
            {(p.items || []).length === 0 && (
              <p className="col-span-full py-8 text-center text-sm text-muted-foreground">这个表情包还没有表情</p>
            )}
          </div>
        </section>
      ))}
      {packs.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">还没有表情包</p>}

      <Dialog open={packOpen} onOpenChange={setPackOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>{packForm.id ? "编辑表情包" : "新建表情包"}</DialogTitle>
            <DialogDescription>标识用于生成表情代码，创建后不可修改。</DialogDescription>
          </DialogHeader>
          <form onSubmit={savePack} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="packName">名称</Label>
              <Input id="packName" value={packForm.name} onChange={(e) => setPackForm({ ...packForm, name: e.target.value })} required />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="packSlug">标识</Label>
                <Input
                  id="packSlug"
                  value={packForm.slug}
                  onChange={(e) => setPackForm({ ...packForm, slug: e.target.value })}
                  placeholder="custom"
                  disabled={!!packForm.id}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="packPos">排序</Label>
                <Input
                  id="packPos"
                  type="number"
                  value={packForm.position}
                  onChange={(e) => setPackForm({ ...packForm, position: Number(e.target.value) })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setPackOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "保存中…" : "保存"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={itemOpen} onOpenChange={setItemOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{itemForm.id ? "编辑表情" : "添加表情"}</DialogTitle>
            <DialogDescription>图片地址支持站内路径或 http(s) 链接。</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveItem} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="itemPack">表情包</Label>
              <select
                id="itemPack"
                value={itemForm.packId}
                onChange={(e) => setItemForm({ ...itemForm, packId: Number(e.target.value) })}
                disabled={!!itemForm.id}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="itemName">名称</Label>
                <Input id="itemName" value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="itemPos">排序</Label>
                <Input
                  id="itemPos"
                  type="number"
                  value={itemForm.position}
                  onChange={(e) => setItemForm({ ...itemForm, position: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="itemSrc">图片地址</Label>
              <Input
                id="itemSrc"
                value={itemForm.src}
                onChange={(e) => setItemForm({ ...itemForm, src: e.target.value })}
                placeholder="/emoji/paopao/xxx.png"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="itemCode">表情代码</Label>
              <Input
                id="itemCode"
                value={itemForm.code}
                onChange={(e) => setItemForm({ ...itemForm, code: e.target.value })}
                placeholder="留空自动生成"
                disabled={!!itemForm.id}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setItemOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "保存中…" : "保存"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function MembersSection({ users, me, onUpdate }: { users: User[]; me: User; onUpdate: (u: User, p: { role?: string; status?: string }) => void }) {
  const toast = useToast()
  const [resetUser, setResetUser] = useState<User | null>(null)
  const [password, setPassword] = useState("")
  const [saving, setSaving] = useState(false)

  async function resetPassword(e: React.FormEvent) {
    e.preventDefault()
    if (!resetUser) return
    setSaving(true)
    try {
      await api(`/admin/users/${resetUser.id}/password`, { method: "POST", json: { password } })
      setResetUser(null)
      setPassword("")
      toast.success(`已重置 ${displayName(resetUser)} 的密码`)
    } catch (e: any) {
      toast.error(e.message || "重置失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="hidden items-center gap-3 border-b border-border pb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground md:flex">
        <span className="flex-1">成员</span>
        <span className="w-24">角色</span>
        <span className="w-20">状态</span>
        <span className="w-24">加入时间</span>
        <span className="w-28 text-right">操作</span>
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
            <div className="flex w-28 items-center justify-end gap-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                aria-label={`重置 ${displayName(u)} 的密码`}
                onClick={() => {
                  setPassword("")
                  setResetUser(u)
                }}
              >
                <KeyRound className="size-3.5" />
              </Button>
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

      <Dialog open={!!resetUser} onOpenChange={(v) => !v && setResetUser(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>重置密码</DialogTitle>
            <DialogDescription>
              为 {resetUser ? displayName(resetUser) : ""} 设置新密码，重置后该用户的现有登录会话会失效。
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={resetPassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="resetPassword">新密码</Label>
              <Input
                id="resetPassword"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="至少 8 位"
                autoComplete="new-password"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setResetUser(null)}>
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "重置中…" : "确认重置"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ReportsSection() {
  const toast = useToast()
  const [status, setStatus] = useState("open")
  const [items, setItems] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)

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
    try {
      await api(`/admin/reports/${id}`, { method: "PUT", json: { status: next } })
      setItems((prev) => prev.filter((x) => x.id !== id))
      toast.success(next === "resolved" ? "已标记为已处理" : "已忽略该举报")
    } catch (e: any) {
      toast.error(e.message || "操作失败")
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
  const { site } = useApp()
  const toast = useToast()
  const [tab, setTab] = useState<"basic" | "account" | "system">("basic")
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const avatarFileRef = useRef<HTMLInputElement>(null)

  async function uploadDefaultAvatar(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件")
      return
    }
    if (file.size > 6 * 1024 * 1024) {
      toast.error("头像不能超过 6MB")
      return
    }
    setUploadingAvatar(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/uploads", { method: "POST", body: fd, credentials: "same-origin" })
      const payload = await res.json().catch(() => null)
      if (!res.ok || payload?.ok === false) throw new Error(payload?.error || "头像上传失败")
      setSettings({ ...settings, avatarCustom: payload.data.url })
      toast.success("默认头像已上传，保存设置后生效")
    } catch (e: any) {
      toast.error(e?.message || "头像上传失败")
    } finally {
      setUploadingAvatar(false)
      if (avatarFileRef.current) avatarFileRef.current.value = ""
    }
  }
  const tabs = [
    { key: "basic" as const, label: "站点信息" },
    { key: "account" as const, label: "注册与头像" },
    { key: "system" as const, label: "系统信息" },
  ]

  return (
    <div className="max-w-xl">
      <div className="mb-5 flex items-center gap-1.5 border-b border-border pb-3">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
              tab === t.key ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "system" ? (
        <div className="divide-y divide-border rounded-xl border border-border text-[13px]">
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="text-muted-foreground">系统名称</span>
            <span className="font-medium">{SYSTEM_NAME}</span>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="text-muted-foreground">系统版本</span>
            <span className="font-mono">{site?.version || "—"}</span>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="text-muted-foreground">官方地址</span>
            <a
              href={SYSTEM_OFFICIAL_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-foreground transition-colors hover:underline"
            >
              {SYSTEM_OFFICIAL_LABEL} <ExternalLink className="size-3" />
            </a>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="text-muted-foreground">开源地址</span>
            <a
              href={SYSTEM_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-foreground transition-colors hover:underline"
            >
              {SYSTEM_REPO_LABEL} <ExternalLink className="size-3" />
            </a>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="text-muted-foreground">部署方式</span>
            <span>单二进制 · 内嵌前端</span>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="text-muted-foreground">数据库</span>
            <span>SQLite / MySQL / PostgreSQL</span>
          </div>
          <div className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            系统级配置集中在此处管理；版块、表情、成员、举报等内容运营能力位于对应独立模块中。
          </div>
        </div>
      ) : (
        <form onSubmit={onSave} className="space-y-6">
          {tab === "basic" ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="siteName">站点名称</Label>
                <Input id="siteName" value={settings.name} onChange={(e) => setSettings({ ...settings, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tagline">站点标语</Label>
                <Input id="tagline" value={settings.tagline} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} />
              </div>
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
            </>
          ) : (
            <>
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
                  <Label htmlFor="avatarCustom">自定义默认头像</Label>
                  <div className="flex items-center gap-3">
                    {settings.avatarCustom ? (
                      <img
                        src={settings.avatarCustom}
                        alt=""
                        className="size-11 rounded-full border border-border object-cover"
                      />
                    ) : (
                      <div className="size-11 rounded-full border border-dashed border-border" />
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => avatarFileRef.current?.click()}
                      disabled={uploadingAvatar}
                    >
                      {uploadingAvatar ? "上传中…" : "上传图片"}
                    </Button>
                    <input
                      ref={avatarFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) uploadDefaultAvatar(file)
                      }}
                    />
                  </div>
                  <Input
                    id="avatarCustom"
                    value={settings.avatarCustom}
                    onChange={(e) => setSettings({ ...settings, avatarCustom: e.target.value })}
                    placeholder="https://example.com/avatar.png"
                  />
                  <p className="text-xs text-muted-foreground">上传图片会自动填充地址，也可直接使用外链；支持站内 /uploads/ 与 /avatars/ 路径。</p>
                </div>
              )}
              {settings.avatarMode === "qq" && (
                <p className="rounded-lg border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
                  注册页会显示 QQ 号选填项；未填写 QQ 号的新用户将获得随机卡通头像。
                </p>
              )}
            </>
          )}
          <Button type="submit" className="h-9 rounded-lg px-4 text-[13px]">
            保存设置
          </Button>
        </form>
      )}
    </div>
  )
}
