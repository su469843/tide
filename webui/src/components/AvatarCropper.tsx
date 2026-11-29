import { useEffect, useRef, useState } from "react"
import { Minus, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const VIEWPORT = 288
const OUTPUT = 512

export function AvatarCropper({
  file,
  onCancel,
  onDone,
}: {
  file: File | null
  onCancel: () => void
  onDone: (file: File) => void
}) {
  const [url, setUrl] = useState("")
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [saving, setSaving] = useState(false)
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)

  useEffect(() => {
    if (!file) {
      setUrl("")
      setImage(null)
      return
    }
    const next = URL.createObjectURL(file)
    setUrl(next)
    setZoom(1)
    setOffset({ x: 0, y: 0 })
    const img = new Image()
    img.onload = () => setImage(img)
    img.src = next
    return () => URL.revokeObjectURL(next)
  }, [file])

  const cover = image ? Math.max(VIEWPORT / image.naturalWidth, VIEWPORT / image.naturalHeight) : 1
  const displayW = image ? image.naturalWidth * cover * zoom : 0
  const displayH = image ? image.naturalHeight * cover * zoom : 0

  function clampOffset(next: { x: number; y: number }, scale = zoom) {
    const dw = image ? image.naturalWidth * cover * scale : 0
    const dh = image ? image.naturalHeight * cover * scale : 0
    const maxX = Math.max(0, (dw - VIEWPORT) / 2)
    const maxY = Math.max(0, (dh - VIEWPORT) / 2)
    return {
      x: Math.min(maxX, Math.max(-maxX, next.x)),
      y: Math.min(maxY, Math.max(-maxY, next.y)),
    }
  }

  function updateZoom(next: number) {
    setZoom(next)
    setOffset((cur) => clampOffset(cur, next))
  }

  async function crop() {
    if (!image) return
    setSaving(true)
    try {
      const canvas = document.createElement("canvas")
      canvas.width = OUTPUT
      canvas.height = OUTPUT
      const ctx = canvas.getContext("2d")
      if (!ctx) return
      const scale = cover * zoom
      const sourceSize = VIEWPORT / scale
      const sx = image.naturalWidth / 2 - sourceSize / 2 - offset.x / scale
      const sy = image.naturalHeight / 2 - sourceSize / 2 - offset.y / scale
      ctx.imageSmoothingQuality = "high"
      ctx.drawImage(image, sx, sy, sourceSize, sourceSize, 0, 0, OUTPUT, OUTPUT)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9))
      if (!blob) return
      onDone(new File([blob], "avatar.jpg", { type: "image/jpeg" }))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!file} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-w-[360px]">
        <DialogHeader>
          <DialogTitle>裁切头像</DialogTitle>
          <DialogDescription>拖动图片调整位置，使用滑杆缩放。头像会以正方形保存。</DialogDescription>
        </DialogHeader>

        <div
          className="relative mx-auto size-[288px] max-w-full cursor-grab touch-none select-none overflow-hidden rounded-full border border-border bg-secondary active:cursor-grabbing"
          onPointerDown={(e) => {
            if (!image) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y }
          }}
          onPointerMove={(e) => {
            if (!drag.current) return
            setOffset(clampOffset({ x: drag.current.ox + e.clientX - drag.current.x, y: drag.current.oy + e.clientY - drag.current.y }))
          }}
          onPointerUp={() => {
            drag.current = null
          }}
          onPointerCancel={() => {
            drag.current = null
          }}
        >
          {url && image && (
            <img
              src={url}
              alt=""
              draggable={false}
              className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
              style={{
                width: displayW,
                height: displayH,
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
              }}
            />
          )}
          <span className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-black/15 dark:ring-white/20" />
        </div>

        <div className="flex items-center gap-3">
          <Minus className="size-3.5 text-muted-foreground" />
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(e) => updateZoom(Number(e.target.value))}
            aria-label="缩放头像"
            className="h-1.5 w-full cursor-pointer accent-foreground"
          />
          <Plus className="size-3.5 text-muted-foreground" />
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
            取消
          </Button>
          <Button type="button" onClick={crop} disabled={saving || !image}>
            {saving ? "处理中…" : "使用这张头像"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
