import { useCallback, useEffect, useRef, useState } from "react"
import { Link, Navigate, useSearchParams } from "react-router-dom"
import {
  Plus,
  Trash2,
  Pencil,
  Shield,
  ShieldCheck,
  Zap,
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
  Unlock,
  ChevronDown,
  Palette,
  Images,
  ExternalLink,
  CalendarCheck,
  Puzzle,
  UserX,
  Coins,
  DatabaseBackup,
  Mail,
  Ban,
  Check,
  SlidersHorizontal,
  Search,
} from "lucide-react"
import { api } from "@/lib/api"
import type { AppCenterMeta, AuditLog, Category, EmojiItem, EmojiPack, Paged, Post, Report, Tag, Topic, UploadSettings, User, UserGroup } from "@/lib/types"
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
import { Pager } from "@/components/Pager"
import { CollapsibleSearch } from "@/components/CollapsibleSearch"
import { UserAvatar } from "@/components/UserAvatar"
import { displayName, numberShort, timeAgo } from "@/lib/format"
import { useToast } from "@/components/Toast"
import { clearEmojiCache } from "@/lib/emoji"
import { ThemeSection } from "@/pages/admin/ThemeSection"
import { ThemeLibrary } from "@/pages/admin/ThemeLibrary"
import { MediaSection } from "@/pages/admin/MediaSection"
import { SecuritySection } from "@/pages/admin/SecuritySection"
import { LinksSection } from "@/pages/admin/LinksSection"
import { CacheSection } from "@/pages/admin/CacheSection"
import { OperationsSection } from "@/pages/admin/OperationsSection"
import { UrlSection } from "@/pages/admin/UrlSection"
import { AppsSection } from "@/pages/admin/AppsSection"
import { SystemUpdate } from "@/pages/admin/SystemUpdate"
import { BackupSection } from "@/pages/admin/BackupSection"
import { MailLogSection } from "@/pages/admin/MailLogSection"
import { SYSTEM_NAME, SYSTEM_OFFICIAL_LABEL, SYSTEM_OFFICIAL_URL, SYSTEM_REPO_LABEL, SYSTEM_REPO_URL } from "@/lib/site-meta"
import { topicHashPath } from "@/lib/topic-link"
import { cn } from "@/lib/utils"

const COLORS = ["sky", "violet", "emerald", "amber", "rose", "cyan"]

const COLOR_LABELS: Record<string, string> = {
  sky: "天蓝",
  violet: "紫罗兰",
  emerald: "翡翠",
  amber: "琥珀",
  rose: "玫瑰",
  cyan: "青色",
}

const COLOR_DOTS: Record<string, string> = {
  sky: "bg-sky-500",
  violet: "bg-violet-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  cyan: "bg-cyan-500",
}

interface Stats {
  users: number
  topics: number
  posts: number
  categories: number
  activeUsers7d: number
}

const emptyForm = { name: "", slug: "", description: "", color: "cyan", icon: "", position: 0 }

const UPLOAD_TYPE_OPTIONS: { key: string; label: string }[] = [
  { key: "jpg", label: "JPG / JPEG" },
  { key: "png", label: "PNG" },
  { key: "gif", label: "GIF" },
  { key: "webp", label: "WebP" },
  { key: "pdf", label: "PDF" },
  { key: "txt", label: "TXT" },
  { key: "md", label: "Markdown" },
  { key: "zip", label: "ZIP" },
  { key: "mp3", label: "MP3" },
  { key: "m4a", label: "M4A" },
  { key: "mp4", label: "MP4" },
  { key: "webm", label: "WebM" },
  { key: "doc", label: "Word" },
  { key: "docx", label: "DOCX" },
  { key: "xls", label: "Excel" },
  { key: "xlsx", label: "XLSX" },
  { key: "ppt", label: "PPT" },
  { key: "pptx", label: "PPTX" },
]

type SMTPSettings = {
  enabled: boolean
  host: string
  port: number
  username: string
  password: string
  hasPassword: boolean
  from: string
  fromName: string
  encryption: string
}

type EmailAuthSettings = {
  registrationVerification: boolean
  passwordReset: boolean
}

const DEFAULT_EMAIL_AUTH_SETTINGS: EmailAuthSettings = {
  registrationVerification: false,
  passwordReset: false,
}

const DEFAULT_SMTP_SETTINGS: SMTPSettings = {
  enabled: false,
  host: "",
  port: 465,
  username: "",
  password: "",
  hasPassword: false,
  from: "",
  fromName: "Tide",
  encryption: "ssl",
}

const DEFAULT_UPLOAD_SETTINGS: UploadSettings = {
  global: { maxMb: 10, types: ["jpg", "png", "gif", "webp", "pdf", "txt", "md", "zip", "mp3", "m4a", "mp4", "webm"] },
  post: { maxMb: 10, types: ["jpg", "png", "gif", "webp", "pdf", "txt", "md", "zip", "mp3", "m4a", "mp4", "webm"] },
  reply: { maxMb: 10, types: ["jpg", "png", "gif", "webp", "pdf", "txt", "md", "zip", "mp3", "m4a", "mp4", "webm"] },
  postInherit: true,
  replyInherit: true,
}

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
  | "deletions"
  | "reports"
  | "audit"
  | "security"
  | "groups"
  | "links"
  | "cache"
  | "interactions"
  | "apps"
  | "backups"
  | "mail-logs"
  | "urls"
  | "settings"

type SectionMeta = { key: Section; label: string; desc: string; icon: typeof Users; perm: string | string[] }

const sections: SectionMeta[] = [
  { key: "overview", label: "概览", desc: "站点运行与内容概况", icon: LayoutDashboard, perm: "admin.access" },
  { key: "theme", label: "主题管理", desc: "浏览当前启用的前台主题", icon: Palette, perm: "theme.manage" },
  { key: "media", label: "媒体库", desc: "筛选图片并清理未关联文件", icon: Images, perm: "media.manage" },
  { key: "content", label: "内容管理", desc: "主题与回复的检索、置顶、锁定和删除", icon: FileText, perm: "content.manage" },
  { key: "categories", label: "版块管理", desc: "组织结构、名称与排序", icon: FolderTree, perm: "content.manage" },
  { key: "tags", label: "标签管理", desc: "整理主题标签与聚合入口", icon: Tags, perm: "content.manage" },
  { key: "emojis", label: "表情管理", desc: "回复可用的表情包与图片", icon: Smile, perm: "emoji.manage" },
  { key: "members", label: "成员管理", desc: "用户、分组与账号状态", icon: Users, perm: "members.manage" },
  { key: "groups", label: "用户组", desc: "权限组合与默认注册组", icon: KeyRound, perm: "members.manage" },
  { key: "deletions", label: "注销审核", desc: "审批用户的账号注销申请", icon: UserX, perm: "members.manage" },
  { key: "reports", label: "举报处理", desc: "处理用户举报", icon: Flag, perm: "reports.manage" },
  { key: "audit", label: "操作审计", desc: "管理员操作日志", icon: ScrollText, perm: "audit.view" },
  { key: "security", label: "安全管理", desc: "行为验证、内容审核与登录注册防护", icon: ShieldCheck, perm: "settings.manage" },
  { key: "links", label: "友情链接", desc: "维护首页页脚的友链", icon: ExternalLink, perm: "content.manage" },
  { key: "cache", label: "缓存配置", desc: "内存或 Redis 缓存与清理", icon: Zap, perm: "settings.manage" },
  { key: "interactions", label: "社区运营", desc: "签到、任务、互动数据与虚拟货币", icon: CalendarCheck, perm: "content.manage" },
  { key: "apps", label: "应用中心", desc: "已安装插件与应用分发", icon: Puzzle, perm: ["apps.manage", "apps.review"] },
  { key: "backups", label: "备份与恢复", desc: "站点快照、下载与重启恢复", icon: DatabaseBackup, perm: "settings.manage" },
  { key: "mail-logs", label: "邮件记录", desc: "查看邮件发送结果与失败原因", icon: Mail, perm: "settings.manage" },
  { key: "settings", label: "系统设置", desc: "站点信息、注册策略与默认头像", icon: SettingsIcon, perm: "settings.manage" },
]

// 按管理员日常使用频率分组：先处理内容与举报，再管人和运营，
// 最后才是外观、扩展与系统级配置；每组内部也按「常用 → 少用」排序。
const sectionGroups: { label: string; keys: Section[] }[] = [
  { label: "概览", keys: ["overview"] },
  { label: "内容", keys: ["content", "reports", "categories", "tags", "media", "emojis", "links"] },
  { label: "成员与运营", keys: ["members", "groups", "deletions", "interactions"] },
  { label: "外观与扩展", keys: ["theme", "apps"] },
  { label: "系统", keys: ["settings", "security", "cache", "backups", "mail-logs", "audit"] },
]

export function AdminPage() {
  const { user, refreshSite } = useApp()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const rawTab = params.get("tab")
  const hasPerm = (perm: string | string[]) =>
    !!user &&
    (user.role === "admin" ||
      !!user.permissions?.includes("*") ||
      (Array.isArray(perm) ? perm.some((item) => user.permissions?.includes(item)) : !!user.permissions?.includes(perm)))
  const [appMode, setAppMode] = useState<AppCenterMeta["mode"] | null>(null)
  const [appEdition, setAppEdition] = useState<AppCenterMeta["edition"] | null>(null)
  // 应用中心的发布与审核只属于官方 Hub。自建实例把入口还原成「插件」，
  // 只保留已安装插件的上传与启停，不再出现“应用中心”这层控制入口。
  const sectionsForMode = sections.map((item) =>
    item.key === "apps" && appMode === "client"
      ? { ...item, label: "插件", desc: "已安装插件与运行时扩展" }
      : item,
  )
  const visibleSections = sectionsForMode.filter(
    (s) =>
      hasPerm(s.perm),
  )
  const requestedTab = rawTab === "moderation" ? "security" : rawTab
  const themeSettingsAllowed = requestedTab === "theme-settings" && hasPerm("theme.manage")
  const section: Section = themeSettingsAllowed
    ? "theme-settings"
    : visibleSections.some((s) => s.key === requestedTab)
      ? (requestedTab as Section)
      : visibleSections[0]?.key ?? "overview"

  const [stats, setStats] = useState<Stats | null>(null)
  const [cats, setCats] = useState<Category[]>([])
  const [settings, setSettings] = useState({
    name: "",
    tagline: "",
    domain: "",
    avatarMode: "cartoon",
    avatarCustom: "",
    registrationOpen: true,
    maintenance: false,
    deletionOpen: false,
    timezone: "Asia/Shanghai",
    bannedIps: "",
    blockedEmailDomains: "",
    retentionDays: "0",
    auditRetentionDays: "365",
    seoTitle: "",
    seoDescription: "",
    seoKeywords: "",
    seoImage: "",
    seoTwitter: "",
    seoGoogleVerify: "",
    seoBingVerify: "",
    seoNoindex: false,
    visibility: "public",
    permalink: "default",
    uploads: DEFAULT_UPLOAD_SETTINGS,
    smtp: DEFAULT_SMTP_SETTINGS,
    emailAuth: DEFAULT_EMAIL_AUTH_SETTINGS,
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
      const emptySettings = {
        name: "",
        tagline: "",
        domain: "",
        avatarMode: "cartoon",
        avatarCustom: "",
        registrationOpen: true,
        maintenance: false,
        deletionOpen: false,
        timezone: "Asia/Shanghai",
        bannedIps: "",
        blockedEmailDomains: "",
        retentionDays: "0",
        auditRetentionDays: "365",
        seoTitle: "",
        seoDescription: "",
        seoKeywords: "",
        seoImage: "",
        seoTwitter: "",
        seoGoogleVerify: "",
        seoBingVerify: "",
        seoNoindex: false,
        visibility: "public",
        permalink: "default",
        uploads: DEFAULT_UPLOAD_SETTINGS,
        smtp: DEFAULT_SMTP_SETTINGS,
        emailAuth: DEFAULT_EMAIL_AUTH_SETTINGS,
      }
      const [s, c, st] = await Promise.all([
        api<Stats>("/admin/stats"),
        api<{ items: Category[] }>("/categories"),
        hasPerm("settings.manage")
          ? api<{
              name: string
              tagline: string
              domain: string
              avatarMode: string
              avatarCustom: string
              registrationOpen: boolean
              maintenance: boolean
              deletionOpen: boolean
              timezone: string
              bannedIps: string
              blockedEmailDomains: string
              retentionDays: string
              auditRetentionDays: string
              seoTitle: string
              seoDescription: string
              seoKeywords: string
              seoImage: string
              seoTwitter: string
              seoGoogleVerify: string
              seoBingVerify: string
              seoNoindex: boolean
              visibility: string
              permalink: string
              uploads: UploadSettings
              smtp: SMTPSettings
              emailAuth: EmailAuthSettings
            }>("/admin/settings")
          : Promise.resolve(emptySettings),
      ])
      setStats(s)
      setCats(c.items || [])
      setSettings({
        ...st,
        uploads: st.uploads || DEFAULT_UPLOAD_SETTINGS,
        smtp: { ...DEFAULT_SMTP_SETTINGS, ...(st.smtp || {}), password: "" },
        emailAuth: { ...DEFAULT_EMAIL_AUTH_SETTINGS, ...(st.emailAuth || {}) },
      })
    } catch {
      /* ignore */
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (hasPerm("admin.access")) loadAll()
  }, [user, loadAll])

  useEffect(() => {
    if (!hasPerm(["apps.manage", "apps.review"])) return
    let alive = true
    api<AppCenterMeta>("/plugins/app-center/meta")
      .then((d) => {
        if (!alive) return
        setAppMode(d.mode)
        setAppEdition(d.edition)
      })
      .catch(() => {
        if (!alive) return
        setAppMode("client")
        setAppEdition("client")
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  function go(next: Section) {
    setParams(next === "overview" ? {} : { tab: next }, { replace: true })
    setDrawerOpen(false)
  }

  if (!user) return <Navigate to={`/login?next=${encodeURIComponent("/admin")}`} replace />
  if (!hasPerm("admin.access")) return <Navigate to="/" replace />

  function openCreate() {
    setEditingId(null)
    setForm({ ...emptyForm, position: cats.length + 1 })
    setFormErr("")
    setDialogOpen(true)
  }
  function openEdit(c: Category) {
    setEditingId(c.id)
    setForm({ name: c.name, slug: c.slug, description: c.description, color: c.color || "cyan", icon: c.icon || "", position: c.position })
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

  async function updateUser(u: User, patch: { groupId?: number; status?: string }) {
    await api(`/admin/users/${u.id}`, { method: "PUT", json: patch })
    toast.success("成员信息已更新")
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault()
    try {
      await api("/admin/settings", { method: "PUT", json: settings })
      await refreshSite()
      toast.success("系统设置已保存")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    }
  }

  const current =
    visibleSections.find((s) => s.key === section) ||
    ({ key: "theme-settings", label: "主题设置", desc: "配置当前主题的品牌、悬浮菜单、配图与暗色动画", icon: Palette, perm: "theme.manage" } as SectionMeta)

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

      <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8 lg:grid lg:grid-cols-[196px_minmax(0,1fr)] lg:gap-10">
        <aside className="hidden lg:block">
          <div className="sticky top-[80px]">
            <nav className="space-y-4">
              {sectionGroups.map((g) => {
                const keys = g.keys.filter((key) => visibleSections.some((item) => item.key === key))
                if (keys.length === 0) return null
                return (
                <div key={g.label}>
                  <p className="px-3 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground/70">{g.label}</p>
                  <div className="mt-1.5 space-y-0.5">
                    {keys.map((key) => {
                      const item = sectionsForMode.find((x) => x.key === key)!
                      return (
                        <button
                          key={item.key}
                          onClick={() => go(item.key)}
                          aria-current={section === item.key ? "page" : undefined}
                          className={cn(
                            "relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                            section === item.key
                              ? "bg-secondary font-medium text-foreground"
                              : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                          )}
                        >
                          {section === item.key && (
                            <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r bg-foreground" />
                          )}
                          <item.icon className={cn("size-4", section === item.key ? "text-foreground" : "text-muted-foreground/80")} />
                          {item.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
                )
              })}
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
            <ContentSection cats={cats} />
          ) : section === "categories" ? (
            <CategorySection cats={cats} onCreate={openCreate} onEdit={openEdit} onRemove={removeCategory} />
          ) : section === "tags" ? (
            <TagsSection />
          ) : section === "emojis" ? (
            <EmojiSection />
          ) : section === "members" ? (
            <MembersSection me={user} onUpdate={updateUser} />
          ) : section === "groups" ? (
            <GroupsSection />
          ) : section === "deletions" ? (
            <DeletionRequestsSection />
          ) : section === "reports" ? (
            <ReportsSection />
          ) : section === "audit" ? (
            <AuditSection />
          ) : section === "security" ? (
            <SecuritySection allowModeration={hasPerm("content.manage")} initialTab={rawTab === "moderation" ? "moderation" : undefined} />
          ) : section === "links" ? (
            <LinksSection />
          ) : section === "cache" ? (
            <CacheSection />
          ) : section === "interactions" ? (
            <OperationsSection />
          ) : section === "apps" ? (
            <AppsSection mode={appMode} edition={appEdition} />
          ) : section === "backups" ? (
            <BackupSection />
          ) : section === "mail-logs" ? (
            <MailLogSection />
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
            {sectionGroups.map((g) => {
              const keys = g.keys.filter((key) => visibleSections.some((item) => item.key === key))
              if (keys.length === 0) return null
              return (
              <div key={g.label}>
                <p className="px-3 py-1 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground/70">{g.label}</p>
                <div className="space-y-0.5">
                  {keys.map((key) => {
                    const item = sectionsForMode.find((x) => x.key === key)!
                    return (
                      <button
                        key={item.key}
                        onClick={() => go(item.key)}
                        aria-current={section === item.key ? "page" : undefined}
                        className={cn(
                          "relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                          section === item.key
                            ? "bg-secondary font-medium text-foreground"
                            : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                        )}
                      >
                        {section === item.key && (
                          <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-foreground" />
                        )}
                        <item.icon className={cn("size-4", section === item.key ? "text-foreground" : "text-muted-foreground/80")} />
                        {item.label}
                      </button>
                    )
                  })}
                </div>
              </div>
              )
            })}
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
            <div className="space-y-2">
              <Label htmlFor="catIcon">版块图标</Label>
              <div className="flex items-center gap-2">
                <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-secondary/40 text-base">
                  {/^https?:\/\//.test(form.icon) ? (
                    <img src={form.icon} alt="" className="size-6 object-contain" />
                  ) : (
                    <span>{form.icon || "·"}</span>
                  )}
                </div>
                <Input
                  id="catIcon"
                  value={form.icon}
                  onChange={(e) => setForm({ ...form, icon: e.target.value })}
                  placeholder="如 ☕ 或 https://.../icon.svg，留空则不显示"
                  maxLength={200}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>版块色彩</Label>
                <div className="flex flex-wrap gap-1.5">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm({ ...form, color: c })}
                      className={cn(
                        "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] transition-colors",
                        form.color === c ? "border-foreground bg-secondary font-medium text-foreground" : "border-border text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span className={cn("size-2.5 rounded-full", COLOR_DOTS[c])} />
                      {COLOR_LABELS[c]}
                    </button>
                  ))}
                </div>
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

function ContentSection({ cats }: { cats: Category[] }) {
  const toast = useToast()
  const size = 20
  const [tab, setTab] = useState<"topics" | "posts">("topics")
  const [topics, setTopics] = useState<Topic[]>([])
  const [posts, setPosts] = useState<Post[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [q, setQ] = useState("")
  const [loading, setLoading] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [editTopic, setEditTopic] = useState<Topic | null>(null)
  const [editForm, setEditForm] = useState({ title: "", body: "", tags: "", categoryId: "" })
  const [editSaving, setEditSaving] = useState(false)
  const [editPost, setEditPost] = useState<Post | null>(null)
  const [postBody, setPostBody] = useState("")
  const [postSaving, setPostSaving] = useState(false)
  const pages = Math.max(1, Math.ceil(total / size))

  function openTopicEdit(t: Topic) {
    setEditTopic(t)
    setEditForm({
      title: t.title,
      body: t.rawBody,
      tags: (t.tags || []).map((x) => x.name).join(" "),
      categoryId: String(t.categoryId || t.category?.id || ""),
    })
  }

  async function saveTopicEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editTopic) return
    setEditSaving(true)
    try {
      await api(`/admin/topics/${editTopic.id}`, {
        method: "PUT",
        json: {
          title: editForm.title,
          body: editForm.body,
          tags: editForm.tags.split(/[\s,，]+/).map((x) => x.trim().replace(/^#/, "")).filter(Boolean).slice(0, 5),
          ...(editForm.categoryId ? { categoryId: Number(editForm.categoryId) } : {}),
        },
      })
      setEditTopic(null)
      toast.success("主题内容已更新")
      setReloadKey((k) => k + 1)
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setEditSaving(false)
    }
  }

  async function moderateTopic(t: Topic, patch: { pinScope?: Topic["pinScope"]; locked?: boolean }) {
    try {
      await api(`/admin/topics/${t.id}`, { method: "PUT", json: patch })
      toast.success("主题状态已更新")
      setReloadKey((k) => k + 1)
    } catch (e: any) {
      toast.error(e.message || "操作失败")
    }
  }

  async function removeTopic(t: Topic) {
    if (!window.confirm(`确定删除主题「${t.title}」吗？`)) return
    try {
      await api(`/admin/topics/${t.id}`, { method: "DELETE" })
      toast.success("主题已删除")
      setReloadKey((k) => k + 1)
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  async function savePostEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editPost) return
    setPostSaving(true)
    try {
      await api(`/admin/posts/${editPost.id}`, { method: "PUT", json: { body: postBody } })
      setEditPost(null)
      toast.success("回复内容已更新")
      setReloadKey((k) => k + 1)
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setPostSaving(false)
    }
  }

  useEffect(() => {
    let alive = true
    setLoading(true)
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ page: String(page), size: String(size) })
      if (q.trim()) params.set("q", q.trim())
      const req =
        tab === "topics"
          ? api<Paged<Topic>>(`/admin/topics?${params.toString()}`).then((d) => {
              if (!alive) return
              setTopics(d.items || [])
              setTotal(d.total || 0)
            })
          : api<Paged<Post>>(`/admin/posts?${params.toString()}`).then((d) => {
              if (!alive) return
              setPosts(d.items || [])
              setTotal(d.total || 0)
            })
      req.catch(() => alive && (tab === "topics" ? setTopics([]) : setPosts([]))).finally(() => alive && setLoading(false))
    }, 220)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [tab, page, q, reloadKey])

  async function removePost(p: Post) {
    if (!window.confirm("确定删除这条回复吗？")) return
    try {
      await api(`/admin/posts/${p.id}`, { method: "DELETE" })
      toast.success("回复已删除")
      setReloadKey((k) => k + 1)
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1">
          {[
            { key: "topics" as const, label: "主题" },
            { key: "posts" as const, label: "回复" },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => {
                setTab(t.key)
                setPage(1)
              }}
              className={cn(
                "rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
                tab === t.key ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2.5">
          <span className="shrink-0 text-xs text-muted-foreground">{total} 条</span>
          <CollapsibleSearch
            value={q}
            onChange={(v) => {
              setQ(v)
              setPage(1)
            }}
            placeholder={tab === "topics" ? "搜索主题标题或正文" : "搜索回复内容"}
            className="w-40 sm:w-56"
          />
        </div>
      </div>

      {tab === "topics" ? (
        loading ? (
          <Spinner />
        ) : (
        <div>
          <div className="divide-y divide-border">
            {topics.map((t) => (
              <div key={t.id} className="flex items-start gap-3 py-3.5">
                <div className="min-w-0 flex-1">
                  <Link to={topicHashPath(t.id)} className="line-clamp-2 text-sm font-medium leading-snug hover:underline hover:underline-offset-4">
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
                    onClick={() => openTopicEdit(t)}
                    className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    aria-label="编辑主题"
                  >
                    <Pencil className="size-4" />
                  </button>
                  <select
                    value={t.pinScope || (t.pinned ? "global" : "none")}
                    onChange={(e) => moderateTopic(t, { pinScope: e.target.value as Topic["pinScope"] })}
                    className="h-8 max-w-[92px] rounded-lg border border-border bg-background px-1.5 text-[11px] text-muted-foreground outline-none transition-colors hover:text-foreground"
                    aria-label="置顶范围"
                  >
                    <option value="none">不置顶</option>
                    <option value="category">版块置顶</option>
                    <option value="global">全站置顶</option>
                  </select>
                  <button
                    onClick={() => moderateTopic(t, { locked: !t.locked })}
                    className={cn(
                      "flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] transition-colors",
                      t.locked
                        ? "bg-amber-500/12 text-amber-700 ring-1 ring-inset ring-amber-500/25 hover:bg-amber-500/20 dark:text-amber-400"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                    )}
                    aria-label={t.locked ? "解锁" : "锁定"}
                  >
                    {t.locked ? <Unlock className="size-3.5" /> : <Lock className="size-3.5" />}
                    <span className="hidden sm:inline">{t.locked ? "解锁" : "锁定"}</span>
                  </button>
                  <button
                    onClick={() => removeTopic(t)}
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
                  <Link to={topicHashPath(p.topicId, p.id)} className="hover:text-foreground hover:underline">
                    主题 #{p.topicId} · {p.floor} 楼
                  </Link>
                  <span>·</span>
                  <span>{timeAgo(p.createdAt)}</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center">
                <button
                  onClick={() => {
                    setEditPost(p)
                    setPostBody(p.rawBody)
                  }}
                  className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  aria-label="编辑回复"
                >
                  <Pencil className="size-4" />
                </button>
                <button
                  onClick={() => removePost(p)}
                  className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
                  aria-label="删除回复"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          ))}
          {posts.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">暂无回复</p>}
        </div>
      )}

      <Pager page={page} pages={pages} total={total} onChange={setPage} />

      <Dialog open={!!editTopic} onOpenChange={(v) => !v && setEditTopic(null)}>
        <DialogContent className="sm:max-w-[640px]">
          <DialogHeader>
            <DialogTitle>编辑主题</DialogTitle>
            <DialogDescription>修改标题、正文与标签，保存后立即生效。</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveTopicEdit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="adminTopicTitle">标题</Label>
                <Input
                  id="adminTopicTitle"
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  maxLength={120}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="adminTopicCategory">版块</Label>
                <select
                  id="adminTopicCategory"
                  value={editForm.categoryId}
                  onChange={(e) => setEditForm({ ...editForm, categoryId: e.target.value })}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {cats.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="adminTopicTags">标签</Label>
              <Input
                id="adminTopicTags"
                value={editForm.tags}
                onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })}
                placeholder="空格或逗号分隔，最多 5 个"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="adminTopicBody">正文</Label>
              <Textarea
                id="adminTopicBody"
                value={editForm.body}
                onChange={(e) => setEditForm({ ...editForm, body: e.target.value })}
                rows={10}
                maxLength={20000}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEditTopic(null)}>
                取消
              </Button>
              <Button type="submit" disabled={editSaving}>
                {editSaving ? "保存中…" : "保存"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editPost} onOpenChange={(v) => !v && setEditPost(null)}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>编辑回复</DialogTitle>
            <DialogDescription>修改回复正文，保存后立即生效。</DialogDescription>
          </DialogHeader>
          <form onSubmit={savePostEdit} className="space-y-3">
            <Textarea
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              rows={8}
              maxLength={20000}
              required
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEditPost(null)}>
                取消
              </Button>
              <Button type="submit" disabled={postSaving}>
                {postSaving ? "保存中…" : "保存"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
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
  const size = 20
  const [items, setItems] = useState<Tag[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [q, setQ] = useState("")
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState("")
  const [newTag, setNewTag] = useState("")
  const [creating, setCreating] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const pages = Math.max(1, Math.ceil(total / size))

  useEffect(() => {
    let alive = true
    setLoading(true)
    const params = new URLSearchParams({ page: String(page), size: String(size) })
    if (q.trim()) params.set("q", q.trim())
    const timer = setTimeout(() => {
      api<{ items: Tag[]; total: number }>(`/admin/tags?${params.toString()}`)
        .then((d) => {
          if (!alive) return
          setItems(d.items || [])
          setTotal(d.total || 0)
        })
        .catch(() => {
          if (!alive) return
          setItems([])
          setTotal(0)
        })
        .finally(() => alive && setLoading(false))
    }, q ? 220 : 0)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [page, q, reloadKey])

  function reload() {
    setReloadKey((k) => k + 1)
  }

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

  async function create(e: React.FormEvent) {
    e.preventDefault()
    const name = newTag.trim().replace(/^#/, "")
    if (!name) return
    setCreating(true)
    try {
      await api<Tag>("/admin/tags", { method: "POST", json: { name } })
      setNewTag("")
      setPage(1)
      setQ("")
      reload()
      toast.success(`标签「${name}」已创建`)
    } catch (e: any) {
      toast.error(e.message || "创建失败")
    } finally {
      setCreating(false)
    }
  }

  async function remove(t: Tag) {
    if (!window.confirm(`确定删除标签「${t.name}」吗？主题将保留，但不再关联该标签。`)) return
    try {
      await api(`/admin/tags/${t.id}`, { method: "DELETE" })
      reload()
      toast.success("标签已删除")
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  if (loading) return <Spinner />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={create} className="flex flex-1 items-center gap-2 sm:flex-none">
          <Input
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            placeholder="新建标签名称"
            maxLength={20}
            className="h-9 w-full sm:w-48"
          />
          <Button type="submit" size="sm" className="h-9 shrink-0 rounded-lg px-3 text-[13px]" disabled={creating || !newTag.trim()}>
            <Plus className="size-3.5" /> {creating ? "创建中…" : "新建标签"}
          </Button>
        </form>
        <div className="ml-auto">
          <CollapsibleSearch
            value={q}
            onChange={(v) => {
              setQ(v)
              setPage(1)
            }}
            placeholder="搜索标签名称或标识"
            className="w-40 sm:w-44"
          />
        </div>
      </div>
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
      {items.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">{q ? "没有匹配的标签" : "还没有标签"}</p>}
      </div>
      <Pager page={page} pages={pages} total={total} onChange={setPage} unit="个标签" />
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
  const [expanded, setExpanded] = useState<Set<number>>(new Set())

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

  async function toggleExpand(p: EmojiPack) {
    if (expanded.has(p.id)) {
      setExpanded((prev) => {
        const next = new Set(prev)
        next.delete(p.id)
        return next
      })
      return
    }
    setExpanded((prev) => new Set(prev).add(p.id))
    if (p.items) return
    try {
      const detail = await api<EmojiPack>(`/admin/emoji/packs/${p.id}`)
      setPacks((prev) => prev.map((x) => (x.id === p.id ? { ...x, items: detail.items || [], itemCount: detail.items?.length || 0 } : x)))
    } catch (e: any) {
      toast.error(e.message || "加载表情失败")
    }
  }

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

      {packs.map((p) => {
        const open = expanded.has(p.id)
        return (
        <section
          key={p.id}
          className={cn(
            "overflow-hidden rounded-xl border transition-colors",
            p.enabled ? "border-emerald-500/30" : "border-border",
          )}
        >
          <div className={cn("flex flex-wrap items-center gap-2 border-b px-4 py-3", p.enabled ? "border-emerald-500/20 bg-emerald-500/[0.04]" : "border-border bg-secondary/30")}>
            <button
              type="button"
              onClick={() => toggleExpand(p)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
              aria-expanded={open}
            >
              <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
              <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium">
                {p.name}
                <span className="font-mono text-[11px] font-normal text-muted-foreground">{p.slug}</span>
                <span className="text-[11px] font-normal text-muted-foreground">{p.itemCount ?? p.items?.length ?? 0} 个</span>
                {p.enabled ? (
                  <Badge variant="secondary" className="rounded-md bg-emerald-500/12 font-normal text-emerald-700 dark:text-emerald-400">启用中</Badge>
                ) : (
                  <Badge variant="outline" className="rounded-md font-normal">已停用</Badge>
                )}
              </span>
            </button>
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
          {open && (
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
          )}
        </section>
        )
      })}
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


const GROUP_PERM_LABELS: Record<string, string> = {
  "*": "全部权限",
  "admin.access": "进入后台",
  "content.manage": "内容与版块",
  "reports.manage": "举报处理",
  "members.manage": "成员与用户组",
  "settings.manage": "系统设置",
  "theme.manage": "主题配置",
  "media.manage": "媒体库",
  "emoji.manage": "表情包",
  "audit.view": "操作审计",
}

const GROUP_COLORS = ["zinc", "coral", "sky", "violet", "emerald", "amber", "rose"]

function GroupsSection() {
  const toast = useToast()
  const [groups, setGroups] = useState<UserGroup[]>([])
  const [permOptions, setPermOptions] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<UserGroup | null>(null)
  const [form, setForm] = useState({
    name: "",
    slug: "",
    description: "",
    color: "zinc",
    permissions: [] as string[],
    isDefault: false,
    position: 0,
  })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState("")

  const load = useCallback(() => {
    setLoading(true)
    api<{ items: UserGroup[]; permissions: string[] }>("/admin/groups")
      .then((d) => {
        setGroups(d.items || [])
        setPermOptions(d.permissions || [])
      })
      .catch((e: any) => toast.error(e.message || "加载失败"))
      .finally(() => setLoading(false))
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  function openCreate() {
    setEditing(null)
    setForm({ name: "", slug: "", description: "", color: "zinc", permissions: [], isDefault: false, position: groups.length + 1 })
    setErr("")
    setDialogOpen(true)
  }

  function openEdit(g: UserGroup) {
    setEditing(g)
    setForm({
      name: g.name,
      slug: g.slug,
      description: g.description,
      color: g.color || "zinc",
      permissions: g.permissions || [],
      isDefault: g.isDefault,
      position: g.position,
    })
    setErr("")
    setDialogOpen(true)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setErr("")
    try {
      if (editing) {
        await api(`/admin/groups/${editing.id}`, { method: "PUT", json: form })
      } else {
        await api("/admin/groups", { method: "POST", json: form })
      }
      setDialogOpen(false)
      load()
      toast.success(editing ? "用户组已更新" : "用户组已创建")
    } catch (e: any) {
      setErr(e.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function remove(g: UserGroup) {
    if (!window.confirm(`确定删除用户组「${g.name}」吗？组内成员会移动到默认用户组。`)) return
    try {
      await api(`/admin/groups/${g.id}`, { method: "DELETE" })
      load()
      toast.success("用户组已删除")
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  function togglePerm(perm: string) {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(perm) ? f.permissions.filter((p) => p !== perm) : [...f.permissions, perm],
    }))
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground">用户组决定成员可进入的后台模块，默认组用于新注册用户。</p>
        <Button size="sm" className="h-8 shrink-0 rounded-lg" onClick={openCreate}>
          <Plus className="size-3.5" /> 新建用户组
        </Button>
      </div>
      {loading ? (
        <Spinner />
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border">
          {groups.map((g) => (
            <div key={g.id} className="flex flex-wrap items-start gap-3 p-4 sm:flex-nowrap">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{g.name}</span>
                  <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{g.slug}</span>
                  {g.isDefault && <Badge variant="secondary" className="text-[10px]">默认组</Badge>}
                  <span className="text-xs text-muted-foreground">{g.userCount} 人</span>
                </div>
                {g.description && <p className="mt-1 text-xs text-muted-foreground">{g.description}</p>}
                <div className="mt-2 flex flex-wrap gap-1">
                  {(g.permissions || []).map((p) => (
                    <span key={p} className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      {GROUP_PERM_LABELS[p] || p}
                    </span>
                  ))}
                  {(g.permissions || []).length === 0 && <span className="text-[11px] text-muted-foreground">仅浏览与互动</span>}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <Button variant="ghost" size="icon" className="size-8 rounded-lg" aria-label={`编辑 ${g.name}`} onClick={() => openEdit(g)}>
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 rounded-lg text-muted-foreground hover:text-destructive"
                  aria-label={`删除 ${g.name}`}
                  disabled={g.slug === "admin" || g.isDefault}
                  onClick={() => remove(g)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{editing ? "编辑用户组" : "新建用户组"}</DialogTitle>
            <DialogDescription>勾选该组可访问的后台模块，并决定是否为默认注册组。</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="g-name">名称</Label>
                <Input id="g-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={32} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="g-slug">标识</Label>
                <Input
                  id="g-slug"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })}
                  maxLength={32}
                  disabled={!!editing}
                  placeholder="moderator"
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="g-desc">简介</Label>
              <Input id="g-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={160} />
            </div>
            <div className="space-y-2">
              <Label>标识颜色</Label>
              <div className="flex flex-wrap gap-1.5">
                {GROUP_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                      form.color === c ? "border-foreground bg-secondary text-foreground" : "border-border text-muted-foreground",
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>权限</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {permOptions.map((p) => (
                  <label key={p} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={form.permissions.includes(p)}
                      onChange={() => togglePerm(p)}
                      disabled={editing?.slug === "admin"}
                      className="size-3.5 accent-foreground"
                    />
                    {GROUP_PERM_LABELS[p] || p}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-[13px]">
                <input
                  type="checkbox"
                  checked={form.isDefault}
                  onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                  disabled={editing?.isDefault}
                  className="size-3.5 accent-foreground"
                />
                设为默认注册组
              </label>
              <div className="ml-auto flex items-center gap-2">
                <Label htmlFor="g-pos" className="text-muted-foreground">排序</Label>
                <Input
                  id="g-pos"
                  type="number"
                  value={form.position}
                  onChange={(e) => setForm({ ...form, position: Number(e.target.value) })}
                  className="h-8 w-20"
                />
              </div>
            </div>
            {err && <p className="text-sm text-destructive">{err}</p>}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)} disabled={saving}>取消</Button>
              <Button type="submit" disabled={saving}>{saving ? "保存中…" : "保存"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function MembersSection({
  me,
  onUpdate,
}: {
  me: User
  onUpdate: (u: User, p: { groupId?: number; status?: string }) => Promise<void>
}) {
  const toast = useToast()
  const size = 20
  const [users, setUsers] = useState<User[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [q, setQ] = useState("")
  const [sort, setSort] = useState("newest")
  const [status, setStatus] = useState("all")
  const [groupFilter, setGroupFilter] = useState("all")
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const pages = Math.max(1, Math.ceil(total / size))
  const [resetUser, setResetUser] = useState<User | null>(null)
  const [password, setPassword] = useState("")
  const [saving, setSaving] = useState(false)
  const [groups, setGroups] = useState<UserGroup[]>([])
  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createForm, setCreateForm] = useState({ username: "", nickname: "", email: "", password: "", qq: "", groupId: "" })
  const [editUser, setEditUser] = useState<User | null>(null)
  const [editForm, setEditForm] = useState({ nickname: "", email: "" })
  const [editSaving, setEditSaving] = useState(false)

  useEffect(() => {
    api<{ items: UserGroup[] }>("/admin/groups")
      .then((d) => {
        setGroups(d.items || [])
        setCreateForm((f) => (f.groupId ? f : { ...f, groupId: String(d.items?.[0]?.id || "") }))
      })
      .catch(() => setGroups([]))
  }, [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ page: String(page), size: String(size), sort })
      if (q.trim()) params.set("q", q.trim())
      if (status !== "all") params.set("status", status)
      if (groupFilter !== "all") params.set("groupId", groupFilter)
      api<{ items: User[]; total: number }>(`/admin/users?${params.toString()}`)
        .then((d) => {
          if (!alive) return
          setUsers(d.items || [])
          setTotal(d.total || 0)
        })
        .catch(() => alive && setUsers([]))
        .finally(() => alive && setLoading(false))
    }, 220)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [page, q, sort, status, groupFilter, reloadKey])

  function reload() {
    setReloadKey((k) => k + 1)
  }

  async function updateMember(u: User, patch: { groupId?: number; status?: string }) {
    try {
      await onUpdate(u, patch)
      reload()
    } catch (e: any) {
      toast.error(e.message || "操作失败")
    }
  }

  async function createMember(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    try {
      await api("/admin/users", {
        method: "POST",
        json: {
          username: createForm.username,
          nickname: createForm.nickname,
          email: createForm.email,
          password: createForm.password,
          qq: createForm.qq,
          groupId: Number(createForm.groupId) || 0,
        },
      })
      toast.success(`成员 ${createForm.nickname || createForm.username} 已创建`)
      setCreateOpen(false)
      setCreateForm({ username: "", nickname: "", email: "", password: "", qq: "", groupId: createForm.groupId })
      reload()
    } catch (e: any) {
      toast.error(e.message || "创建失败")
    } finally {
      setCreating(false)
    }
  }

  async function saveMember(e: React.FormEvent) {
    e.preventDefault()
    if (!editUser) return
    setEditSaving(true)
    try {
      await api(`/admin/users/${editUser.id}`, { method: "PUT", json: editForm })
      toast.success("成员资料已更新")
      setEditUser(null)
      reload()
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setEditSaving(false)
    }
  }

  async function deleteMember(u: User) {
    if (!window.confirm(`确定删除成员「${displayName(u)}」吗？该操作会清理其登录会话、收藏、通知与点赞记录，且不可恢复。`)) return
    try {
      await api(`/admin/users/${u.id}`, { method: "DELETE" })
      toast.success("成员已删除")
      reload()
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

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

  const activeFilters = (sort !== "newest" ? 1 : 0) + (status !== "all" ? 1 : 0) + (groupFilter !== "all" ? 1 : 0)
  const filterControls = (
    <>
      <select
        value={sort}
        onChange={(e) => {
          setSort(e.target.value)
          setPage(1)
        }}
        aria-label="成员排序"
        className="h-9 w-full shrink-0 rounded-lg border border-input bg-background px-2 text-[13px] text-muted-foreground md:w-auto"
      >
        <option value="newest">最新注册</option>
        <option value="oldest">最早注册</option>
        <option value="active">最近活跃</option>
      </select>
      <select
        value={status}
        onChange={(e) => {
          setStatus(e.target.value)
          setPage(1)
        }}
        aria-label="账号状态"
        className="h-9 w-full shrink-0 rounded-lg border border-input bg-background px-2 text-[13px] text-muted-foreground md:w-auto"
      >
        <option value="all">全部状态</option>
        <option value="active">正常</option>
        <option value="inactive">已停用</option>
      </select>
      <select
        value={groupFilter}
        onChange={(e) => {
          setGroupFilter(e.target.value)
          setPage(1)
        }}
        aria-label="用户组"
        className="h-9 w-full shrink-0 rounded-lg border border-input bg-background px-2 text-[13px] text-muted-foreground md:w-auto"
      >
        <option value="all">全部用户组</option>
        {groups.map((g) => (
          <option key={g.id} value={String(g.id)}>
            {g.name}
          </option>
        ))}
      </select>
    </>
  )

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="order-1 text-xs text-muted-foreground">共 {total} 位成员</span>
          <Button
            variant="outline"
            size="sm"
            className="order-2 ml-auto h-9 shrink-0 rounded-lg px-3 text-[13px] md:hidden"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <SlidersHorizontal className="size-3.5" /> 筛选{activeFilters > 0 ? ` · ${activeFilters}` : ""}
          </Button>
          <Button
            size="sm"
            className="order-3 h-9 shrink-0 rounded-lg px-3 text-[13px] md:order-5 md:ml-auto"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-3.5" /> 新增成员
          </Button>
          <div className="order-4 relative w-full min-w-0 md:order-2 md:w-[260px] md:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(1)
              }}
              placeholder="搜索用户名、昵称或邮箱"
              className="h-9 rounded-lg pl-9 text-[13px]"
            />
          </div>
          <div className="hidden items-center gap-2 md:order-3 md:flex">{filterControls}</div>
        </div>
        {filtersOpen && (
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-secondary/20 p-3 md:hidden">
            {filterControls}
            <Button
              variant="ghost"
              size="sm"
              className="col-span-2 h-9 rounded-lg text-[13px] md:hidden"
              onClick={() => {
                setSort("newest")
                setStatus("all")
                setGroupFilter("all")
                setQ("")
                setPage(1)
                setFiltersOpen(false)
              }}
            >
              重置筛选
            </Button>
          </div>
        )}
      </div>
      <div className="hidden items-center gap-3 border-b border-border pb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground md:grid md:grid-cols-[minmax(0,1fr)_128px_64px_96px_152px]">
        <span>成员</span>
        <span>用户组</span>
        <span>状态</span>
        <span>加入时间</span>
        <span className="text-right">操作</span>
      </div>
      {loading ? (
        <Spinner />
      ) : (
      <div className="divide-y divide-border">
        {users.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">没有找到成员</p>}
        {users.map((u) => (
          <div
            key={u.id}
            className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 py-3.5 md:grid-cols-[minmax(0,1fr)_128px_64px_96px_152px] md:gap-3 md:py-3.5"
          >
            <div className="col-span-2 flex min-w-0 items-center gap-2.5 md:col-span-1">
              <UserAvatar user={u} className="size-9 md:size-8" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="truncate text-sm font-medium">{displayName(u)}</p>
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] md:hidden",
                      u.status === "active" ? "bg-secondary text-muted-foreground" : "bg-destructive/10 text-destructive",
                    )}
                  >
                    {u.status === "active" ? "正常" : "禁用"}
                  </span>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  UID {u.id}
                  {u.username ? ` · @${u.username}` : ""}
                </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground md:hidden">
                    加入 {new Date(u.createdAt).toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" })}
                  </p>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-2 md:block">
              <span className="w-11 shrink-0 text-[11px] text-muted-foreground md:hidden">用户组</span>
              <select
                value={u.groupId || u.group?.id || 0}
                onChange={(e) => updateMember(u, { groupId: Number(e.target.value) })}
                disabled={u.id === me.id}
                className="h-8 w-[140px] flex-none rounded-lg border border-input bg-background px-2 text-[13px] disabled:opacity-60 md:w-full md:px-1.5"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="hidden md:block">
              <span className="text-[13px] text-muted-foreground">{u.status === "active" ? "正常" : "禁用"}</span>
            </div>
            <div className="hidden text-xs text-muted-foreground md:block">
              {new Date(u.createdAt).toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" })}
            </div>
            <div className="flex items-center justify-end gap-0.5 md:w-full">
              <Button
                variant="ghost"
                size="icon"
                className="size-8 rounded-lg"
                title="编辑资料"
                aria-label={`编辑 ${displayName(u)}`}
                onClick={() => {
                  setEditUser(u)
                  setEditForm({ nickname: u.nickname || "", email: u.email || "" })
                }}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 rounded-lg"
                title="重置密码"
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
                size="icon"
                className="size-8 rounded-lg"
                title={u.status === "active" ? "禁用账号" : "启用账号"}
                aria-label={`${u.status === "active" ? "禁用" : "启用"} ${displayName(u)}`}
                disabled={u.id === me.id}
                onClick={() => updateMember(u, { status: u.status === "active" ? "banned" : "active" })}
              >
                {u.status === "active" ? <Ban className="size-3.5" /> : <Check className="size-3.5" />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 rounded-lg text-muted-foreground hover:text-destructive"
                title="删除成员"
                aria-label={`删除 ${displayName(u)}`}
                disabled={u.id === me.id}
                onClick={() => deleteMember(u)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>
      )}

      <Pager page={page} pages={pages} total={total} onChange={setPage} unit="位" edges jump />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle>新增成员</DialogTitle>
            <DialogDescription>创建账号并分配用户组，成员可使用用户名或邮箱登录。</DialogDescription>
          </DialogHeader>
          <form onSubmit={createMember} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="newUsername">用户名</Label>
                <Input
                  id="newUsername"
                  value={createForm.username}
                  onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                  placeholder="登录名"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newNickname">昵称</Label>
                <Input
                  id="newNickname"
                  value={createForm.nickname}
                  onChange={(e) => setCreateForm({ ...createForm, nickname: e.target.value })}
                  placeholder="留空则使用用户名"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newEmail">邮箱</Label>
                <Input
                  id="newEmail"
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newPassword">初始密码</Label>
                <Input
                  id="newPassword"
                  type="password"
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  placeholder="至少 8 位"
                  autoComplete="new-password"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newQQ">QQ（选填）</Label>
                <Input
                  id="newQQ"
                  value={createForm.qq}
                  onChange={(e) => setCreateForm({ ...createForm, qq: e.target.value })}
                  inputMode="numeric"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newGroup">用户组</Label>
                <select
                  id="newGroup"
                  value={createForm.groupId}
                  onChange={(e) => setCreateForm({ ...createForm, groupId: e.target.value })}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>取消</Button>
              <Button type="submit" disabled={creating}>{creating ? "创建中…" : "创建成员"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editUser} onOpenChange={(v) => !v && setEditUser(null)}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>编辑成员资料</DialogTitle>
            <DialogDescription>{editUser ? `UID ${editUser.id} · ${editUser.username || ""}` : ""}</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveMember} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="editNickname">昵称</Label>
              <Input
                id="editNickname"
                value={editForm.nickname}
                onChange={(e) => setEditForm({ ...editForm, nickname: e.target.value })}
                maxLength={32}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editEmail">邮箱</Label>
              <Input
                id="editEmail"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setEditUser(null)}>取消</Button>
              <Button type="submit" disabled={editSaving}>{editSaving ? "保存中…" : "保存"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
  const size = 20
  const [status, setStatus] = useState("open")
  const [items, setItems] = useState<Report[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const pages = Math.max(1, Math.ceil(total / size))

  useEffect(() => {
    let alive = true
    setLoading(true)
    api<Paged<Report>>(`/admin/reports?status=${status}&page=${page}&size=${size}`)
      .then((d) => {
        if (!alive) return
        setItems(d.items || [])
        setTotal(d.total || 0)
      })
      .catch(() => alive && setItems([]))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [status, page, reloadKey])

  function reload() {
    setReloadKey((k) => k + 1)
  }

  async function act(id: number, next: "resolved" | "dismissed") {
    try {
      await api(`/admin/reports/${id}`, { method: "PUT", json: { status: next } })
      toast.success(next === "resolved" ? "已标记为已处理" : "已忽略该举报")
      reload()
    } catch (e: any) {
      toast.error(e.message || "操作失败")
    }
  }

  async function removeReport(r: Report) {
    if (!window.confirm("确定删除这条举报记录吗？删除后不会影响被举报内容。")) return
    try {
      await api(`/admin/reports/${r.id}`, { method: "DELETE" })
      toast.success("举报记录已删除")
      reload()
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { key: "open", label: "待处理" },
          { key: "resolved", label: "已处理" },
          { key: "dismissed", label: "已忽略" },
          { key: "all", label: "全部" },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => {
              setStatus(t.key)
              setPage(1)
            }}
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
              status === t.key ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
        <span className="ml-auto text-xs text-muted-foreground">{total} 条</span>
      </div>
      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">暂无举报</p>
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border">
          {items.map((r) => (
            <div key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
                <p className="text-[13px]">
                  <span className="font-medium">{displayName(r.reporter)}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    举报了 {r.targetType === "topic" ? "主题" : "回复"} #{r.targetId}
                  </span>
                </p>
                <p className="mt-1 break-words text-sm">{r.reason}</p>
                <p className="mt-1 text-xs text-muted-foreground">{timeAgo(r.createdAt)}</p>
              </div>
              <div className="flex h-8 shrink-0 items-center gap-1.5 self-end sm:self-auto">
                {r.status === "open" ? (
                  <>
                    <Button size="sm" variant="outline" className="h-8 rounded-lg px-3" onClick={() => act(r.id, "dismissed")}>
                      忽略
                    </Button>
                    <Button size="sm" className="h-8 rounded-lg px-3" onClick={() => act(r.id, "resolved")}>
                      已处理
                    </Button>
                  </>
                ) : (
                  <Badge variant="secondary" className="rounded-md font-normal">
                    {r.status === "resolved" ? "已处理" : "已忽略"}
                  </Badge>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 w-8 rounded-lg border-border px-0 text-muted-foreground hover:text-destructive"
                  aria-label="删除举报记录"
                  title="删除举报记录"
                  onClick={() => removeReport(r)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <Pager page={page} pages={pages} total={total} onChange={setPage} />
    </div>
  )
}

function auditActionText(action: string) {
  const map: Record<string, string> = {
    "topic.update": "编辑主题",
    "topic.delete": "删除主题",
    "topic.pin": "置顶主题",
    "topic.lock": "锁定主题",
    "topic.move": "移动主题",
    "post.update": "编辑回复",
    "post.delete": "删除回复",
    "user.create": "新增成员",
    "user.update": "编辑成员",
    "user.delete": "删除成员",
    "user.password": "重置密码",
    "report.update": "处理举报",
    "report.delete": "删除举报",
    "group.create": "新增用户组",
    "group.update": "编辑用户组",
    "group.delete": "删除用户组",
    "category.create": "新增版块",
    "category.update": "编辑版块",
    "category.delete": "删除版块",
    "tag.create": "新增标签",
    "tag.update": "编辑标签",
    "tag.delete": "删除标签",
    "emoji.create": "新增表情",
    "emoji.update": "编辑表情",
    "emoji.delete": "删除表情",
    "settings.update": "修改设置",
    "theme.update": "修改主题",
  }
  return map[action] || action
}

function auditTargetText(target: string) {
  const map: Record<string, string> = {
    topic: "主题",
    post: "回复",
    user: "成员",
    report: "举报",
    group: "用户组",
    category: "版块",
    tag: "标签",
    emoji: "表情",
  }
  return map[target] || target
}

function AuditSection() {
  const [items, setItems] = useState<AuditLog[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [q, setQ] = useState("")
  const [action, setAction] = useState("all")
  const [loading, setLoading] = useState(true)
  const size = 20

  useEffect(() => {
    let alive = true
    setLoading(true)
    const params = new URLSearchParams({ page: String(page), size: String(size) })
    if (q.trim()) params.set("q", q.trim())
    if (action !== "all") params.set("action", action)
    const timer = setTimeout(() => {
      api<{ items: AuditLog[]; total: number }>(`/admin/audit?${params.toString()}`)
        .then((d) => {
          if (!alive) return
          setItems(d.items || [])
          setTotal(d.total || 0)
        })
        .catch(() => alive && setItems([]))
        .finally(() => alive && setLoading(false))
    }, 200)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [page, q, action])

  const pages = Math.max(1, Math.ceil(total / size))
  const stamp = (v: string) => new Date(v).toLocaleString("zh-CN", { hour12: false })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value)
            setPage(1)
          }}
          aria-label="按操作类型筛选"
          className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-[12px] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none sm:w-auto"
        >
          <option value="all">全部操作</option>
          <option value="topic">主题</option>
          <option value="post">回复</option>
          <option value="report">举报</option>
          <option value="user">成员</option>
          <option value="group">用户组</option>
          <option value="category">版块</option>
          <option value="tag">标签</option>
          <option value="emoji">表情</option>
        </select>
        <div className="ml-auto flex items-center gap-2.5">
          <span className="shrink-0 text-xs text-muted-foreground">{total} 条记录</span>
          <CollapsibleSearch
            value={q}
            onChange={(v) => {
              setQ(v)
              setPage(1)
            }}
            placeholder="搜索操作、目标或详情"
            className="w-40 sm:w-56"
          />
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">暂无审计记录</p>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-border md:block">
            <div className="grid grid-cols-[9.5rem_7rem_1fr_6.5rem] items-center gap-3 border-b border-border bg-secondary/40 px-4 py-2 text-xs font-medium text-muted-foreground">
              <span>时间</span>
              <span>操作者</span>
              <span>操作与详情</span>
              <span className="text-right">对象</span>
            </div>
            <div className="divide-y divide-border">
              {items.map((log) => (
                <div key={log.id} className="grid grid-cols-[9.5rem_7rem_1fr_6.5rem] items-center gap-3 px-4 py-3">
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{stamp(log.createdAt)}</span>
                  <span className="truncate text-[13px] font-medium">{displayName(log.actor)}</span>
                  <div className="min-w-0">
                    <p className="text-[13px]">
                      {auditActionText(log.action)}
                      {log.detail && <span className="text-muted-foreground"> · {log.detail}</span>}
                    </p>
                    <p className="truncate font-mono text-[10px] text-muted-foreground/60">{log.action}</p>
                  </div>
                  <span className="text-right text-xs text-muted-foreground">
                    {auditTargetText(log.targetType)} #{log.targetId}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="divide-y divide-border rounded-xl border border-border md:hidden">
            {items.map((log) => (
              <div key={log.id} className="space-y-1.5 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium">{auditActionText(log.action)}</span>
                  <span className="font-mono text-[10px] tabular-nums text-muted-foreground">{stamp(log.createdAt)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span>{displayName(log.actor)}</span>
                  <span>·</span>
                  <span>
                    {auditTargetText(log.targetType)} #{log.targetId}
                  </span>
                </div>
                {log.detail && <p className="break-words text-xs text-muted-foreground">{log.detail}</p>}
              </div>
            ))}
          </div>
        </>
      )}

      {pages > 1 && (
        <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>
            第 {page} / {pages} 页
          </span>
          <div className="flex gap-1.5">
            <Button size="sm" variant="outline" className="h-8 rounded-lg px-3" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              上一页
            </Button>
            <Button size="sm" variant="outline" className="h-8 rounded-lg px-3" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              下一页
            </Button>
          </div>
        </div>
      )}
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
    maintenance: boolean
    deletionOpen: boolean
    timezone: string
    bannedIps: string
    blockedEmailDomains: string
    retentionDays: string
    auditRetentionDays: string
    seoTitle: string
    seoDescription: string
    seoKeywords: string
    seoImage: string
    seoTwitter: string
    seoGoogleVerify: string
    seoBingVerify: string
    seoNoindex: boolean
    visibility: string
    permalink: string
    uploads: UploadSettings
    smtp: SMTPSettings
    emailAuth: EmailAuthSettings
  }
  setSettings: (s: {
    name: string
    tagline: string
    domain: string
    avatarMode: string
    avatarCustom: string
    registrationOpen: boolean
    maintenance: boolean
    deletionOpen: boolean
    timezone: string
    bannedIps: string
    blockedEmailDomains: string
    retentionDays: string
    auditRetentionDays: string
    seoTitle: string
    seoDescription: string
    seoKeywords: string
    seoImage: string
    seoTwitter: string
    seoGoogleVerify: string
    seoBingVerify: string
    seoNoindex: boolean
    visibility: string
    permalink: string
    uploads: UploadSettings
    smtp: SMTPSettings
    emailAuth: EmailAuthSettings
  }) => void
  onSave: (e: React.FormEvent) => void
}) {
  const { site } = useApp()
  const toast = useToast()
  const [tab, setTab] = useState<"basic" | "account" | "upload" | "mail" | "seo" | "url" | "system">("basic")
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [mailTo, setMailTo] = useState("")
  const [mailTesting, setMailTesting] = useState(false)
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
  const uploads = settings.uploads || DEFAULT_UPLOAD_SETTINGS

  function setUploadScope(scope: "global" | "post" | "reply", patch: Partial<{ maxMb: number; types: string[] }>) {
    setSettings({
      ...settings,
      uploads: { ...uploads, [scope]: { ...uploads[scope], ...patch } },
    })
  }

  function toggleUploadType(scope: "global" | "post" | "reply", key: string) {
    const current = uploads[scope].types
    const next = current.includes(key) ? current.filter((t) => t !== key) : [...current, key]
    if (next.length === 0) return
    setUploadScope(scope, { types: next })
  }

  function UploadTypes({ scope, disabled }: { scope: "global" | "post" | "reply"; disabled?: boolean }) {
    const customRef = useRef<HTMLInputElement>(null)
    const options = [
      ...UPLOAD_TYPE_OPTIONS,
      ...uploads[scope].types
        .filter((key) => !UPLOAD_TYPE_OPTIONS.some((o) => o.key === key))
        .map((key) => ({ key, label: key.toUpperCase() })),
    ]
    function addCustom() {
      const key = (customRef.current?.value || "").trim().toLowerCase().replace(/^\./, "")
      if (!/^[a-z0-9]{1,10}$/.test(key)) {
        toast.error("扩展名需为 1-10 位字母或数字")
        return
      }
      if (uploads[scope].types.includes(key)) {
        if (customRef.current) customRef.current.value = ""
        return
      }
      setUploadScope(scope, { types: [...uploads[scope].types, key] })
      if (customRef.current) customRef.current.value = ""
    }
    return (
      <div className={cn("space-y-2", disabled && "pointer-events-none opacity-45")}>
        <div className="flex flex-wrap gap-1.5">
          {options.map((t) => {
            const active = uploads[scope].types.includes(t.key)
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleUploadType(scope, t.key)}
                disabled={disabled}
                className={cn(
                  "rounded-md border px-2 py-1 text-[12px] transition-colors",
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            )
          })}
        </div>
        {!disabled && (
          <div className="flex items-center gap-1.5">
            <Input
              ref={customRef}
              placeholder="自定义扩展名，如 7z"
              maxLength={10}
              className="h-8 w-40 rounded-lg text-xs"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  addCustom()
                }
              }}
            />
            <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg px-3 text-xs" onClick={addCustom}>
              添加类型
            </Button>
          </div>
        )}
      </div>
    )
  }

  const tabs = [
    { key: "basic" as const, label: "站点信息" },
    { key: "account" as const, label: "注册与头像" },
    { key: "upload" as const, label: "附件策略" },
    { key: "mail" as const, label: "邮件通知" },
    { key: "seo" as const, label: "SEO 优化" },
    { key: "url" as const, label: "地址与跳转" },
    { key: "system" as const, label: "系统信息" },
  ]

  return (
    <div className="max-w-xl">
      <div className="mb-5 flex items-center gap-1.5 overflow-x-auto border-b border-border pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "shrink-0 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
              tab === t.key ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "system" ? (
        <div className="space-y-4">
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
        <SystemUpdate />
        </div>
      ) : tab === "url" ? (
        <div className="space-y-6">
          <form onSubmit={onSave} className="space-y-4">
            <div className="space-y-2 rounded-xl border border-border p-3.5">
              <Label htmlFor="permalink">主题固定链接</Label>
              <select
                id="permalink"
                value={settings.permalink}
                onChange={(e) => setSettings({ ...settings, permalink: e.target.value })}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <option value="default">/t/{"{id}"} — 简洁（默认）</option>
                <option value="archives">/archives/{"{id}"}.html — 归档样式</option>
                <option value="thread">/thread-{"{id}"}.html — 论坛样式</option>
                <option value="topic">/topic/{"{id}"} — 目录样式</option>
              </select>
              <p className="text-xs text-muted-foreground">
                伪静态地址不依赖服务器重写规则，由 Tide 直接响应；旧地址仍可访问并自动规范到新地址。修改后 sitemap、RSS 与分享链接会同步更新。
              </p>
            </div>
            <Button type="submit" className="h-9 rounded-lg px-4 text-[13px]">
              保存设置
            </Button>
          </form>
          <div className="border-t border-border pt-6">
            <UrlSection />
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
                <p className="text-xs text-muted-foreground">用于生成分享链接与邮件中的绝对地址；启用邮箱验证或密码找回时需配置 HTTPS 域名。</p>
              </div>
            </>
          ) : tab === "upload" ? (
            <div className="space-y-6">
              <div className="rounded-xl border border-border bg-secondary/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
                全局策略对所有上传生效。发帖与回复默认继承全局；关闭继承后可单独收紧，单项上限与类型不得超过全局，保存时会自动收敛。
              </div>

              <div className="space-y-3 rounded-xl border border-border p-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium">全局上限</div>
                    <p className="mt-0.5 text-xs text-muted-foreground">允许上传的单个文件最大体积。</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      value={uploads.global.maxMb}
                      onChange={(e) => setUploadScope("global", { maxMb: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })}
                      className="w-20 text-center"
                    />
                    <span className="text-xs text-muted-foreground">MB</span>
                  </div>
                </div>
                <div className="h-px bg-border" />
                <div className="space-y-2">
                  <div className="text-sm font-medium">允许的文件类型</div>
                  <UploadTypes scope="global" />
                </div>
              </div>

              {([
                { scope: "post" as const, title: "发帖附件", inheritKey: "postInherit" as const, desc: "主题正文与编辑时可上传的文件。" },
                { scope: "reply" as const, title: "回复附件", inheritKey: "replyInherit" as const, desc: "回复与评论时可上传的文件。" },
              ]).map((item) => {
                const inherit = uploads[item.inheritKey]
                return (
                  <div key={item.scope} className="space-y-3 rounded-xl border border-border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium">{item.title}</div>
                        <p className="mt-0.5 text-xs text-muted-foreground">{item.desc}</p>
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={inherit}
                          onChange={(e) =>
                            setSettings({ ...settings, uploads: { ...uploads, [item.inheritKey]: e.target.checked } })
                          }
                          className="size-4 rounded border-border accent-[var(--primary)]"
                        />
                        继承全局
                      </label>
                    </div>
                    <div className={cn("space-y-3", inherit && "opacity-55")}>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-xs text-muted-foreground">
                          {inherit ? `跟随全局 ${uploads.global.maxMb}MB` : "自定义上限"}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Input
                            type="number"
                            min={1}
                            max={uploads.global.maxMb}
                            value={inherit ? uploads.global.maxMb : uploads[item.scope].maxMb}
                            disabled={inherit}
                            onChange={(e) =>
                              setUploadScope(item.scope, {
                                maxMb: Math.max(1, Math.min(uploads.global.maxMb, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-20 text-center"
                          />
                          <span className="text-xs text-muted-foreground">MB</span>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <span className="text-xs text-muted-foreground">
                          {inherit ? "跟随全局类型" : "仅可在全局范围内收紧类型"}
                        </span>
                        <UploadTypes scope={inherit ? "global" : item.scope} disabled={inherit} />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : tab === "mail" ? (
            <div className="space-y-6">
              <div className="rounded-xl border border-border bg-secondary/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
                配置 SMTP 后可用于发送注册欢迎邮件与系统通知。密码保存在数据库中，仅管理员可修改；留空表示保持原密码不变。
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border p-4">
                <div>
                  <div className="text-sm font-medium">启用邮件通知</div>
                  <p className="mt-0.5 text-xs text-muted-foreground">关闭后系统不会主动发送任何邮件。</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.smtp.enabled}
                  onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, enabled: e.target.checked } })}
                  className="size-4 rounded border-border accent-[var(--primary)]"
                />
              </label>

              <div className="space-y-3 rounded-xl border border-border p-4">
                <div>
                  <div className="text-sm font-medium">账号邮件流程</div>
                  <p className="mt-0.5 text-xs text-muted-foreground">启用前需要配置并开启 SMTP、设置 HTTPS 站点域名。已有账号不会被邮箱验证开关锁定。</p>
                </div>
                <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg bg-secondary/30 p-3">
                  <div>
                    <div className="text-sm font-medium">新注册账号邮箱验证</div>
                    <p className="mt-0.5 text-xs text-muted-foreground">新账号验证前无法登录，验证邮件有效期 24 小时。</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.emailAuth.registrationVerification}
                    onChange={(e) => setSettings({ ...settings, emailAuth: { ...settings.emailAuth, registrationVerification: e.target.checked } })}
                    className="size-4 rounded border-border accent-[var(--primary)]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg bg-secondary/30 p-3">
                  <div>
                    <div className="text-sm font-medium">邮件找回密码</div>
                    <p className="mt-0.5 text-xs text-muted-foreground">重置链接有效期 1 小时，成功后撤销该账号的所有会话。</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.emailAuth.passwordReset}
                    onChange={(e) => setSettings({ ...settings, emailAuth: { ...settings.emailAuth, passwordReset: e.target.checked } })}
                    className="size-4 rounded border-border accent-[var(--primary)]"
                  />
                </label>
                <div className="flex items-center justify-between gap-4 rounded-lg border border-dashed border-border p-3 opacity-65">
                  <div>
                    <div className="text-sm font-medium">私信邮件提醒</div>
                    <p className="mt-0.5 text-xs text-muted-foreground">私信功能上线后提供此设置。</p>
                  </div>
                  <input type="checkbox" disabled aria-label="私信邮件提醒，等待私信功能上线" className="size-4 rounded border-border" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">SMTP 服务器</span>
                  <Input
                    value={settings.smtp.host}
                    onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, host: e.target.value } })}
                    placeholder="smtp.example.com"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">端口</span>
                  <Input
                    type="number"
                    min={1}
                    max={65535}
                    value={settings.smtp.port}
                    onChange={(e) =>
                      setSettings({ ...settings, smtp: { ...settings.smtp, port: Math.max(1, Math.min(65535, Number(e.target.value) || 1)) } })
                    }
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">加密方式</span>
                  <select
                    value={settings.smtp.encryption}
                    onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, encryption: e.target.value } })}
                    className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring/35 focus-visible:outline-none"
                  >
                    <option value="ssl">SSL（通常 465）</option>
                    <option value="starttls">STARTTLS（通常 587）</option>
                    <option value="none">不加密（内网 25）</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">发件人名称</span>
                  <Input
                    value={settings.smtp.fromName}
                    onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, fromName: e.target.value } })}
                    placeholder="Tide"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">SMTP 用户名</span>
                  <Input
                    value={settings.smtp.username}
                    onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, username: e.target.value } })}
                    placeholder="通常为邮箱地址"
                    autoComplete="off"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">SMTP 密码</span>
                  <Input
                    type="password"
                    value={settings.smtp.password}
                    onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, password: e.target.value } })}
                    placeholder={settings.smtp.hasPassword ? "已设置，留空保持不变" : "邮箱授权码或密码"}
                    autoComplete="new-password"
                  />
                </label>
                <label className="space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-medium text-muted-foreground">发件邮箱</span>
                  <Input
                    value={settings.smtp.from}
                    onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, from: e.target.value } })}
                    placeholder="留空则使用 SMTP 用户名"
                  />
                </label>
              </div>

              <div className="space-y-2 rounded-xl border border-dashed border-border p-4">
                <div className="text-sm font-medium">发送测试邮件</div>
                <p className="text-xs text-muted-foreground">测试使用已保存的配置，修改后请先保存设置。</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={mailTo}
                    onChange={(e) => setMailTo(e.target.value)}
                    placeholder="收件邮箱，留空发送到当前管理员邮箱"
                    className="h-9 flex-1 text-[13px]"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={mailTesting}
                    className="h-9 rounded-lg px-4"
                    onClick={async () => {
                      setMailTesting(true)
                      try {
                        await api("/admin/settings/mail/test", { method: "POST", json: { to: mailTo.trim() } })
                        toast.success("测试邮件已发送，请检查收件箱")
                      } catch (e: any) {
                        toast.error(e.message || "发送失败")
                      } finally {
                        setMailTesting(false)
                      }
                    }}
                  >
                    {mailTesting ? "发送中…" : "发送测试"}
                  </Button>
                </div>
              </div>
            </div>
          ) : tab === "seo" ? (
            <>
              <div className="rounded-xl border border-border bg-secondary/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
                搜索引擎会读取以下信息。站点已自动提供 <span className="font-mono">/robots.txt</span>、<span className="font-mono">/sitemap.xml</span>、<span className="font-mono">/llms.txt</span> 与 <span className="font-mono">/feed.xml</span>。
              </div>
              <div className="space-y-2">
                <Label htmlFor="seoTitle">SEO 标题</Label>
                <Input
                  id="seoTitle"
                  value={settings.seoTitle}
                  onChange={(e) => setSettings({ ...settings, seoTitle: e.target.value })}
                  placeholder={settings.name || "留空使用站点名称"}
                  maxLength={120}
                />
                <p className="text-xs text-muted-foreground">用于首页标题与搜索结果，建议 30-60 字。</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="seoDescription">SEO 描述</Label>
                <Textarea
                  id="seoDescription"
                  value={settings.seoDescription}
                  onChange={(e) => setSettings({ ...settings, seoDescription: e.target.value })}
                  placeholder="一句话说明这个社区讨论什么"
                  rows={3}
                  maxLength={300}
                />
                <p className="text-right text-xs text-muted-foreground">{settings.seoDescription.length}/300</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="seoKeywords">关键词</Label>
                <Input
                  id="seoKeywords"
                  value={settings.seoKeywords}
                  onChange={(e) => setSettings({ ...settings, seoKeywords: e.target.value })}
                  placeholder="社区,论坛,技术,讨论（逗号分隔）"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="seoImage">社交分享封面</Label>
                <Input
                  id="seoImage"
                  value={settings.seoImage}
                  onChange={(e) => setSettings({ ...settings, seoImage: e.target.value })}
                  placeholder="/uploads/2026/01/cover.png 或 https://..."
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="seoTwitter">Twitter 账号</Label>
                  <Input
                    id="seoTwitter"
                    value={settings.seoTwitter}
                    onChange={(e) => setSettings({ ...settings, seoTwitter: e.target.value })}
                    placeholder="@tide"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="seoGoogleVerify">Google 验证码</Label>
                  <Input
                    id="seoGoogleVerify"
                    value={settings.seoGoogleVerify}
                    onChange={(e) => setSettings({ ...settings, seoGoogleVerify: e.target.value })}
                    placeholder="google-site-verification 内容"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="seoBingVerify">Bing 验证码</Label>
                  <Input
                    id="seoBingVerify"
                    value={settings.seoBingVerify}
                    onChange={(e) => setSettings({ ...settings, seoBingVerify: e.target.value })}
                    placeholder="msvalidate.01 内容"
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3.5">
                <input
                  type="checkbox"
                  checked={settings.seoNoindex}
                  onChange={(e) => setSettings({ ...settings, seoNoindex: e.target.checked })}
                  className="mt-0.5 size-4 rounded border-border accent-[var(--primary)]"
                />
                <span>
                  <span className="block text-sm font-medium">阻止搜索引擎收录</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">开启后所有页面返回 noindex，适合仍在调试的站点。</span>
                </span>
              </label>
            </>
          ) : (
            <>
              <div className="space-y-2 rounded-xl border border-border p-3.5">
                <Label htmlFor="contentVisibility">默认内容可见范围</Label>
                <select
                  id="contentVisibility"
                  value={settings.visibility}
                  onChange={(e) => setSettings({ ...settings, visibility: e.target.value })}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <option value="public">公开 — 所有人可见，搜索引擎可收录</option>
                  <option value="login">登录可见 — 游客仅见标题</option>
                  <option value="reply">回复可见 — 回复后才能查看全文</option>
                </select>
                <p className="text-xs text-muted-foreground">作为新主题默认值，作者发帖时仍可单独调整。</p>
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
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
                <input
                  type="checkbox"
                  checked={settings.maintenance}
                  onChange={(e) => setSettings({ ...settings, maintenance: e.target.checked })}
                  className="mt-0.5 size-4 rounded border-border accent-[var(--primary)]"
                />
                <span>
                  <span className="block text-sm font-medium">维护模式</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">开启后非管理员 API 请求返回 503，站点信息与登录保持可用，便于安全升级。</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3.5">
                <input
                  type="checkbox"
                  checked={settings.deletionOpen}
                  onChange={(e) => setSettings({ ...settings, deletionOpen: e.target.checked })}
                  className="mt-0.5 size-4 rounded border-border accent-[var(--primary)]"
                />
                <span>
                  <span className="block text-sm font-medium">开放自助注销申请</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">开启后用户可在「设置」提交注销申请，由管理员在「社区 - 注销审核」审批后执行。</span>
                </span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="timezone">站点时区</Label>
                  <input id="timezone" value={settings.timezone} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} placeholder="Asia/Shanghai" className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:outline-none" />
                  <p className="text-xs text-muted-foreground">签到与统计按此时区计算，例如 Asia/Shanghai、UTC。</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="retentionDays">软删除保留天数</Label>
                  <input id="retentionDays" value={settings.retentionDays} onChange={(e) => setSettings({ ...settings, retentionDays: e.target.value })} placeholder="0 = 永久保留" className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:outline-none" />
                  <p className="text-xs text-muted-foreground">到期自动物理清理，0 表示永久保留。</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bannedIps">IP 封禁列表</Label>
                  <input id="bannedIps" value={settings.bannedIps} onChange={(e) => setSettings({ ...settings, bannedIps: e.target.value })} placeholder="1.2.3.4,10.0.*" className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:outline-none" />
                  <p className="text-xs text-muted-foreground">逗号分隔，支持 10.0.* 通配段。</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="blockedEmailDomains">邮箱域名黑名单</Label>
                  <input id="blockedEmailDomains" value={settings.blockedEmailDomains} onChange={(e) => setSettings({ ...settings, blockedEmailDomains: e.target.value })} placeholder="tempmail.com,*.spam.ru" className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:outline-none" />
                  <p className="text-xs text-muted-foreground">注册时拦截，支持通配后缀。</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="auditRetentionDays">审计日志保留天数</Label>
                  <input id="auditRetentionDays" value={settings.auditRetentionDays} onChange={(e) => setSettings({ ...settings, auditRetentionDays: e.target.value })} placeholder="365" className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:outline-none" />
                  <p className="text-xs text-muted-foreground">到期自动清理，默认 365 天。</p>
                </div>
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
                        src={`/avatars/tide/${i}.png`}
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

type DeletionRequest = {
  id: number
  userId: number
  reason: string
  status: string
  createdAt: string
  handledAt?: string
  user?: { id: number; nickname: string; username?: string; avatar: string }
}

function DeletionRequestsSection() {
  const toast = useToast()
  const size = 20
  const [view, setView] = useState<"open" | "handled">("open")
  const [items, setItems] = useState<DeletionRequest[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState<number | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const pages = Math.max(1, Math.ceil(total / size))

  useEffect(() => {
    let alive = true
    setLoading(true)
    api<{ items: DeletionRequest[]; total: number }>(`/admin/deletion-requests?status=${view}&page=${page}&size=${size}`)
      .then((res) => {
        if (!alive) return
        setItems(res.items || [])
        setTotal(res.total || 0)
      })
      .catch((err) => alive && toast.error(err instanceof Error ? err.message : "加载失败"))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [view, page, reloadKey, toast])

  function reload() {
    setReloadKey((k) => k + 1)
  }

  async function act(id: number, action: "approve" | "reject") {
    if (action === "approve" && !window.confirm("确定批准注销吗？该用户身份将被匿名化，全部登录被吊销，此操作不可恢复。")) {
      return
    }
    setActing(id)
    try {
      await api(`/admin/deletion-requests/${id}`, { method: "POST", json: { action } })
      toast.success(action === "approve" ? "已批准并执行注销" : "已驳回申请")
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败")
    } finally {
      setActing(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          共 {total} 条{view === "open" ? "待审批申请" : "历史记录"}。
        </p>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
            {[
              { key: "open" as const, label: "待审批" },
              { key: "handled" as const, label: "历史记录" },
            ].map((t) => (
              <button
                key={t.key}
                onClick={() => {
                  setView(t.key)
                  setPage(1)
                }}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-[12px] transition-colors",
                  view === t.key ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={reload}>
            刷新
          </Button>
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {view === "open" ? "暂无待审批的注销申请。" : "暂无历史记录。"}
        </p>
      ) : view === "open" ? (
        <div className="space-y-3">
          {items.map((r) => (
            <div key={r.id} className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <UserAvatar user={r.user} className="size-7" />
                    <span className="font-medium">{r.user?.nickname || `UID ${r.userId}`}</span>
                    <Badge variant="outline" className="text-amber-600">待审批</Badge>
                  </div>
                  {r.reason && <p className="mt-2 text-sm text-muted-foreground">理由：{r.reason}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">提交于 {new Date(r.createdAt).toLocaleString()}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="outline" className="border-destructive/50 text-destructive hover:bg-destructive/10" disabled={acting === r.id} onClick={() => act(r.id, "approve")}>
                    批准注销
                  </Button>
                  <Button size="sm" variant="outline" disabled={acting === r.id} onClick={() => act(r.id, "reject")}>
                    驳回
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
              <div className="flex items-center gap-2">
                <UserAvatar user={r.user} className="size-6" />
                <span>{r.user?.nickname || `UID ${r.userId}`}</span>
                <Badge variant={r.status === "approved" ? "secondary" : "outline"}>{r.status === "approved" ? "已注销" : "已驳回"}</Badge>
              </div>
              <span className="text-xs text-muted-foreground">{r.handledAt ? new Date(r.handledAt).toLocaleString() : ""}</span>
            </div>
          ))}
        </div>
      )}

      <Pager page={page} pages={pages} total={total} onChange={setPage} />
    </div>
  )
}
