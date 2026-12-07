import { useEffect, useState } from "react"
import type { CSSProperties } from "react"
import { Link } from "react-router-dom"
import { Coins, HandCoins, Loader2, Plus } from "lucide-react"
import { api } from "@/lib/api"
import type { RedPacket, Tip } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { UserAvatar } from "@/components/UserAvatar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useToast } from "@/components/Toast"
import { displayName } from "@/lib/format"
import { cn } from "@/lib/utils"

interface Props {
  topicId: number
  authorId: number
}

export function RedPacketPanel({ topicId, authorId }: Props) {
  const { user, refreshUser, coinName, redPacketPlugin } = useApp()
  const toast = useToast()
  const rpBase = redPacketPlugin ? "/plugins/red-packet" : ""
  const [packets, setPackets] = useState<RedPacket[]>([])
  const [open, setOpen] = useState(false)
  const [coins, setCoins] = useState("")
  const [count, setCount] = useState("")
  const [message, setMessage] = useState("")
  const [replyRequired, setReplyRequired] = useState(false)
  const [busy, setBusy] = useState(false)
  const [claiming, setClaiming] = useState<number | null>(null)
  const [tips, setTips] = useState<Tip[]>([])
  const [tipTotal, setTipTotal] = useState(0)
  const [tipOpen, setTipOpen] = useState(false)
  const [tipCoins, setTipCoins] = useState("")
  const [tipMessage, setTipMessage] = useState("")
  const [tipping, setTipping] = useState(false)
  const [celebrate, setCelebrate] = useState<number | null>(null)

  const isAuthor = !!user && user.id === authorId

  function load() {
    if (redPacketPlugin) {
      api<{ items: RedPacket[] }>(`${rpBase}/topics/${topicId}/redpackets`)
        .then((d) => setPackets(d.items || []))
        .catch(() => {})
    }
    api<{ items: Tip[]; total: number }>(`/topics/${topicId}/tips`)
      .then((d) => {
        setTips(d.items || [])
        setTipTotal(d.total || 0)
      })
      .catch(() => {})
  }

  useEffect(load, [topicId, redPacketPlugin])

  async function create() {
    const amount = Number(coins)
    const total = Number(count)
    if (!Number.isInteger(amount) || amount < 1 || amount > 100000) {
      toast.error(`红包金额需为 1-100000 ${coinName}`)
      return
    }
    if (!Number.isInteger(total) || total < 1 || total > 100) {
      toast.error("红包个数需为 1-100")
      return
    }
    if (amount < total) {
      toast.error(`每个红包至少 1 ${coinName}`)
      return
    }
    setBusy(true)
    try {
      await api(`${rpBase}/topics/${topicId}/redpackets`, {
        json: { coins: amount, count: total, message: message.trim(), replyRequired },
      })
      setOpen(false)
      setCoins("")
      setCount("")
      setMessage("")
      setReplyRequired(false)
      load()
      await refreshUser()
      toast.success("红包已发送")
    } catch (e: any) {
      toast.error(e?.message || "发红包失败")
    } finally {
      setBusy(false)
    }
  }

  async function claim(packet: RedPacket) {
    if (claiming) return
    setClaiming(packet.id)
    try {
      const res = await api<{ coins: number }>(`${rpBase}/redpackets/${packet.id}/claim`, { method: "POST" })
      load()
      await refreshUser()
      setCelebrate(res.coins)
      window.setTimeout(() => setCelebrate(null), 1900)
      toast.success(`领取成功，获得 ${res.coins} ${coinName}`)
    } catch (e: any) {
      toast.error(e?.message || "领取失败")
    } finally {
      setClaiming(null)
    }
  }

  async function createTip() {
    const amount = Number(tipCoins)
    if (!Number.isInteger(amount) || amount < 1 || amount > 100000) {
      toast.error(`打赏金额需为 1-100000 ${coinName}`)
      return
    }
    setTipping(true)
    try {
      await api(`/topics/${topicId}/tips`, {
        json: { coins: amount, message: tipMessage.trim() },
      })
      setTipOpen(false)
      setTipCoins("")
      setTipMessage("")
      load()
      await refreshUser()
      toast.success("打赏成功")
    } catch (e: any) {
      toast.error(e?.message || "打赏失败")
    } finally {
      setTipping(false)
    }
  }

  if (packets.length === 0 && tips.length === 0 && !user) return null

  return (
    <section className="mt-6">
      <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
        <div className="flex items-center gap-1.5">
          {user && !isAuthor && (
            <Button variant="ghost" size="sm" className="h-7 rounded-lg px-2 text-xs" onClick={() => setTipOpen(true)}>
              <HandCoins className="size-3.5" /> 打赏
            </Button>
          )}
          {redPacketPlugin && user && (
            <Button variant="ghost" size="sm" className="h-7 rounded-lg px-2 text-xs" onClick={() => setOpen(true)}>
              <Plus className="size-3.5" /> {isAuthor ? "发红包" : "赞助红包"}
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        {packets.map((packet) => {
          const expired = new Date(packet.expiresAt).getTime() < Date.now()
          const empty = packet.remainingCount <= 0 || packet.remaining <= 0
          const mine = packet.claims?.find((c) => c.userId === user?.id)
          const isSender = packet.senderId === user?.id
          const disabled = !user || isSender || empty || expired || !!mine || claiming === packet.id
          const luckiestId =
            packet.claims && packet.claims.length > 0
              ? packet.claims.reduce((a, b) => (b.coins > a.coins ? b : a)).id
              : 0
          const soonEmpty = !empty && !expired && packet.remainingCount <= 2
          const soonExpire = !expired && !empty && new Date(packet.expiresAt).getTime() - Date.now() < 3600000
          return (
            <div key={packet.id} className="overflow-hidden rounded-xl border border-coral/25 bg-coral/[0.06]">
              <div className="flex items-center gap-3 px-3.5 py-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-coral text-white">
                  <Coins className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{packet.message || "恭喜发财，大吉大利"}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
                    <span>
                      来自 {displayName(packet.sender)} · 已领 {packet.count - packet.remainingCount}/{packet.count}
                      {expired ? " · 已过期" : empty ? " · 已领完" : ` · 剩余 ${packet.remaining} ${coinName}`}
                    </span>
                    {packet.replyRequired && <span className="rounded-full bg-secondary px-1.5 py-px">回复可领</span>}
                    {soonEmpty && <span className="rounded-full bg-coral/15 px-1.5 py-px text-coral">手快有</span>}
                    {soonExpire && <span className="rounded-full bg-secondary px-1.5 py-px">即将过期</span>}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={mine ? "outline" : "default"}
                  className="h-8 shrink-0 rounded-lg px-3 text-xs"
                  disabled={disabled}
                  onClick={() => claim(packet)}
                >
                  {claiming === packet.id && <Loader2 className="size-3.5 animate-spin" />}
                  {mine ? `已领 ${mine.coins}` : isSender ? "我发的" : empty ? "已领完" : expired ? "已过期" : "领取"}
                </Button>
              </div>
              {packet.claims && packet.claims.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-coral/15 px-3.5 py-2">
                  {packet.claims.slice(0, 8).map((c) => (
                    <span key={c.id} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <UserAvatar user={c.user} className="size-4" />
                      {displayName(c.user)} {c.coins}
                      {c.id === luckiestId && (
                        <span className="rounded-full bg-coral/15 px-1.5 py-px text-[10px] text-coral">手气最佳</span>
                      )}
                    </span>
                  ))}
                  {packet.claims.length > 8 && <span className="text-[11px] text-muted-foreground">等 {packet.claims.length} 人</span>}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {tips.length > 0 && (
        <div className="mt-3 rounded-xl border border-border bg-secondary/30 px-4 py-3">
          <h3 className="inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground">
            <HandCoins className="size-4" /> 打赏
            {tipTotal > 0 && <span className="text-[11px] font-normal text-muted-foreground">共 {tipTotal} {coinName}</span>}
          </h3>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            {tips.slice(0, 12).map((t) => (
              <span key={t.id} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <UserAvatar user={t.from} className="size-4" />
                {displayName(t.from)} {t.coins}
              </span>
            ))}
            {tips.length > 12 && <span className="text-[11px] text-muted-foreground">等 {tips.length} 人</span>}
          </div>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>{isAuthor ? `发${coinName}红包` : `赞助${coinName}红包`}</DialogTitle>
            <DialogDescription>
              {isAuthor
                ? `红包从钱包${coinName}中扣除，24 小时内有效，每位成员限领一次。`
                : `赞助红包会从你的钱包${coinName}中扣除，供其他成员领取，帮你把帖子推给更多人。`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="rp-coins" className="text-xs">总{coinName}</Label>
                <Input id="rp-coins" type="number" inputMode="numeric" min={1} value={coins} onChange={(e) => setCoins(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label htmlFor="rp-count" className="text-xs">红包个数</Label>
                <Input id="rp-count" type="number" inputMode="numeric" min={1} max={100} value={count} onChange={(e) => setCount(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div>
              <Label htmlFor="rp-msg" className="text-xs">祝福语</Label>
              <Textarea id="rp-msg" value={message} maxLength={120} onChange={(e) => setMessage(e.target.value)} placeholder="恭喜发财，大吉大利" rows={2} className="mt-1 resize-none" />
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={replyRequired} onChange={(e) => setReplyRequired(e.target.checked)} className="size-4 rounded border-border" />
              仅回复过本帖的成员可领取
            </label>
            <p className={cn("text-[11px] text-muted-foreground")}>
              {coinName}不足？可在 <Link to="/wallet" className="underline underline-offset-2">积分钱包</Link> 用积分兑换。
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>取消</Button>
            <Button onClick={create} disabled={busy || !coins || !count}>
              {busy && <Loader2 className="size-4 animate-spin" />} 塞钱进红包
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={tipOpen} onOpenChange={setTipOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>打赏作者</DialogTitle>
            <DialogDescription>打赏会从你的钱包{coinName}中扣除，直接送给作者。</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="tip-coins" className="text-xs">打赏{coinName}</Label>
              <Input
                id="tip-coins"
                type="number"
                inputMode="numeric"
                min={1}
                value={tipCoins}
                onChange={(e) => setTipCoins(e.target.value)}
                className="mt-1"
              />
              <div className="mt-2 flex gap-2">
                {[5, 10, 20, 50].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTipCoins(String(n))}
                    className="rounded-lg border border-border px-2.5 py-1 text-xs transition-colors hover:bg-secondary"
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="tip-msg" className="text-xs">附言（可选）</Label>
              <Input
                id="tip-msg"
                value={tipMessage}
                maxLength={120}
                onChange={(e) => setTipMessage(e.target.value)}
                placeholder="写点什么鼓励一下"
                className="mt-1"
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              {coinName}不足？可在 <Link to="/wallet" className="underline underline-offset-2">积分钱包</Link> 用积分兑换。
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTipOpen(false)} disabled={tipping}>取消</Button>
            <Button onClick={createTip} disabled={tipping || !tipCoins}>
              {tipping && <Loader2 className="size-4 animate-spin" />} 打赏
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {celebrate !== null && (
        <div className="coin-burst" aria-hidden="true">
          <div className="coin-burst__card">
            <Coins className="size-7" />
            <strong>+{celebrate}</strong>
            <span className="text-xs opacity-90">{coinName}已到账</span>
            {Array.from({ length: 8 }).map((_, i) => {
              const angle = (i / 8) * Math.PI * 2
              const dx = Math.round(Math.cos(angle) * 64)
              const dy = Math.round(Math.sin(angle) * 64)
              return (
                <span
                  key={i}
                  className="coin-burst__spark"
                  style={{ "--dx": `${dx}px`, "--dy": `${dy}px`, animationDelay: `${i * 30}ms` } as CSSProperties}
                />
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
