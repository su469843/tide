import { useEffect, useState } from "react"
import { Coins, Loader2, Save, Sparkles, Wallet } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/components/Toast"

type EconomyStats = {
  totalCoins: number
  totalPoints: number
  ledgerCount: number
  tipCount: number
  packetCount: number
}

type EconomyData = {
  pointsPerCoin: number
  coinName: string
  paywallEnabled: boolean
  stats: EconomyStats
}

const PRESETS = [5, 10, 20, 50, 100]

export function EconomySection() {
  const toast = useToast()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [rate, setRate] = useState("10")
  const [coinName, setCoinName] = useState("金币")
  const [paywallEnabled, setPaywallEnabled] = useState(true)
  const [stats, setStats] = useState<EconomyStats>({
    totalCoins: 0,
    totalPoints: 0,
    ledgerCount: 0,
    tipCount: 0,
    packetCount: 0,
  })

  useEffect(() => {
    api<EconomyData>("/admin/economy")
      .then((data) => {
        setRate(String(data.pointsPerCoin ?? 10))
        setCoinName(data.coinName || "金币")
        setPaywallEnabled(!!data.paywallEnabled)
        setStats(data.stats)
      })
      .catch((e) => toast.error(e.message || "加载失败"))
      .finally(() => setLoading(false))
  }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const value = Number(rate)
    if (!Number.isInteger(value) || value < 1 || value > 1000) {
      toast.error("兑换比例需为 1-1000 的整数")
      return
    }
    const name = coinName.trim()
    if (!name || [...name].length > 8) {
      toast.error("货币名称需为 1-8 个字符")
      return
    }
    setSaving(true)
    try {
      const data = await api<EconomyData>("/admin/economy", {
        method: "PUT",
        json: { pointsPerCoin: value, coinName: name, paywallEnabled },
      })
      setRate(String(data.pointsPerCoin))
      setCoinName(data.coinName || name)
      setPaywallEnabled(!!data.paywallEnabled)
      toast.success("设置已保存")
    } catch (e: any) {
      toast.error(e.message || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="py-10 text-center text-sm text-muted-foreground">加载中…</p>

  const cards = [
    { label: `流通${coinName}`, value: stats.totalCoins, icon: Coins },
    { label: "流通积分", value: stats.totalPoints, icon: Sparkles },
    { label: "打赏笔数", value: stats.tipCount, icon: Wallet },
    { label: "红包个数", value: stats.packetCount, icon: Coins },
    { label: "账本记录", value: stats.ledgerCount, icon: Wallet },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-3.5">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{c.label}</p>
              <p className="mt-1.5 text-xl font-semibold tabular-nums">{c.value.toLocaleString()}</p>
            </div>
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-secondary text-muted-foreground">
              <c.icon className="size-3.5" />
            </span>
          </div>
        ))}
      </div>

      <form onSubmit={save} className="space-y-4 rounded-xl border border-border bg-card p-4">
        <div className="space-y-1.5">
          <Label htmlFor="eco-name" className="text-xs">货币名称</Label>
          <Input
            id="eco-name"
            value={coinName}
            maxLength={8}
            onChange={(e) => setCoinName(e.target.value)}
            placeholder="金币"
            className="w-40"
          />
          <p className="text-xs text-muted-foreground">全站展示的货币名称，最多 8 个字符。</p>
        </div>
        <div className="space-y-1.5 border-t border-border pt-4">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={paywallEnabled}
              onChange={(e) => setPaywallEnabled(e.target.checked)}
              className="size-4 rounded border-border accent-[var(--primary)]"
            />
            允许用户开启「付费可见」
          </label>
          <p className="text-xs text-muted-foreground">
            关闭后，作者无法再为帖子设置解锁价格，已有付费帖也不再拦截查看。
          </p>
        </div>
        <div className="border-t border-border pt-4">
          <h3 className="text-sm font-medium">积分兑换{coinName}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">兑换比例为「多少积分兑换 1 {coinName}」，改动后立即对所有成员生效。</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="eco-rate" className="text-xs">积分 / {coinName}</Label>
            <Input
              id="eco-rate"
              type="number"
              inputMode="numeric"
              min={1}
              max={1000}
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="w-28"
            />
          </div>
          <span className="pb-2 text-sm text-muted-foreground">积分 = 1 {coinName}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRate(String(n))}
              className={
                "rounded-lg border px-2.5 py-1 text-xs transition-colors " +
                (Number(rate) === n ? "border-foreground bg-secondary" : "border-border hover:bg-secondary")
              }
            >
              {n} 积分
            </button>
          ))}
        </div>
        <div className="flex justify-end">
          <Button type="submit" className="h-10 w-full sm:w-auto" disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} 保存
          </Button>
        </div>
      </form>
    </div>
  )
}
