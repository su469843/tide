import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react"
import { AlertCircle, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"

type Kind = "success" | "error"
interface Item {
  id: number
  msg: string
  kind: Kind
}
interface ToastApi {
  success: (msg: string) => void
  error: (msg: string) => void
}

const ToastContext = createContext<ToastApi | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([])
  const seq = useRef(0)

  const push = useCallback((msg: string, kind: Kind) => {
    if (!msg) return
    const id = ++seq.current
    setItems((prev) => [...prev.slice(-2), { id, msg, kind }])
    window.setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== id)), 3200)
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      success: (msg) => push(msg, "success"),
      error: (msg) => push(msg, "error"),
    }),
    [push],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[100] flex flex-col items-center gap-2 px-4">
        {items.map((it) => (
          <div
            key={it.id}
            role="status"
            className={cn(
              "pointer-events-auto flex max-w-[min(92vw,420px)] items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] shadow-lg backdrop-blur",
              it.kind === "success"
                ? "border-border bg-background/95 text-foreground"
                : "border-destructive/30 bg-background/95 text-destructive",
            )}
          >
            {it.kind === "success" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
            )}
            <span className="min-w-0 leading-relaxed">{it.msg}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error("useToast must be used within ToastProvider")
  return ctx
}
