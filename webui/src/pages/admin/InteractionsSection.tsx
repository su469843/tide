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

const selectClass = "h-10 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"

function Switch({
  checked,
  disabled,
  onChange,
  title,
  desc,
}: {
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
  title: string
  desc?: string
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        {desc && <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-foreground" : "bg-secondary"}`}
      >
        <span
          className={`absolute top-0.5 size-5 rounded-full bg-background shadow-sm transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`}
        />
      </button>
    </div>
  )
}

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
    <Tabs defaultValue="overview" className="space-y-4">
      <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-xl bg-secondary/60 p-1">
        <TabsTrigger value="overview" className="w-full gap-1.5 py-2">
          <BarChart3 className="size-4" /> 概览
        </TabsTrigger>
        <TabsTrigger value="checkin" className="w-full gap-1.5 py-2">
          <CalendarCheck className="size-4" /> 签到设置
        </TabsTrigger>
        <TabsTrigger value="tasks" className="w-full gap-1.5 py-2">
          <ListChecks className="size-4" /> 互动任务
        </TabsTrigger>
      </TabsList>

      <TabsContent value="overview" className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "今日签到", value: data.today.checkin, icon: CalendarCheck },
            { label: "今日发帖", value: data.today.topics, icon: FileText },
            { label: "今日回复", value: data.today.posts, icon: MessageSquare },
            { label: "累计积分", value: data.total.points, icon: Sparkles },
          ].map((s) => (
            <div key={s.label} className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-4">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <p className="mt-1.5 text-2xl font-semibold tabular-nums">{s.value}</p>
              </div>
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-muted-foreground">
                <s.icon className="size-4" />
              </span>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-medium">近 14 天互动</div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-foreground" /> 签到
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-foreground/45" /> 发帖
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-foreground/20" /> 回复
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="size-3.5" /> 累计 {data.total.users}
              </span>
            </div>
          </div>
          <div className="flex h-32 items-end gap-1 sm:gap-1.5">
            {data.days.map((d) => (
              <div
                key={d.day}
                className="flex h-full flex-1 flex-col justify-end gap-0.5"
                title={`${d.day} 签到 ${d.checkin} · 发帖 ${d.topics} · 回复 ${d.posts}`}
              >
                <div className="rounded-sm bg-foreground" style={{ height: `${(d.checkin / maxDay) * 100}%` }} />
                <div className="rounded-sm bg-foreground/45" style={{ height: `${(d.topics / maxDay) * 100}%` }} />
                <div className="rounded-sm bg-foreground/20" style={{ height: `${(d.posts / maxDay) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-muted-foreground">
            <span>{data.days[0]?.day}</span>
            <span>{data.days[data.days.length - 1]?.day}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-1 text-sm font-medium">最近签到</div>
          <div className="divide-y divide-border">
            {data.recent.length === 0 && <p className="py-3 text-xs text-muted-foreground">暂无签到记录。</p>}
            {data.recent.map((c) => (
              <div key={c.id} className="flex items-center gap-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{c.user?.nickname || `用户 #${c.userId}`}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground sm:hidden">{c.day}</p>
                </div>
                <span className="hidden text-xs text-muted-foreground sm:inline">{c.day}</span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">连续 {c.streak} 天</span>
                <span className="w-12 shrink-0 text-right text-xs font-medium tabular-nums">+{c.points}</span>
              </div>
            ))}
          </div>
        </div>
      </TabsContent>

      <TabsContent value="checkin" className="space-y-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <Switch
            checked={data.settings.enabled}
            disabled={saving}
            onChange={(next) => saveSettings({ enabled: next })}
            title="每日签到"
            desc="关闭后成员无法签到，也不会发放签到积分。"
          />
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-sm font-medium">签到规则</div>
          <p className="mt-0.5 text-xs text-muted-foreground">连续签到按天叠加奖励，可设置封顶倍数。</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-xs">签到方式</Label>
              <select
                value={data.settings.mode}
                disabled={saving}
                onChange={(e) => saveSettings({ mode: e.target.value as Settings["mode"] })}
                className={selectClass}
              >
                <option value="auto">访问时自动签到</option>
                <option value="manual">用户手动签到</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">基础积分</Label>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={1000}
                className="h-10"
                value={data.settings.points}
                onChange={(e) => setData({ ...data, settings: { ...data.settings, points: Number(e.target.value) } })}
                onBlur={() => saveSettings({})}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">连续加成</Label>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                className="h-10"
                value={data.settings.streakBonus}
                onChange={(e) => setData({ ...data, settings: { ...data.settings, streakBonus: Number(e.target.value) } })}
                onBlur={() => saveSettings({})}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">加成封顶倍数</Label>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={60}
                className="h-10"
                value={data.settings.maxStreakMult}
                onChange={(e) => setData({ ...data, settings: { ...data.settings, maxStreakMult: Number(e.target.value) } })}
                onBlur={() => saveSettings({})}
              />
            </div>
          </div>
          <div className="mt-4 border-t border-border pt-4">
            <Switch
              checked={data.settings.captchaOn}
              disabled={saving}
              onChange={(next) => saveSettings({ captchaOn: next })}
              title="签到时行为验证"
              desc="开启后签到需要完成一次本地位图验证，降低脚本刷分。"
            />
          </div>
        </div>
      </TabsContent>

      <TabsContent value="tasks" className="space-y-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-sm font-medium">新增任务</div>
          <p className="mt-0.5 text-xs text-muted-foreground">任务在用户签到时结算，达标后自动发放积分。</p>
          <form onSubmit={createTask} className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1fr)_120px_100px_100px_120px_auto] lg:items-end">
            <div className="col-span-2 space-y-1.5 lg:col-span-1">
              <Label className="text-xs">任务标题</Label>
              <Input
                className="h-10"
                placeholder="例如：每日签到"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">任务类型</Label>
              <select value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })} className={selectClass}>
                {ACTIONS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">周期</Label>
              <select value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} className={selectClass}>
                <option value="daily">每日</option>
                <option value="once">一次</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">目标次数</Label>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                className="h-10"
                value={form.goal}
                onChange={(e) => setForm({ ...form, goal: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">奖励积分</Label>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                className="h-10"
                value={form.reward}
                onChange={(e) => setForm({ ...form, reward: Number(e.target.value) })}
              />
            </div>
            <Button type="submit" className="col-span-2 h-10 lg:col-span-1" disabled={creating}>
              <Plus className="size-4" /> 新增
            </Button>
          </form>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-1 text-sm font-medium">任务列表</div>
          <div className="divide-y divide-border">
            {data.tasks.length === 0 && <p className="py-3 text-xs text-muted-foreground">还没有任务，先创建一个签到或发帖任务。</p>}
            {data.tasks.map((t) => (
              <div key={t.id} className="flex items-start gap-3 py-3 text-sm">
                <button
                  type="button"
                  onClick={() => toggleTask(t)}
                  className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] transition-colors ${t.enabled ? "bg-emerald-500/10 text-emerald-600" : "bg-secondary text-muted-foreground"}`}
                >
                  {t.enabled ? "启用" : "停用"}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{t.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {ACTIONS.find((a) => a.value === t.action)?.label} {t.goal} 次 · {t.period === "once" ? "一次" : "每日"} · +{t.reward} 积分
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeTask(t)}
                  aria-label={`删除任务 ${t.title}`}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </TabsContent>
    </Tabs>
  )
}
