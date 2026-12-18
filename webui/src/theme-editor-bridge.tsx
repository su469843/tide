import { useEffect, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { MarkdownEditor } from "@/components/MarkdownEditor"
import { ToastProvider } from "@/components/Toast"
import { AppContextBridge } from "@/context/AppContext"
import type { SiteInfo } from "@/lib/types"

export type ThemeEditorOptions = {
  value?: string
  placeholder?: string
  rows?: number
  maxLength?: number
  site?: SiteInfo | null
  onChange?: (value: string) => void
}

export type ThemeEditorHandle = {
  getValue: () => string
  destroy: () => void
}

/** 给未跑 React 的主题提供原生 MarkdownEditor 挂载能力。 */
export function mountThemeMarkdownEditor(container: HTMLElement, options: ThemeEditorOptions = {}): ThemeEditorHandle {
  let latest = options.value || ""
  let root: Root

  function Host() {
    const [value, setValue] = useState(latest)
    useEffect(() => {
      latest = value
      options.onChange?.(value)
    }, [value])
    return (
      <AppContextBridge site={options.site || null}>
        <ToastProvider>
          <MarkdownEditor
            value={value}
            onChange={setValue}
            placeholder={options.placeholder}
            rows={options.rows || 12}
            maxLength={options.maxLength || 20000}
            kind="post"
          />
        </ToastProvider>
      </AppContextBridge>
    )
  }

  root = createRoot(container)
  root.render(<Host />)
  return {
    getValue: () => latest,
    destroy: () => root.unmount(),
  }
}
