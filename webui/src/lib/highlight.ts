type Highlighter = typeof import("highlight.js/lib/core").default

const LANGUAGES = [
  "go",
  "javascript",
  "typescript",
  "python",
  "bash",
  "json",
  "xml",
  "css",
  "sql",
  "rust",
  "java",
  "c",
  "cpp",
  "yaml",
  "markdown",
  "ini",
  "dockerfile",
] as const

const ALIASES: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  html: "xml",
  svg: "xml",
  yml: "yaml",
  md: "markdown",
  cxx: "cpp",
  "c++": "cpp",
  golang: "go",
}

let loader: Promise<Highlighter> | null = null

function loadHighlighter() {
  if (!loader) {
    loader = (async () => {
      const core = (await import("highlight.js/lib/core")).default
      const loaded = await Promise.all([
        import("highlight.js/lib/languages/go"),
        import("highlight.js/lib/languages/javascript"),
        import("highlight.js/lib/languages/typescript"),
        import("highlight.js/lib/languages/python"),
        import("highlight.js/lib/languages/bash"),
        import("highlight.js/lib/languages/json"),
        import("highlight.js/lib/languages/xml"),
        import("highlight.js/lib/languages/css"),
        import("highlight.js/lib/languages/sql"),
        import("highlight.js/lib/languages/rust"),
        import("highlight.js/lib/languages/java"),
        import("highlight.js/lib/languages/c"),
        import("highlight.js/lib/languages/cpp"),
        import("highlight.js/lib/languages/yaml"),
        import("highlight.js/lib/languages/markdown"),
        import("highlight.js/lib/languages/ini"),
        import("highlight.js/lib/languages/dockerfile"),
      ])
      LANGUAGES.forEach((name, index) => core.registerLanguage(name, loaded[index].default))
      for (const [alias, target] of Object.entries(ALIASES)) core.registerAliases(alias, { languageName: target })
      return core
    })()
  }
  return loader
}

function languageOf(block: HTMLElement): string | null {
  const match = /(?:^|\s)language-([a-zA-Z0-9_+.#-]+)/.exec(block.className)
  if (!match) return null
  const raw = match[1].toLowerCase()
  return ALIASES[raw] || raw
}

export async function highlightWithin(root: HTMLElement | null) {
  if (!root) return
  const blocks = Array.from(root.querySelectorAll<HTMLElement>("pre > code"))
  if (blocks.length === 0) return
  let highlighter: Highlighter
  try {
    highlighter = await loadHighlighter()
  } catch {
    return
  }
  for (const block of blocks) {
    if (block.dataset.highlighted === "yes") continue
    const language = languageOf(block)
    try {
      if (language && highlighter.getLanguage(language)) {
        highlighter.highlightElement(block)
      } else {
        block.dataset.highlighted = "yes"
      }
    } catch {
      /* ignore individual block failures */
    }
  }
}
