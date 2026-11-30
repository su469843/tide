import { useEffect, useState } from "react"
import { X } from "lucide-react"

export function ImageLightbox() {
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const target = e.target as HTMLElement | null
      if (!target || target.tagName !== "IMG") return
      if (!target.closest(".markdown-body")) return
      const img = target as HTMLImageElement
      if (!img.src || img.closest("a")) return
      e.preventDefault()
      setSrc(img.src)
    }
    document.addEventListener("click", onClick)
    return () => document.removeEventListener("click", onClick)
  }, [])

  useEffect(() => {
    if (!src) return
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setSrc(null)
    }
    document.addEventListener("keydown", onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = prev
    }
  }, [src])

  if (!src) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="图片预览"
      onClick={() => setSrc(null)}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <button
        type="button"
        aria-label="关闭"
        onClick={() => setSrc(null)}
        className="absolute right-4 top-4 grid size-9 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
      >
        <X className="size-5" />
      </button>
      <img src={src} alt="" className="max-h-full max-w-full rounded-lg object-contain shadow-2xl" onClick={(e) => e.stopPropagation()} />
    </div>
  )
}
