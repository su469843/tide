import { useEffect, useState } from "react"
import { BarChart3, CalendarCheck, ListChecks, MessageSquare, Plus, Trash2, FileText, Users, Sparkles } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/Spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/components/Toast"

interface Task {
  id: number
  title: string
  action: string
  goal: number
  reward: number
  period: string
  enabled: boolean
  position: number
}

interface Settings {
  enabled: boolean
  mode: "auto" | "manual"
  points: number
  streakBonus: number
  captchaOn: boolean
  maxStreakMult: number
}

interface CheckIn {
  id: number
  userId: number
  day: string
  points: number
  streak: number
  user?: { nickname: string }
}

interface Stats {
  settings: Settings
  tasks: Task[]
  recent: CheckIn[]
  days: { day: string; checkin: number; topics: number; posts: number }[]
  today: { checkin: number; topics: number; posts: number; users: number; points: number }
  total: { checkin: number; topics: number; posts: number; users: number; points: number }
}

const ACTIONS: { value: string; label: string }[] = [
  { value: "checkin", label: "签到" },
  { value: "topic", label: "发帖" },
  { value: "reply", label: "回复" },
]

const EMPTY_TASK = { title: "", action: "checkin", goal: 1, reward: 1, period: "daily", enabled: true, position: 0 }

export function InteractionsSection() {
  const toast = useToast()
  const [data, setData] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(EMPTY_TASK)
  const [creating, setCreating] = useState(false)

  const load = () => {
    setLoading(true)
    api<Stats>("/admin/interactions")
      .then(setData)
      .catch((e) => toast.error(e.message || "加载互动数据失败"))
      .finally(() => setLoading(false))
  }
  useEffect(load, [])

  async function saveSettings(patch: Partial<Settings>) {
    if (!data) return
    const next = { ...data.settings, ...patch }
    setData({ ...data, settings: next })
    setSaving(true)
    try {
      await api("/admin/interactions/settings", { method: "PUT", json: next })
      toast.success("签到配置已保存")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
      load()
    } finally {
      setSaving(false)
    }
  }

  async function createTask(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    try {
      await api("/admin/interactions/tasks", { method: "POST", json: form })
      setForm(EMPTY_TASK)
      toast.success("任务已创建")
      load()
    } catch (e: any) {
      toast.error(e.message || "创建失败")
    } finally {
      setCreating(false)
    }
  }

  async function toggleTask(task: Task) {
    try {
      await api(`/admin/interactions/tasks/${task.id}`, { method: "PUT", json: { ...task, enabled: !task.enabled } })
      load()
    } catch (e: any) {
      toast.error(e.message || "更新失败")
    }
  }

  async function removeTask(task: Task) {
    if (!confirm(`删除任务「${task.title}」？`)) return
    try {
      await api(`/admin/interactions/tasks/${task.id}`, { method: "DELETE" })
      toast.success("任务已删除")
      load()
    } catch (e: any) {
      toast.error(e.message || "删除失败")
    }
  }

  if (loading && !data) return <Spinner />
  if (!data) return null

  const maxDay = Math.max(1, ...data.days.map((d) => d.checkin + d.topics + d.posts))

  return (
    <Tabs defaultValue="overview" className="space-y-5">
      <TabsList className="h-auto w-max min-w-full flex-nowrap justify-start overflow-x-auto rounded-xl bg-secondary/60 p-1">
        <TabsTrigger value="overview" className="shrink-0 gap-1.5">
          <BarChart3 className="size-3.5" /> 概览
        </TabsTrigger>
        <TabsTrigger value="checkin" className="shrink-0 gap-1.5">
          <CalendarCheck className="size-3.5" /> 签到设置
        </TabsTrigger>
        <TabsTrigger value="tasks" className="shrink-0 gap-1.5">
          <ListChecks className="size-3.5" /> 互动任务
        </TabsTrigger>
      </TabsList>

      <TabsContent value="overview" className="space-y-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "今日签到", value: data.today.checkin, icon: CalendarCheck },
            { label: "今日发帖", value: data.today.topics, icon: FileText },
            { label: "今日回复", value: data.today.posts, icon: MessageSquare },
            { label: "累计积分", value: data.total.points, icon: Sparkles },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <s.icon className="size-3.5" />
                {s.label}
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums">{s.value}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-medium">近 14 天互动</div>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Users className="size-3.5" /> 累计签到用户 {data.total.users}
            </span>
          </div>
          <div className="flex h-28 items-end gap-1.5">
            {data.days.map((d) => (
              <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end gap-0.5" title={`${d.day} 签到 ${d.checkin} · 发帖 ${d.topics} · 回复 ${d.posts}`}>
                <div className="rounded-sm bg-foreground/80" style={{ height: `${(d.checkin / maxDay) * 100}%` }} />
                <div className="rounded-sm bg-foreground/35" style={{ height: `${(d.topics / maxDay) * 100}%` }} />
                <div className="rounded-sm bg-foreground/15" style={{ height: `${(d.posts / maxDay) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-muted-foreground">
            <span>{data.days[0]?.day}</span>
            <span>{data.days[data.days.length - 1]?.day}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 text-sm font-medium">最近签到</div>
          <div className="divide-y divide-border">
            {data.recent.length === 0 && <p className="py-3 text-xs text-muted-foreground">暂无签到记录。</p>}
            {data.recent.map((c) => (
              <div key={c.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{c.user?.nickname || `用户 #${c.userId}`}</span>
                <span className="hidden text-xs text-muted-foreground sm:inline">{c.day}</span>
                <span className="text-xs tabular-nums">连续 {c.streak} 天</span>
                <span className="w-12 text-right text-xs tabular-nums">+{c.points}</span>
              </div>
            ))}
          </div>
        </div>
      </TabsContent>

      <TabsContent value="checkin">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium">每日签到</div>
              <p className="mt-0.5 text-xs text-muted-foreground">连续签到按天叠加奖励，可设置封顶倍数。</p>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={data.settings.enabled}
                disabled={saving}
                onChange={(e) => saveSettings({ enabled: e.target.checked })}
              />
              启用签到
            </label>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-xs">签到方式</Label>
              <select
                value={data.settings.mode}
                disabled={saving}
                onChange={(e) => saveSettings({ mode: e.target.value as Settings["mode"] })}
                className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
              >
                <option value="auto">访问时自动签到</option>
                <option value="manual">用户手动签到</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">基础积分</Label>
              <Input
                type="number"
                min={0}
                max={1000}
                value={data.settings.points}
                onChange={(e) => setData({ ...data, settings: { ...data.settings, points: Number(e.target.value) } })}
                onBlur={() => saveSettings({})}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">连续加成</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={data.settings.streakBonus}
                onChange={(e) => setData({ ...data, settings: { ...data.settings, streakBonus: Number(e.target.value) } })}
                onBlur={() => saveSettings({})}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">加成封顶倍数</Label>
              <Input
                type="number"
                min={0}
                max={60}
                value={data.settings.maxStreakMult}
                onChange={(e) => setData({ ...data, settings: { ...data.settings, maxStreakMult: Number(e.target.value) } })}
                onBlur={() => saveSettings({})}
              />
            </div>
            <label className="flex items-center gap-2 pt-1 text-xs text-muted-foreground sm:col-span-2 lg:col-span-1">
              <input
                type="checkbox"
                checked={data.settings.captchaOn}
                disabled={saving}
                onChange={(e) => saveSettings({ captchaOn: e.target.checked })}
              />
              签到时验证
            </label>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="tasks" className="space-y-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-sm font-medium">新增任务</div>
          <p className="mt-0.5 text-xs text-muted-foreground">任务在用户签到时结算，达标后自动发放积分。</p>
          <form onSubmit={createTask} className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_110px_90px_90px_110px_auto]">
            <Input placeholder="任务标题" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            <select
              value={form.action}
              onChange={(e) => setForm({ ...form, action: e.target.value })}
              className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
            >
              {ACTIONS.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
            <Input type="number" min={1} title="目标次数" value={form.goal} onChange={(e) => setForm({ ...form, goal: Number(e.target.value) })} />
            <Input type="number" min={0} title="奖励积分" value={form.reward} onChange={(e) => setForm({ ...form, reward: Number(e.target.value) })} />
            <select
              value={form.period}
              onChange={(e) => setForm({ ...form, period: e.target.value })}
              className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
            >
              <option value="daily">每日</option>
              <option value="once">一次</option>
            </select>
            <Button type="submit" size="sm" disabled={creating}>
              <Plus className="size-3.5" /> 新增
            </Button>
          </form>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 text-sm font-medium">任务列表</div>
          <div className="divide-y divide-border">
            {data.tasks.length === 0 && <p className="py-3 text-xs text-muted-foreground">还没有任务，先创建一个签到或发帖任务。</p>}
            {data.tasks.map((t) => (
              <div key={t.id} className="flex items-center gap-3 py-2.5 text-sm">
                <button
                  type="button"
                  onClick={() => toggleTask(t)}
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${t.enabled ? "bg-emerald-500/10 text-emerald-600" : "bg-secondary text-muted-foreground"}`}
                >
                  {t.enabled ? "启用" : "停用"}
                </button>
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  {ACTIONS.find((a) => a.value === t.action)?.label} {t.goal} 次 · {t.period === "once" ? "一次" : "每日"} · +{t.reward}
                </span>
                <button type="button" onClick={() => removeTask(t)} className="shrink-0 text-muted-foreground transition-colors hover:text-destructive">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </TabsContent>
    </Tabs>
  )
}
