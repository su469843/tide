import { useEffect, useState } from "react"
import { Database, Loader2, RefreshCw, Zap } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/components/Toast"

type CacheConfig = {
  driver: "memory" | "redis" | "none"
  addr: string
  password?: string
  hasPassword: boolean
  db: number
  ttl: number
  active?: string
}

const DEFAULT: CacheConfig = { driver: "memory", addr: "127.0.0.1:6379", password: "", hasPassword: false, db: 0, ttl: 10 }

export function CacheSection() {
  const toast = useToast()
  const [cfg, setCfg] = useState<CacheConfig>(DEFAULT)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [flushing, setFlushing] = useState(false)

  useEffect(() => {
    api<CacheConfig>("/admin/cache")
      .then((data) => setCfg({ ...DEFAULT, ...data, password: "" }))
      .catch((e) => toast.error(e.message || "加载失败"))
      .finally(() => setLoading(false))
  }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await api("/admin/cache", { method: "PUT", json: cfg })
      const data = await api<CacheConfig>("/admin/cache")
      setCfg({ ...DEFAULT, ...data, password: "" })
      toast.success("缓存配置已保存")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  async function test() {
    setTesting(true)
    try {
      const res = await api<{ ok: boolean; error?: string; driver?: string }>("/admin/cache/test", { method: "POST", json: cfg })
      if (res.ok) toast.success(`连接正常${res.driver ? ` · ${res.driver}` : ""}`)
      else toast.error(res.error || "连接失败")
    } catch (e: any) {
      toast.error(e.message || "连接失败")
    } finally {
      setTesting(false)
    }
  }

  async function flush() {
    if (!window.confirm("确定清空当前缓存吗？清空后短时间内的热点数据会重新生成。")) return
    setFlushing(true)
    try {
      const res = await api<{ cleared: number }>("/admin/cache/flush", { method: "POST" })
      toast.success(`已清理 ${res.cleared} 个缓存键`)
    } catch (e: any) {
      toast.error(e.message || "清理失败")
    } finally {
      setFlushing(false)
    }
  }

  if (loading) return <p className="py-10 text-center text-sm text-muted-foreground">加载中…</p>

  return (
    <form onSubmit={save} className="max-w-[680px] space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">缓存配置</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">热点版块、站点信息与访问计数会进入缓存；Redis 适合多实例部署。</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: "memory", label: "进程内存", desc: "零依赖，单机首选" },
          { key: "redis", label: "Redis", desc: "多实例共享，需可用服务" },
          { key: "none", label: "关闭缓存", desc: "始终读取数据库" },
        ].map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setCfg({ ...cfg, driver: opt.key as CacheConfig["driver"] })}
            className={
              "flex-1 rounded-xl border p-3 text-left transition-colors " +
              (cfg.driver === opt.key ? "border-foreground bg-secondary/60" : "border-border hover:border-foreground/30")
            }
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              {opt.key === "redis" ? <Database className="size-4" /> : <Zap className="size-4" />}
              {opt.label}
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">{opt.desc}</span>
          </button>
        ))}
      </div>

      {cfg.driver === "redis" && (
        <div className="space-y-4 rounded-xl border border-border p-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <div className="space-y-2">
              <Label htmlFor="cacheAddr">Redis 地址</Label>
              <Input id="cacheAddr" value={cfg.addr} onChange={(e) => setCfg({ ...cfg, addr: e.target.value })} placeholder="127.0.0.1:6379" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cacheDb">数据库</Label>
              <Input id="cacheDb" type="number" min={0} max={15} value={cfg.db} onChange={(e) => setCfg({ ...cfg, db: Number(e.target.value) })} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="cachePassword">密码</Label>
            <Input
              id="cachePassword"
              type="password"
              value={cfg.password || ""}
              onChange={(e) => setCfg({ ...cfg, password: e.target.value })}
              placeholder={cfg.hasPassword ? "已设置，留空保持不变" : "无密码可留空"}
              autoComplete="new-password"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cacheTtl">默认缓存时间（秒）</Label>
            <Input id="cacheTtl" type="number" min={1} max={600} value={cfg.ttl} onChange={(e) => setCfg({ ...cfg, ttl: Number(e.target.value) })} />
          </div>
          <Button type="button" variant="outline" onClick={test} disabled={testing} className="h-9 rounded-lg px-3 text-[13px]">
            {testing ? <Loader2 className="size-3.5 animate-spin" /> : <Database className="size-3.5" />} 测试连接
          </Button>
        </div>
      )}

      {cfg.driver !== "redis" && (
        <div className="space-y-2">
          <Label htmlFor="cacheTtl2">默认缓存时间（秒）</Label>
          <Input id="cacheTtl2" type="number" min={1} max={600} value={cfg.ttl} onChange={(e) => setCfg({ ...cfg, ttl: Number(e.target.value) })} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Button type="submit" disabled={saving} className="h-9 rounded-lg px-4 text-[13px]">
          {saving ? "保存中…" : "保存配置"}
        </Button>
        <Button type="button" variant="outline" onClick={flush} disabled={flushing} className="h-9 rounded-lg px-3 text-[13px]">
          {flushing ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />} 清空缓存
        </Button>
        <span className="text-xs text-muted-foreground">当前生效：{cfg.active || cfg.driver}</span>
      </div>
    </form>
  )
}
