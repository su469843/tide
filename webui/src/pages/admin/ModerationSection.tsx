import { useEffect, useState } from "react"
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

  const keywordCount = local.keywords.split(/\r?\n/).filter((line) => line.trim()).length

  return (
    <div className="max-w-2xl space-y-6">
      <div className="rounded-xl border border-border bg-secondary/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
        核心始终先执行本地敏感词拦截，不依赖外部服务。第三方内容安全由独立插件提供，可随时停用；停用后本地规则继续生效。
      </div>

      <section className="space-y-3 rounded-xl border border-border p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-medium">官方本地审核</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">每行一个词，也支持逗号分隔；匹配不区分大小写并忽略常见分隔符。</p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">已配置 {keywordCount} 个</span>
        </div>
        <Textarea
          value={local.keywords}
          onChange={(event) => setLocal({ keywords: event.target.value })}
          rows={6}
          placeholder={"广告推广\n加微信\n博彩"}
          className="text-[13px]"
        />
        <div className="flex justify-end">
          <Button disabled={savingLocal} onClick={saveLocal} className="h-9 rounded-lg px-5">
            {savingLocal ? "保存中…" : "保存本地规则"}
          </Button>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-border p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-medium">第三方内容审核插件</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              官方编译期插件，默认关闭。启用后对主题、回复和图片调用 HTTPS 审核接口；接口不可用时按下方策略处理。
            </p>
          </div>
          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px]", review.enabled ? "bg-emerald-500/10 text-emerald-600" : "bg-secondary text-muted-foreground")}>
            {review.enabled ? "已启用" : "未启用"}
          </span>
        </div>

        {!pluginAvailable ? (
          <div className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
            当前版本未加载 content-review 插件，本地审核仍可正常使用。
          </div>
        ) : (
          <>
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg bg-secondary/40 p-3">
              <span>
                <span className="block text-[13px] font-medium">启用云端增强审核</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">关闭时不发起任何外部请求。</span>
              </span>
              <input
                type="checkbox"
                checked={review.enabled}
                onChange={(event) => patchReview("enabled", event.target.checked)}
                className="size-4 rounded border-border accent-[var(--primary)]"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 sm:col-span-2">
                <span className="text-xs font-medium text-muted-foreground">审核接口</span>
                <Input
                  value={review.endpoint}
                  onChange={(event) => patchReview("endpoint", event.target.value)}
                  placeholder="https://api.hk0.cc"
                />
                <span className="block text-[11px] leading-relaxed text-muted-foreground">仅接受 HTTPS。默认对接 /api/moderation 与 /api/imgmod，响应兼容腾讯云 Suggestion 结构。</span>
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">文本场景</span>
                <select
                  value={review.scene}
                  onChange={(event) => patchReview("scene", event.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="comment">评论与帖子</option>
                  <option value="nickname">昵称</option>
                  <option value="profile">个人资料</option>
                  <option value="article">长文章</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                  <span className="text-xs font-medium">文本</span>
                  <input
                    type="checkbox"
                    checked={review.textEnabled}
                    onChange={(event) => patchReview("textEnabled", event.target.checked)}
                    className="size-4 rounded border-border accent-[var(--primary)]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                  <span className="text-xs font-medium">图片</span>
                  <input
                    type="checkbox"
                    checked={review.imageEnabled}
                    onChange={(event) => patchReview("imageEnabled", event.target.checked)}
                    className="size-4 rounded border-border accent-[var(--primary)]"
                  />
                </label>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">阈值模式</span>
                <select
                  value={review.mode}
                  onChange={(event) => patchReview("mode", event.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="loose">宽松（误判少）</option>
                  <option value="normal">标准（推荐）</option>
                  <option value="strict">严格</option>
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">检测类别</span>
                <Input
                  value={review.categories}
                  onChange={(event) => patchReview("categories", event.target.value)}
                  placeholder="留空检测全部"
                />
                <span className="block text-[11px] leading-relaxed text-muted-foreground">可填 porn,ad,politics,violence,illegal,contact,url,misc，逗号分隔。</span>
              </label>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg bg-secondary/40 p-3">
              <span>
                <span className="block text-[13px] font-medium">审核前忽略链接地址</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">去掉链接目标与裸 URL 后再检测，避免媒体外链与平台编号被误判为广告。</span>
              </span>
              <input
                type="checkbox"
                checked={review.stripLinks}
                onChange={(event) => patchReview("stripLinks", event.target.checked)}
                className="size-4 rounded border-border accent-[var(--primary)]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg bg-secondary/40 p-3">
              <span>
                <span className="block text-[13px] font-medium">以模型判定为准</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">词库命中但模型判定通过时放行，减少平台名、外链等误报。</span>
              </span>
              <input
                type="checkbox"
                checked={review.trustLLM}
                onChange={(event) => patchReview("trustLLM", event.target.checked)}
                className="size-4 rounded border-border accent-[var(--primary)]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg bg-secondary/40 p-3">
              <span>
                <span className="block text-[13px] font-medium">疑似违规也拦截</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">关闭后仅拦截明确违规，疑似内容直接放行。</span>
              </span>
              <input
                type="checkbox"
                checked={review.blockOnReview}
                onChange={(event) => patchReview("blockOnReview", event.target.checked)}
                className="size-4 rounded border-border accent-[var(--primary)]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 border-t border-border pt-3">
              <span>
                <span className="block text-[13px] font-medium">接口异常时放行</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">关闭后审核服务不可用会拒绝发布，更严格但可能影响发帖。</span>
              </span>
              <input
                type="checkbox"
                checked={review.failOpen}
                onChange={(event) => patchReview("failOpen", event.target.checked)}
                className="size-4 rounded border-border accent-[var(--primary)]"
              />
            </label>

            <div className="flex justify-end">
              <Button disabled={savingReview} onClick={saveReview} className="h-9 rounded-lg px-5">
                {savingReview ? "保存中…" : "保存插件设置"}
              </Button>
            </div>

            <div className="space-y-3 border-t border-border pt-4">
              <div>
                <h3 className="text-sm font-medium">文本检测</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">使用已保存的插件设置检测一段文本。</p>
              </div>
              <Textarea value={testText} onChange={(event) => setTestText(event.target.value)} rows={3} placeholder="输入一段文本进行检测" className="text-[13px]" />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg px-3" disabled={testingText} onClick={runTextTest}>
                  {testingText ? "检测中…" : "检测文本"}
                </Button>
                {textResult && <ResultText result={textResult} />}
              </div>
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <div>
                <h3 className="text-sm font-medium">图片检测</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">选择一张不超过 10MB 的图片，直接发送到审核接口测试。</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg px-3" disabled={testingImage} asChild>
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
                {imageResult && <ResultText result={imageResult} />}
              </div>
            </div>
          </>
        )}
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
