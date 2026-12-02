import { useCallback } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Captcha } from "@/components/Captcha"

export function CaptchaDialog({
  open,
  onOpenChange,
  scene,
  onPass,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  scene: string
  onPass: (token: string) => void
}) {
  const handleToken = useCallback(
    (token: string | null) => {
      if (!token) {
        return
      }
      onPass(token)
      onOpenChange(false)
    },
    [onPass, onOpenChange],
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[360px] p-5">
        <DialogHeader>
          <DialogTitle className="text-base">安全验证</DialogTitle>
          <DialogDescription className="text-xs">完成下方验证后将继续提交，验证码仅在本次操作有效。</DialogDescription>
        </DialogHeader>
        <Captcha scene={scene} onToken={handleToken} />
      </DialogContent>
    </Dialog>
  )
}