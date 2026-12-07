import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowLeft, Coins, Gift, Loader2 } from "lucide-react"
import { api } from "@/lib/api"
import type { RedPacket } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/Empty"
import { Spinner } from "@/components/Spinner"
import { UserAvatar } from "@/components/UserAvatar"
import { useToast } from "@/components/Toast"
import { displayName } from "@/lib/format"
import { topicPath } from "@/lib/topic-link"

function expiresLabel(iso: string) {
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return "已过期"
  const hours = Math.floor(ms / 3600000)
  if (hours >= 1) return `${hours} 小时后过期`
  return `${Math.max(1, Math.floor(ms / 60000))} 分钟后过期`
}

export function RedPacketSquarePage() {
  const { user, refreshUser, coinName, redPacketPlugin } = useApp()
  const toast = useToast()
  const rpBase = redPacketPlugin ? "/plugins/red-packet" : ""
  const [items, setItems] = useState<RedPacket[]>([])
  const [loading, setLoading] = useState(true)
  const [claiming, setClaiming] = useState<number | null>(null)

  function load() {
    if (!redPacketPlugin) {
      setLoading(false)
      return
    }
    api<{ items: RedPacket[] }>(`${rpBase}/redpackets`)
      .then((d) => setItems(d.items || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false))
  }

  useEffect(load, [redPacketPlugin])

  async function claim(packet: RedPacket) {
    if (claiming) return
    setClaiming(packet.id)
    try {
      const res = await api<{ coins: number }>(`${rpBase}/redpackets/${packet.id}/claim`, { method: "POST" })
      toast.success(`领取成功，获得 ${res.coins} ${coinName}`)
      await refreshUser()
      load()
    } catch (e: any) {
      toast.error(e?.message || "领取失败")
    } finally {
      setClaiming(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" className="size-8 shrink-0">
          <Link to="/wallet" aria-label="返回钱包">
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
        <div>
          <h1 className="inline-flex items-center gap-1.5 text-lg font-semibold tracking-tight">
            <Gift className="size-5" /> 红包广场
          </h1>
          <p className="text-xs text-muted-foreground">还在发放中的红包，先到先得。</p>
        </div>
      </div>

      {!redPacketPlugin ? (
        <Empty title="红包插件未启用" description="在应用中心安装「红包」插件后即可使用。" />
      ) : loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Empty title="暂时没有可领的红包" description="去主题里发一个红气泡，或稍后再来看看。" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((packet) => {
            const mine = packet.senderId === user?.id
            const disabled = !user || mine || packet.remaining <= 0 || packet.remainingCount <= 0
            return (
              <div key={packet.id} className="overflow-hidden rounded-xl border border-coral/25 bg-coral/[0.06]">
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-coral text-white">
                    <Coins className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{packet.message || "恭喜发财，大吉大利"}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      来自 {displayName(packet.sender)} · 剩余 {packet.remainingCount} 个 · {expiresLabel(packet.expiresAt)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    className="h-8 shrink-0 rounded-lg px-3 text-xs"
                    disabled={disabled || claiming === packet.id}
                    onClick={() => claim(packet)}
                  >
                    {claiming === packet.id && <Loader2 className="size-3.5 animate-spin" />}
                    {mine ? "我发的" : "领取"}
                  </Button>
                </div>
                {packet.topic && (
                  <Link
                    to={topicPath(packet.topic.id)}
                    className="block truncate border-t border-coral/15 px-4 py-2 text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    主题：{packet.topic.title}
                  </Link>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
