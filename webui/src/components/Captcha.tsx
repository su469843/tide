import { useCallback, useEffect, useRef, useState } from "react"
import { AlertCircle, Check, Loader2, RefreshCw, X } from "lucide-react"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"

type CaptchaType = "slider" | "point" | "text" | "chars" | "math"

interface Challenge {
  required?: boolean
  type: CaptchaType
  id: string
  image: string
  prompt: string
  expiresIn: number
  width: number
  height: number
  thumb?: string
  thumbX?: number
  thumbY?: number
  thumbW?: number
  thumbH?: number
  rotate?: boolean
  rotateInit?: number
  count?: number
  length?: number
}

interface TrafficPoint {
  t: number
  x: number
  y: number
}

interface ClickPoint {
  x: number
  y: number
  t: number
}

const HANDLE_W = 82
const STAGE_W = 300
const STAGE_H = 220
const TRAIL_MIN_GAP = 8
const TRAIL_MAX = 120

// 秒数格式化为「59s / 4:59」，与站点现有中文文案风格保持一致。
function formatRemaining(total: number): string {
  if (total >= 60) {
    const m = Math.floor(total / 60)
    const s = total % 60
    return `${m}:${String(s).padStart(2, "0")}`
  }
  return `${total}s`
}

export function Captcha({ scene, onToken, className }: { scene: string; onToken: (token: string | null) => void; className?: string }) {
  const [ch, setCh] = useState<Challenge | null>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "checking" | "pass" | "error">("loading")
  const [loadError, setLoadError] = useState("")
  const [notice, setNotice] = useState("")
  const [remaining, setRemaining] = useState(0)

  const load = useCallback(
    async (keepNotice = false) => {
      setStatus("loading")
      setLoadError("")
      if (!keepNotice) setNotice("")
      onToken(null)
      try {
        const data = await api<Challenge>(`/captcha/challenge?scene=${scene}`)
        if (data.required === false) {
          setCh(null)
          setRemaining(0)
          setNotice("")
          setStatus("pass")
          onToken("")
          return
        }
        setCh(data)
        setRemaining(Math.max(0, Math.floor(data.expiresIn || 0)))
        setStatus("ready")
      } catch (e: any) {
        setCh(null)
        setRemaining(0)
        setStatus("error")
        setLoadError(e?.message || "验证加载失败，请重试")
      }
    },
    [scene, onToken],
  )

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene])

  // 以挑战下发时间为基准倒计时；归零即停止，不做自动刷新，避免无限换图。
  useEffect(() => {
    if (!ch || !ch.expiresIn || ch.expiresIn <= 0) {
      setRemaining(0)
      return
    }
    const deadline = Date.now() + ch.expiresIn * 1000
    setRemaining(ch.expiresIn)
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setRemaining(left)
      if (left <= 0) window.clearInterval(timer)
    }, 500)
    return () => window.clearInterval(timer)
  }, [ch?.id, ch?.expiresIn])

  // expiresIn 缺失或为 0 时不做过期判定，避免旧后端/异常数据把验证直接锁死。
  const hasTimer = !!ch && Number(ch.expiresIn) > 0
  const expired = hasTimer && status !== "pass" && status !== "error" && remaining <= 0

  async function verify(payload: Record<string, unknown>) {
    if (!ch || expired) return
    setStatus("checking")
    setNotice("")
    try {
      const res = await api<{ ok: boolean; token?: string; reason?: string; message?: string }>("/captcha/verify", {
        method: "POST",
        json: { id: ch.id, type: ch.type, scene, ...payload },
      })
      if (res.ok && res.token) {
        setStatus("pass")
        setNotice("")
        onToken(res.token)
        return
      }
      // 校验失败后立即换一张新挑战，避免旧挑战被重放；失败原因保留展示。
      setNotice(res.message || "验证未通过，请重新尝试")
      onToken(null)
      void load(true)
    } catch (e: any) {
      setNotice(e?.message || "验证失败，请重新尝试")
      onToken(null)
      void load(true)
    }
  }

  return (
    <div className={cn("rounded-xl border border-border bg-secondary/20 p-3", className)}>
      <div className="mb-2 flex items-center gap-2">
        <span className="shrink-0 text-xs font-medium">安全验证</span>
        {status === "checking" && <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />}
        {status === "pass" && <Check className="size-3.5 shrink-0 text-emerald-600" />}
        {(status === "error" || expired) && <X className="size-3.5 shrink-0 text-destructive" />}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {(status === "ready" || status === "checking") && hasTimer && (
            <span className={cn("text-[11px] tabular-nums", expired ? "text-destructive" : "text-muted-foreground")}>
              {expired ? "已过期" : `剩余 ${formatRemaining(remaining)}`}
            </span>
          )}
          <button
            type="button"
            onClick={() => void load()}
            disabled={status === "checking"}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={cn("size-3", status === "loading" && "animate-spin")} />
            刷新
          </button>
        </div>
      </div>

      {status === "error" ? (
        <div className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 sm:flex-row sm:items-center">
          <p className="flex min-w-0 items-start gap-1.5 text-xs break-words text-destructive">
            <AlertCircle className="mt-px size-3.5 shrink-0" />
            <span className="min-w-0">{loadError || "验证加载失败，请重试"}</span>
          </p>
          <button
            type="button"
            onClick={() => void load()}
            className="shrink-0 rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background sm:ml-auto"
          >
            重试
          </button>
        </div>
      ) : !ch || status === "loading" ? (
        <div className="grid h-28 place-items-center text-xs text-muted-foreground">正在加载验证…</div>
      ) : status === "pass" ? (
        <div className="grid h-28 place-items-center text-sm text-emerald-600">验证通过</div>
      ) : expired ? (
        <div className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 sm:flex-row sm:items-center">
          <p className="flex min-w-0 items-start gap-1.5 text-xs break-words text-destructive">
            <AlertCircle className="mt-px size-3.5 shrink-0" />
            <span className="min-w-0">验证已过期，请刷新后重新验证</span>
          </p>
          <button
            type="button"
            onClick={() => void load()}
            className="shrink-0 rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background sm:ml-auto"
          >
            刷新
          </button>
        </div>
      ) : ch.type === "slider" ? (
        <SliderBox key={ch.id} ch={ch} disabled={status === "checking"} onVerify={verify} />
      ) : ch.type === "point" || ch.type === "text" ? (
        <ClickBox key={ch.id} ch={ch} disabled={status === "checking"} onVerify={verify} />
      ) : (
        <InputBox key={ch.id} ch={ch} disabled={status === "checking"} onVerify={verify} />
      )}

      {notice && <p className="mt-2 text-xs break-words text-destructive">{notice}</p>}
    </div>
  )
}

function SliderBox({ ch, disabled, onVerify }: { ch: Challenge; disabled: boolean; onVerify: (p: Record<string, unknown>) => void }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ id: number; startX: number; startHx: number; scale: number } | null>(null)
  const trailRef = useRef<TrafficPoint[]>([])
  const hxRef = useRef(0)
  const rotRef = useRef(ch.rotateInit || 0)
  const [hx, setHx] = useState(0)
  const [rot, setRot] = useState(ch.rotateInit || 0)

  const thumbW = ch.thumbW || 0
  const thumbX = ch.thumbX || 0
  const thumbY = ch.thumbY || 0
  const travel = STAGE_W - HANDLE_W
  const maxTx = STAGE_W - thumbW
  const tx = thumbX + (hx / travel) * (maxTx - thumbX)

  useEffect(() => {
    hxRef.current = 0
    rotRef.current = ch.rotateInit || 0
    setHx(0)
    setRot(ch.rotateInit || 0)
    trailRef.current = []
  }, [ch.id, ch.rotateInit])

  function applyHx(next: number) {
    hxRef.current = next
    setHx(next)
    const nt = thumbX + (next / travel) * (maxTx - thumbX)
    const now = Math.round(performance.now())
    const trail = trailRef.current
    const last = trail[trail.length - 1]
    if (!last || now - last.t >= TRAIL_MIN_GAP) {
      trail.push({ t: now, x: Math.round(nt), y: thumbY + Math.round((ch.thumbH || 0) / 2) })
      if (trail.length > TRAIL_MAX) trail.splice(0, trail.length - TRAIL_MAX)
    }
  }

  function onDown(e: React.PointerEvent<HTMLButtonElement>) {
    if (disabled) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const width = trackRef.current?.getBoundingClientRect().width || STAGE_W
    dragRef.current = { id: e.pointerId, startX: e.clientX, startHx: hxRef.current, scale: STAGE_W / width }
    trailRef.current = [{ t: Math.round(performance.now()), x: Math.round(tx), y: thumbY + Math.round((ch.thumbH || 0) / 2) }]
  }

  function onMove(e: React.PointerEvent<HTMLButtonElement>) {
    const d = dragRef.current
    if (!d || d.id !== e.pointerId) return
    e.preventDefault()
    const dx = (e.clientX - d.startX) * d.scale
    applyHx(Math.max(0, Math.min(travel, d.startHx + dx)))
  }

  function onUp(e: React.PointerEvent<HTMLButtonElement>) {
    const d = dragRef.current
    if (!d || d.id !== e.pointerId) return
    dragRef.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (hxRef.current < 6) {
      applyHx(0)
      return
    }
    const finalX = Math.round(thumbX + (hxRef.current / travel) * (maxTx - thumbX))
    const finalY = thumbY + Math.round((ch.thumbH || 0) / 2)
    const trail = trailRef.current
    const last = trail[trail.length - 1]
    if (!last || last.x !== finalX || last.y !== finalY) {
      trail.push({ t: Math.round(performance.now()), x: finalX, y: finalY })
    }
    onVerify({
      x: finalX,
      y: thumbY,
      rotation: rotRef.current,
      trackWidth: maxTx,
      trail,
    })
  }

  return (
    <div className="min-w-0">
      <p className="mb-2 text-xs break-words text-muted-foreground">{ch.prompt}</p>
      <div
        ref={stageRef}
        className="relative w-full max-w-full select-none overflow-hidden rounded-lg border border-border bg-muted"
        style={{ aspectRatio: `${STAGE_W} / ${STAGE_H}` }}
      >
        <img src={ch.image} alt="验证背景" draggable={false} className="absolute inset-0 h-full w-full max-w-full select-none object-cover" />
        {ch.thumb && (
          <img
            src={ch.thumb}
            alt=""
            draggable={false}
            className="absolute max-w-full"
            style={{
              left: `${(tx / STAGE_W) * 100}%`,
              top: `${(thumbY / STAGE_H) * 100}%`,
              width: `${(thumbW / STAGE_W) * 100}%`,
              height: `${((ch.thumbH || 0) / STAGE_H) * 100}%`,
              transform: `rotate(${rot}deg)`,
              transformOrigin: "center",
            }}
          />
        )}
      </div>

      <div ref={trackRef} className="relative mt-3 h-10 touch-none rounded-full bg-secondary">
        <div className="absolute inset-y-2 left-1 right-1 rounded-full bg-border/60" />
        <div className="absolute inset-y-2 left-1 rounded-full bg-foreground/15" style={{ width: `${((hx + 8) / STAGE_W) * 100}%` }} />
        <button
          type="button"
          disabled={disabled}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          aria-label="拖动滑块完成拼图"
          className="absolute inset-y-0 left-0 flex touch-none items-center justify-center rounded-full bg-foreground text-background shadow-sm disabled:opacity-70"
          style={{ width: `${(HANDLE_W / STAGE_W) * 100}%`, transform: `translateX(${(hx / STAGE_W) * 100 * (STAGE_W / HANDLE_W)}%)` }}
        >
          <span className="text-xs font-medium">拖动</span>
        </button>
      </div>

      {ch.rotate && (
        <div className="mt-3 flex items-center gap-3">
          <span className="shrink-0 text-xs text-muted-foreground">旋转拼图</span>
          <input
            type="range"
            min={-90}
            max={90}
            step={1}
            value={rot}
            disabled={disabled}
            onChange={(e) => {
              const next = Number(e.target.value)
              rotRef.current = next
              setRot(next)
            }}
            aria-label="旋转拼图到正位"
            className="h-1.5 min-w-0 flex-1 cursor-pointer accent-[var(--primary)]"
          />
          <span className="w-10 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">{Math.round(rot)}°</span>
        </div>
      )}
    </div>
  )
}

function ClickBox({ ch, disabled, onVerify }: { ch: Challenge; disabled: boolean; onVerify: (p: Record<string, unknown>) => void }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [clicks, setClicks] = useState<ClickPoint[]>([])
  const count = ch.count || 1

  function onClick(e: React.MouseEvent<HTMLDivElement>) {
    if (disabled || clicks.length >= count) return
    const box = boxRef.current?.getBoundingClientRect()
    if (!box || box.width === 0) return
    const x = Math.round(((e.clientX - box.left) / box.width) * STAGE_W * 10) / 10
    const y = Math.round(((e.clientY - box.top) / box.height) * STAGE_H * 10) / 10
    const now = Math.round(performance.now())
    const last = clicks[clicks.length - 1]
    // 同点快速重复点击视为误触，不计数也不提交，和服务端合并规则保持一致。
    if (last && now - last.t <= 280 && Math.hypot(x - last.x, y - last.y) <= 14) return
    const next = [...clicks, { x, y, t: now }]
    setClicks(next)
    if (next.length >= count) onVerify({ clicks: next })
  }

  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center gap-2">
        <p className="min-w-0 text-xs break-words text-muted-foreground">{ch.prompt}</p>
        <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">
          {clicks.length} / {count}
        </span>
      </div>
      <div
        ref={boxRef}
        onClick={onClick}
        role="button"
        tabIndex={0}
        aria-label="按提示点击图片中的目标"
        className="relative w-full max-w-full touch-none cursor-crosshair select-none overflow-hidden rounded-lg border border-border bg-muted"
        style={{ aspectRatio: `${STAGE_W} / ${STAGE_H}` }}
      >
        <img src={ch.image} alt="验证图片" draggable={false} className="absolute inset-0 h-full w-full max-w-full select-none object-cover" />
        {clicks.map((c, i) => (
          <span
            key={i}
            className="absolute grid size-4 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-foreground text-[9px] font-medium text-background"
            style={{ left: `${(c.x / STAGE_W) * 100}%`, top: `${(c.y / STAGE_H) * 100}%` }}
          >
            {i + 1}
          </span>
        ))}
      </div>
    </div>
  )
}

function InputBox({ ch, disabled, onVerify }: { ch: Challenge; disabled: boolean; onVerify: (p: Record<string, unknown>) => void }) {
  const [value, setValue] = useState("")

  return (
    <div className="min-w-0">
      <p className="mb-2 text-xs break-words text-muted-foreground">{ch.prompt}</p>
      <div className="flex items-center gap-2">
        <img src={ch.image} alt="验证字符" draggable={false} className="h-12 w-auto max-w-full shrink-0 rounded-md border border-border bg-white" />
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={disabled}
          inputMode={ch.type === "math" ? "numeric" : "text"}
          maxLength={ch.length || 12}
          placeholder={ch.type === "math" ? "输入计算结果" : "输入图中字符"}
          className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-card px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring/35 focus-visible:outline-none"
          onKeyDown={(e) => {
            if (e.key === "Enter" && value.trim() && !disabled) {
              e.preventDefault()
              onVerify({ value })
            }
          }}
        />
        <button
          type="button"
          disabled={disabled || !value.trim()}
          onClick={() => onVerify({ value })}
          className="h-10 shrink-0 rounded-xl bg-foreground px-3.5 text-xs font-medium text-background disabled:opacity-50"
        >
          提交
        </button>
      </div>
    </div>
  )
}
