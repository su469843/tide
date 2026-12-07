import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowLeft, ArrowLeftRight, ChevronRight, Coins, Gift, Sparkles, Wallet } from "lucide-react"
import { api } from "@/lib/api"
import type { WalletData } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Empty } from "@/components/Empty"
import { Spinner } from "@/components/Spinner"
import { useToast } from "@/components/Toast"
import { timeAgo } from "@/lib/format"

export function WalletPage() {
  const { user, refreshUser, coinName } = useApp()
  const toast = useToast()
  const [data, setData] = useState<WalletData | null>(null)
  const [loading, setLoading] = useState(true)
  const [points, setPoints] = useState("")
  const [busy, setBusy] = useState(false)

  function load() {
    if (!user) {
      setLoading(false)
      return
    }
    setLoading(true)
    api<WalletData>("/wallet")
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }

  useEffect(load, [user])

  async function exchange() {
    const amount = Number(points)
    if (!data) return
    if (!Number.isInteger(amount) || amount < data.rate || amount % data.rate !== 0) {
      toast.error(`兑换积分需为 ${data.rate} 的整数倍`)
      return
    }
    setBusy(true)
    try {
      const next = await api<WalletData>("/wallet/exchange", { json: { points: amount } })
      setData(next)
      setPoints("")
      await refreshUser()
      toast.success(`兑换成功，获得 ${amount / data.rate} ${coinName}`)
    } catch (e: any) {
      toast.error(e?.message || "兑换失败")
    } finally {
      setBusy(false)
    }
  }

  if (!user) {
    return (
      <Empty
        title="登录后查看钱包"
        description={`签到与互动获得积分，积分可兑换${coinName}，用于在主题下发送红包。`}
        action={
          <Button asChild size="sm">
            <Link to={`/login?next=${encodeURIComponent("/wallet")}`}>登录</Link>
          </Button>
        }
      />
    )
  }

  if (loading) return <Spinner />
  if (!data) return <Empty title="钱包加载失败" description="请稍后重试。" />

  return (
    <div className="mx-auto w-full max-w-[820px]">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight">积分钱包</h1>
          <p className="mt-1 text-xs text-muted-foreground">积分来自签到与社区互动，{coinName}用于发送红包</p>
        </div>
        <Button variant="ghost" size="sm" asChild className="-mr-2">
          <Link to="/">
            <ArrowLeft className="size-4" /> 返回
          </Link>
        </Button>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Sparkles className="size-4" /> 我的积分
          </div>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{data.points}</p>
          <p className="mt-1 text-xs text-muted-foreground">每日签到与完成任务可获得</p>
        </div>
        <div className="rounded-xl border border-border p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Coins className="size-4" /> 我的{coinName}
          </div>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-coral">{data.coins}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {data.rate} 积分兑换 1 {coinName} · 已发 {data.stats.sentPackets} 个红包
          </p>
        </div>
      </div>

      <Link
        to="/redpackets"
        className="mt-4 flex items-center gap-3 rounded-xl border border-border bg-coral/[0.06] px-4 py-3 transition-colors hover:bg-coral/[0.1]"
      >
        <span className="grid size-9 place-items-center rounded-lg bg-coral text-white">
          <Gift className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">红包广场</span>
          <span className="block text-xs text-muted-foreground">看看正在发放的红包，先到先得</span>
        </span>
        <ChevronRight className="size-4 text-muted-foreground" />
      </Link>

      <section className="mt-4 rounded-xl border border-border p-4">
        <h2 className="inline-flex items-center gap-2 text-sm font-medium">
          <ArrowLeftRight className="size-4" /> 积分兑换{coinName}
        </h2>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Label htmlFor="points" className="text-xs">兑换积分</Label>
            <Input
              id="points"
              type="number"
              inputMode="numeric"
              min={data.rate}
              step={data.rate}
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              placeholder={`${data.rate} 的整数倍，最低 ${data.rate}`}
              className="mt-1"
            />
          </div>
          <Button onClick={exchange} disabled={busy || !points} className="h-10 rounded-lg sm:w-32">
            兑 换
          </Button>
        </div>
        {points && Number(points) >= data.rate && Number(points) % data.rate === 0 && (
          <p className="mt-2 text-xs text-muted-foreground">将获得 {Number(points) / data.rate} {coinName}</p>
        )}
      </section>

      <section className="mt-4 rounded-xl border border-border">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-medium">
          <Gift className="size-4" /> {coinName}明细
        </div>
        {data.ledger.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-muted-foreground">暂无{coinName}记录</p>
        ) : (
          <div className="divide-y divide-border">
            {data.ledger.map((item) => (
              <div key={item.id} className="flex items-center gap-3 px-4 py-3">
                <Wallet className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{item.reason}</p>
                  <p className="text-[11px] text-muted-foreground">{timeAgo(item.createdAt)} · 余额 {item.balance}</p>
                </div>
                <span className={item.delta > 0 ? "font-mono text-sm text-coral" : "font-mono text-sm text-muted-foreground"}>
                  {item.delta > 0 ? "+" : ""}{item.delta}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
