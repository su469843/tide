import { useEffect } from "react"
import { createRoot, type Root } from "react-dom/client"
import { Captcha } from "@/components/Captcha"

// 给主题客户端提供受限的验证码挂载能力，主题只传 scene/container/onPass。
export function ThemeCaptchaBridge() {
  useEffect(() => {
    let activeRoot: Root | null = null
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail as { scene?: string; container?: HTMLElement; onPass?: (token: string) => void }
      if (!detail?.container || !detail.scene) return
      activeRoot?.unmount()
      activeRoot = createRoot(detail.container)
      activeRoot.render(<Captcha scene={detail.scene} onToken={(token) => token && detail.onPass?.(token)} />)
    }
    window.addEventListener("tide:captcha", handler)
    ;(window as any).TideCaptcha = {
      mount: (options: { scene: string; container: HTMLElement; onPass: (token: string) => void }) => {
        window.dispatchEvent(new CustomEvent("tide:captcha", { detail: options }))
      },
    }
    return () => {
      window.removeEventListener("tide:captcha", handler)
      activeRoot?.unmount()
      delete (window as any).TideCaptcha
    }
  }, [])
  return null
}
