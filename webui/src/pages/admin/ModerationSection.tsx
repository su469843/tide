import { useEffect, useState } from "react"
import { ChevronDown } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Spinner } from "@/components/Spinner"
import { useToast } from "@/components/Toast"
import { cn } from "@/lib/utils"

interface LocalSettings {
  keywords: string
}

interface ReviewSettings {
  enabled: boolean
  endpoint: string
  failOpen: boolean
  textEnabled: boolean
  imageEnabled: boolean
  scene: string
  mode: string
  categories: string
  trustLLM: boolean
  blockOnReview: boolean
  stripLinks: boolean
}

interface TestResult {
  blocked: boolean
  review?: boolean
  llmPass?: boolean
  reason?: string
  provider?: string
  label?: string
  score?: number
}

const EMPTY_REVIEW: ReviewSettings = {
  enabled: false,
  endpoint: "https://api.hk0.cc",
  failOpen: true,
  textEnabled: true,
  imageEnabled: true,
  scene: "comment",
  mode: "normal",
  categories: "",
  trustLLM: true,
  blockOnReview: true,
  stripLinks: true,
}

export function ModerationSection() {
  const toast = useToast()
  const [local, setLocal] = useState<LocalSettings>({ keywords: "" })
  const [review, setReview] = useState<ReviewSettings>(EMPTY_REVIEW)
  const [pluginAvailable, setPluginAvailable] = useState(false)
  const [loading, setLoading] = useState(true)
  const [savingLocal, setSavingLocal] = useState(false)
  const [savingReview, setSavingReview] = useState(false)
  const [testText, setTestText] = useState("")
  const [testingText, setTestingText] = useState(false)
  const [textResult, setTextResult] = useState<TestResult | null>(null)
  const [testingImage, setTestingImage] = useState(false)
  const [imageResult, setImageResult] = useState<TestResult | null>(null)
  const [pluginOpen, setPluginOpen] = useState(false)
  const [testsOpen, setTestsOpen] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      api<LocalSettings>("/admin/moderation").catch(() => ({ keywords: "" })),
      api<ReviewSettings>("/plugins/content-review/admin/settings").catch(() => null),
    ]).then(([localData, reviewData]) => {
      if (!active) return
      setLocal(localData)
      if (reviewData) {
        setReview({ ...EMPTY_REVIEW, ...reviewData })
        setPluginAvailable(true)
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  async function saveLocal() {
    setSavingLocal(true)
    try {
      await api("/admin/moderation", { method: "PUT", json: local })
      toast.success("本地敏感词已保存")
    } catch (error: any) {
      toast.error(error.message || "保存失败")
    } finally {
      setSavingLocal(false)
    }
  }

  async function saveReview() {
    setSavingReview(true)
    try {
      const saved = await api<ReviewSettings>("/plugins/content-review/admin/settings", { method: "PUT", json: review })
      setReview({ ...EMPTY_REVIEW, ...saved })
      toast.success(saved.enabled ? "第三方审核已启用" : "第三方审核已停用")
    } catch (error: any) {
      toast.error(error.message || "保存失败")
    } finally {
      setSavingReview(false)
    }
  }

  async function runTextTest() {
    if (!testText.trim()) {
      toast.error("请输入测试文本")
      return
    }
    setTestingText(true)
    setTextResult(null)
    try {
      const result = await api<TestResult>("/plugins/content-review/admin/test", {
        method: "POST",
        json: { text: testText },
      })
      setTextResult(result)
    } catch (error: any) {
      toast.error(error.message || "测试失败")
    } finally {
      setTestingText(false)
    }
  }

  async function runImageTest(file: File | undefined) {
    if (!file) return
    setTestingImage(true)
    setImageResult(null)
    try {
      const body = new FormData()
      body.append("file", file)
      const response = await fetch("/api/plugins/content-review/admin/test-image", {
        method: "POST",
        body,
        credentials: "same-origin",
      })
      const payload = await response.json()
      if (!response.ok || !payload.ok) throw new Error(payload.error || "测试失败")
      setImageResult(payload.data)
    } catch (error: any) {
      toast.error(error.message || "测试失败")
    } finally {
      setTestingImage(false)
    }
  }

  function patchReview<K extends keyof ReviewSettings>(key: K, value: ReviewSettings[K]) {
    setReview((prev) => ({ ...prev, [key]: value }))
  }

  if (loading) return <Spinner />

  const keywords = local.keywords.split(/\r?\n/).filter((line) => line.trim())
  const keywordCount = keywords.length
  const reviewSummary = [
    review.textEnabled ? "文本" : "",
    review.imageEnabled ? "图片" : "",
    review.mode === "loose" ? "宽松" : review.mode === "strict" ? "严格" : "标准",
    review.failOpen ? "异常放行" : "异常拒绝",
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <div className="max-w-3xl space-y-4">
      <p className="border-l-2 border-border pl-2.5 text-[11px] leading-relaxed text-muted-foreground">
        核心先执行本地敏感词拦截；第三方审核由插件提供，可随时停用，停用后本地规则继续生效。
      </p>

      <section className="space-y-2.5 rounded-xl border border-border p-3.5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-sm font-medium">官方本地审核</h2>
          <span className="text-[11px] text-muted-foreground">已配置 {keywordCount} 个</span>
          <span className="ml-auto hidden text-[11px] text-muted-foreground sm:block">每行一个词，也支持逗号</span>
        </div>
        <Textarea
          value={local.keywords}
          onChange={(event) => setLocal({ keywords: event.target.value })}
          rows={4}
          placeholder={"广告推广\n加微信\n博彩"}
          className="min-h-[92px] text-[13px]"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-muted-foreground">匹配忽略大小写与常见分隔符</span>
          <Button disabled={savingLocal} onClick={saveLocal} className="h-8 rounded-lg px-3 text-[12px]">
            {savingLocal ? "保存中…" : "保存本地规则"}
          </Button>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border">
        <button type="button" onClick={() => setPluginOpen((v) => !v)} aria-expanded={pluginOpen} className="flex w-full items-start gap-3 px-3.5 py-3 text-left">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-medium">第三方内容审核插件</h2>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {!pluginAvailable ? "当前版本未加载该插件" : review.enabled ? `云端增强已开启 · ${reviewSummary}` : "默认关闭，开启后按下方策略调用审核接口"}
            </p>
          </div>
          <span
            className={cn(
              "mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px]",
              review.enabled ? "bg-emerald-500/10 text-emerald-600" : "bg-secondary text-muted-foreground",
            )}
          >
            {review.enabled ? "已启用" : "未启用"}
          </span>
          <ChevronDown className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", pluginOpen && "rotate-180")} />
        </button>

        {pluginOpen &&
          (!pluginAvailable ? (
            <div className="border-t border-border px-3.5 py-3 text-[11px] text-muted-foreground">当前版本未加载 content-review 插件，本地审核仍可正常使用。</div>
          ) : (
            <div className="space-y-3 border-t border-border p-3.5">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2">
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium">启用云端增强审核</span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">关闭时不发起任何外部请求</span>
                </span>
                <input
                  type="checkbox"
                  checked={review.enabled}
                  onChange={(event) => patchReview("enabled", event.target.checked)}
                  className="size-4 shrink-0 rounded border-border accent-[var(--primary)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">审核接口</span>
                <Input value={review.endpoint} onChange={(event) => patchReview("endpoint", event.target.value)} placeholder="https://api.hk0.cc" className="h-8 text-[13px]" />
                <span className="block text-[11px] text-muted-foreground">仅接受 HTTPS，兼容腾讯云 Suggestion 结构</span>
              </label>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-muted-foreground">文本场景</span>
                  <select
                    value={review.scene}
                    onChange={(event) => patchReview("scene", event.target.value)}
                    className="h-8 w-full rounded-lg border border-input bg-background px-2 text-[13px]"
                  >
                    <option value="comment">评论与帖子</option>
                    <option value="nickname">昵称</option>
                    <option value="profile">个人资料</option>
                    <option value="article">长文章</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-muted-foreground">阈值模式</span>
                  <select
                    value={review.mode}
                    onChange={(event) => patchReview("mode", event.target.value)}
                    className="h-8 w-full rounded-lg border border-input bg-background px-2 text-[13px]"
                  >
                    <option value="loose">宽松（误判少）</option>
                    <option value="normal">标准（推荐）</option>
                    <option value="strict">严格</option>
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border px-2.5 py-1.5">
                    <span className="text-[12px]">文本</span>
                    <input
                      type="checkbox"
                      checked={review.textEnabled}
                      onChange={(event) => patchReview("textEnabled", event.target.checked)}
                      className="size-4 rounded border-border accent-[var(--primary)]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border px-2.5 py-1.5">
                    <span className="text-[12px]">图片</span>
                    <input
                      type="checkbox"
                      checked={review.imageEnabled}
                      onChange={(event) => patchReview("imageEnabled", event.target.checked)}
                      className="size-4 rounded border-border accent-[var(--primary)]"
                    />
                  </label>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-muted-foreground">检测类别</span>
                <Input
                  value={review.categories}
                  onChange={(event) => patchReview("categories", event.target.value)}
                  placeholder="留空检测全部：porn,ad,politics,contact,url…"
                  className="h-8 text-[13px]"
                />
              </label>

              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { key: "stripLinks" as const, title: "忽略链接地址", desc: "去掉 URL 后再检测，减少外链误判" },
                  { key: "trustLLM" as const, title: "以模型判定为准", desc: "词库命中但模型放行时不拦截" },
                  { key: "blockOnReview" as const, title: "疑似违规也拦截", desc: "关闭后仅拦截明确违规" },
                  { key: "failOpen" as const, title: "接口异常时放行", desc: "关闭后审核失败会拒绝发布" },
                ].map((item) => (
                  <label key={item.key} className="flex cursor-pointer items-start justify-between gap-2 rounded-lg border border-border px-2.5 py-2">
                    <span className="min-w-0">
                      <span className="block text-[12px] font-medium">{item.title}</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{item.desc}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={review[item.key]}
                      onChange={(event) => patchReview(item.key, event.target.checked)}
                      className="mt-0.5 size-4 shrink-0 rounded border-border accent-[var(--primary)]"
                    />
                  </label>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2">
                <span className="mr-auto hidden text-[11px] text-muted-foreground sm:block">保存后立即生效</span>
                <Button disabled={savingReview} onClick={saveReview} className="h-8 rounded-lg px-3 text-[12px]">
                  {savingReview ? "保存中…" : "保存插件设置"}
                </Button>
              </div>

              <div className="rounded-lg border border-border">
                <button
                  type="button"
                  onClick={() => setTestsOpen((v) => !v)}
                  aria-expanded={testsOpen}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12px] font-medium"
                >
                  检测工具
                  <span className="text-[11px] font-normal text-muted-foreground">用已保存的设置试跑文本与图片</span>
                  <ChevronDown className={cn("ml-auto size-4 shrink-0 text-muted-foreground transition-transform", testsOpen && "rotate-180")} />
                </button>
                {testsOpen && (
                  <div className="grid gap-3 border-t border-border p-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Textarea value={testText} onChange={(event) => setTestText(event.target.value)} rows={3} placeholder="输入一段文本进行检测" className="text-[13px]" />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg px-3 text-[12px]" disabled={testingText} onClick={runTextTest}>
                          {testingText ? "检测中…" : "检测文本"}
                        </Button>
                        {textResult && <ResultText result={textResult} />}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg px-3 text-[12px]" disabled={testingImage} asChild>
                        <label className="cursor-pointer">
                          {testingImage ? "检测中…" : "选择图片检测"}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/gif,image/webp"
                            className="hidden"
                            disabled={testingImage}
                            onChange={(event) => {
                              const file = event.target.files?.[0]
                              event.currentTarget.value = ""
                              void runImageTest(file)
                            }}
                          />
                        </label>
                      </Button>
                      {imageResult ? <ResultText result={imageResult} /> : <p className="text-[11px] text-muted-foreground">不超过 10MB，直接发送到审核接口</p>}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
      </section>
    </div>
  )
}

function ResultText({ result }: { result: TestResult }) {
  const score = typeof result.score === "number" ? `，风险分 ${result.score}` : ""
  const notes = [result.review ? "疑似" : "", result.llmPass ? "模型判定通过" : ""].filter(Boolean).join("，")
  const suffix = notes ? `（${notes}）` : ""
  return (
    <span className={cn("text-xs", result.blocked ? "text-destructive" : "text-emerald-600")}>
      {result.blocked
        ? `已拦截${result.reason ? "：" + result.reason : ""}${score}${suffix}`
        : `通过${result.label ? "，标签 " + result.label : ""}${score}${suffix}`}
    </span>
  )
}
