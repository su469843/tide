import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import App from "@/App"
import { registerPWA } from "@/lib/pwa"
import { mountThemeMarkdownEditor } from "@/theme-editor-bridge"
import "@/index.css"

declare global {
  interface Window {
    TideMarkdownEditor?: { mount: typeof mountThemeMarkdownEditor }
  }
}
window.TideMarkdownEditor = { mount: mountThemeMarkdownEditor }

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

registerPWA()
