import { useEffect, useRef, useState } from "react"
import { Link, Navigate, useSearchParams } from "react-router-dom"
import {
  ArrowLeft,
  Camera,
  Check,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  Mail,
  ShieldCheck,
  UserRound,
  UserX,
} from "lucide-react"
import { api } from "@/lib/api"
import type { User } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { useToast } from "@/components/Toast"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { AvatarCropper } from "@/components/AvatarCropper"
import { AccountSecurity } from "@/components/AccountSecurity"
import { cn } from "@/lib/utils"

const TABS = [
  { value: "profile", label: "个人资料", desc: "头像、昵称与签名", icon: UserRound },
  { value: "security", label: "账号安全", desc: "密码、两步验证与设备", icon: ShieldCheck },
  { value: "notify", label: "通知提醒", desc: "邮件提醒设置", icon: Mail },
  { value: "data", label: "数据与账号", desc: "导出数据、注销账号", icon: Download },
] as const

type TabValue = (typeof TABS)[number]["value"]

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  placeholder,
  minLength,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
  placeholder?: string
  minLength?: number
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        minLength={minLength}
        className="pr-10"
        required
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "隐藏密码" : "显示密码"}
        className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

export function SettingsPage() {
  const { user, setUser } = useApp()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [nickname, setNickname] = useState(user?.nickname ?? "")
  const [bio, setBio] = useState(user?.bio ?? "")
  const [avatar, setAvatar] = useState(user?.avatar ?? "")
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [cropFile, setCropFile] = useState<File | null>(null)

  const [deletePassword, setDeletePassword] = useState("")
  const [deleteReason, setDeleteReason] = useState("")
  const [deleting, setDeleting] = useState(false)
  const [deleteErr, setDeleteErr] = useState("")
  const [deletionInfo, setDeletionInfo] = useState<{ open: boolean; status: string }>({ open: false, status: "none" })

  const [oldPassword, setOldPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [savingPass, setSavingPass] = useState(false)
  const [emailNotify, setEmailNotify] = useState(user?.emailNotify ?? false)
  const [savingNotify, setSavingNotify] = useState(false)
  const [passErr, setPassErr] = useState("")

  const fileRef = useRef<HTMLInputElement>(null)

  const tabParam = params.get("tab") as TabValue | null
  const tab: TabValue = TABS.some((t) => t.value === tabParam) ? (tabParam as TabValue) : "profile"

  function changeTab(next: string) {
    const search = new URLSearchParams(params)
    if (next === "profile") search.delete("tab")
    else search.set("tab", next)
    setParams(search, { replace: true })
  }

  async function loadDeletionStatus() {
    try {
      const info = await api<{ open: boolean; status: string }>("/account/deletion")
      setDeletionInfo(info)
    } catch {
      // 忽略加载失败，保持默认
    }
  }

  useEffect(() => {
    loadDeletionStatus()
  }, [])

  useEffect(() => {
    setNickname(user?.nickname ?? "")
    setBio(user?.bio ?? "")
    setAvatar(user?.avatar ?? "")
    setEmailNotify(user?.emailNotify ?? false)
  }, [user])

  if (!user) return <Navigate to="/login?next=/settings" replace />

  const dirty = nickname !== (user.nickname ?? "") || bio !== (user.bio ?? "") || avatar !== (user.avatar ?? "")
  const joined = user.createdAt ? new Date(user.createdAt) : null

  function resetProfile() {
    setNickname(user.nickname ?? "")
    setBio(user.bio ?? "")
    setAvatar(user.avatar ?? "")
  }

  async function uploadAvatar(file: File) {
    setUploading(true)
    try {
      const form = new FormData()
      form.append("file", file)
      const uploaded = await api<{ url: string }>("/uploads", { method: "POST", body: form })
      const url = uploaded.url
      try {
        const saved = await api<User>("/auth/profile", {
          method: "PUT",
          json: { nickname: user.nickname ?? "", bio: user.bio ?? "", avatar: url },
        })
        setAvatar(saved.avatar || url)
        setUser(saved)
        toast.success("头像已更新")
      } catch {
        setAvatar(url)
        toast.success("头像已上传，点击「保存资料」完成设置")
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "上传失败")
    } finally {
      setUploading(false)
      setCropFile(null)
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    setSavingProfile(true)
    try {
      const saved = await api<User>("/auth/profile", { method: "PUT", json: { nickname, bio, avatar } })
      setUser(saved)
      setAvatar(saved.avatar ?? "")
      toast.success("资料已保存")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败")
    } finally {
      setSavingProfile(false)
    }
  }

  function exportAccount() {
    window.location.href = "/api/account/export"
  }

  async function submitDeletion() {
    setDeleteErr("")
    if (!deletePassword) {
      setDeleteErr("请输入密码确认申请")
      return
    }
    if (!window.confirm("确定提交注销申请吗？提交后需管理员审批，审批通过后账号将被匿名化且无法恢复。")) {
      return
    }
    setDeleting(true)
    try {
      await api("/account/deletion", { method: "POST", json: { password: deletePassword, reason: deleteReason } })
      toast.success("注销申请已提交，等待管理员审批")
      setDeletePassword("")
      setDeleteReason("")
      await loadDeletionStatus()
    } catch (err) {
      setDeleteErr(err instanceof Error ? err.message : "申请失败")
    } finally {
      setDeleting(false)
    }
  }

  async function toggleEmailNotify() {
    if (savingNotify) return
    const next = !emailNotify
    setEmailNotify(next)
    setSavingNotify(true)
    try {
      await api("/auth/email-notify", { method: "PUT", json: { enabled: next } })
      toast.success(next ? "已开启邮件提醒" : "已关闭邮件提醒")
    } catch (err) {
      setEmailNotify(!next)
      toast.error(err instanceof Error ? err.message : "保存失败")
    } finally {
      setSavingNotify(false)
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault()
    setPassErr("")
    if (newPassword !== confirm) {
      setPassErr("两次输入的新密码不一致")
      return
    }
    setSavingPass(true)
    try {
      await api("/auth/password", { method: "PUT", json: { oldPassword, newPassword } })
      setOldPassword("")
      setNewPassword("")
      setConfirm("")
      toast.success("密码已更新")
    } catch (err) {
      setPassErr(err instanceof Error ? err.message : "修改失败")
    } finally {
      setSavingPass(false)
    }
  }

  const groupLabel = user.group?.name ?? (user.role === "admin" ? "管理员" : "成员")

  return (
    <div className="mx-auto w-full max-w-[980px]">
      <Link
        to={`/u/${user.id}`}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        返回我的主页
      </Link>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">设置</h1>
          <p className="mt-1 text-sm text-muted-foreground">管理你的公开资料、账号安全与通知方式。</p>
        </div>
        <Button asChild variant="outline" size="sm" className="rounded-lg">
          <Link to={`/u/${user.id}`}>
            <ExternalLink className="size-3.5" />
            查看主页
          </Link>
        </Button>
      </div>

      <div className="mt-6 flex items-center gap-3.5 rounded-2xl border border-border/70 bg-card p-4 shadow-sm sm:gap-4 sm:p-5">
        <UserAvatar user={{ id: user.id, nickname: nickname || user.nickname, avatar }} className="size-12 sm:size-14" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold leading-tight">{nickname || user.nickname || "未设置昵称"}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="rounded-full bg-secondary px-2 py-0.5">UID {user.id}</span>
            <span className="rounded-full bg-secondary px-2 py-0.5">{groupLabel}</span>
            {joined && (
              <span className="hidden sm:inline">
                加入于 {joined.getFullYear()} 年 {joined.getMonth() + 1} 月
              </span>
            )}
          </div>
        </div>
        {user.status === "active" && (
          <span className="hidden shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-600 sm:inline-flex dark:text-emerald-400">
            <Check className="size-3" />
            账号正常
          </span>
        )}
      </div>

      <Tabs value={tab} onValueChange={changeTab} className="mt-5">
        <div className="lg:grid lg:grid-cols-[236px_minmax(0,1fr)] lg:items-start lg:gap-6">
          <TabsList className="grid h-auto w-full grid-cols-2 items-stretch justify-stretch gap-1.5 rounded-2xl border border-border/70 bg-card p-1.5 shadow-sm lg:sticky lg:top-[76px] lg:grid-cols-1 lg:gap-1 lg:p-2">
            {TABS.map(({ value, label, desc, icon: Icon }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="group flex h-auto items-center justify-start gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground data-[state=active]:bg-secondary data-[state=active]:text-foreground data-[state=active]:shadow-none lg:px-3.5"
              >
                <Icon className="size-4 shrink-0" />
                <span className="min-w-0 text-left leading-tight">
                  <span className="block truncate">{label}</span>
                  <span className="hidden truncate text-[11px] font-normal text-muted-foreground lg:block">{desc}</span>
                </span>
                <span className="ml-auto hidden size-1.5 shrink-0 rounded-full bg-foreground opacity-0 transition-opacity group-data-[state=active]:opacity-100 lg:block" />
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="mt-4 min-w-0 lg:mt-0">
            <TabsContent value="profile" className="mt-0 space-y-5 focus-visible:outline-none">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <UserRound className="size-4 text-muted-foreground" />
                    公开资料
                  </CardTitle>
                  <CardDescription>昵称与头像会显示在帖子、回复和主页中。</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={saveProfile} className="space-y-6">
                    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-5">
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          e.target.value = ""
                          if (!file) return
                          if (!file.type.startsWith("image/")) {
                            toast.error("请选择图片文件")
                            return
                          }
                          if (file.size > 8 * 1024 * 1024) {
                            toast.error("图片不能超过 8MB")
                            return
                          }
                          setCropFile(file)
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        disabled={uploading}
                        title="点击更换头像"
                        className="group relative size-24 shrink-0 overflow-hidden rounded-full ring-1 ring-border transition-shadow hover:ring-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:size-24"
                      >
                        <UserAvatar user={{ id: user.id, nickname, avatar }} className="size-full text-2xl ring-0" />
                        <span className="absolute inset-0 hidden place-items-center bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 sm:grid">
                          <Camera className="size-5" />
                        </span>
                        <span className="absolute bottom-1 right-1 grid size-7 place-items-center rounded-full bg-background text-foreground shadow ring-1 ring-border sm:hidden">
                          <Camera className="size-3.5" />
                        </span>
                      </button>
                      <div className="min-w-0 flex-1 text-center sm:text-left">
                        <p className="truncate text-base font-semibold">{nickname || "未设置昵称"}</p>
                        <p className="mt-1 text-xs text-muted-foreground">支持 JPG / PNG，不超过 8MB，上传后可裁剪。</p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-3 rounded-lg"
                          onClick={() => fileRef.current?.click()}
                          disabled={uploading}
                        >
                          <Camera className="size-3.5" />
                          {uploading ? "上传中…" : "更换头像"}
                        </Button>
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-2">
                      <Label htmlFor="nickname">昵称</Label>
                      <Input
                        id="nickname"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        maxLength={32}
                        placeholder="展示给其他用户的名字"
                      />
                      <p className="text-xs text-muted-foreground">留空则显示用户名，最多 32 字。</p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="bio">签名</Label>
                      <Textarea
                        id="bio"
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        maxLength={200}
                        rows={4}
                        placeholder="用一句话介绍自己"
                        className="resize-none"
                      />
                      <p className="text-right text-xs text-muted-foreground">{bio.length}/200</p>
                    </div>

                    <div className="flex flex-col-reverse gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs text-muted-foreground">
                        {uploading ? "头像上传中…" : dirty ? "有未保存的修改" : "资料已是最新"}
                      </p>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          className="flex-1 sm:flex-none"
                          onClick={resetProfile}
                          disabled={!dirty || savingProfile || uploading}
                        >
                          重置
                        </Button>
                        <Button type="submit" className="flex-1 sm:flex-none" disabled={savingProfile || uploading || !dirty}>
                          {savingProfile ? "保存中…" : "保存资料"}
                        </Button>
                      </div>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="security" className="mt-0 space-y-5 focus-visible:outline-none">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldCheck className="size-4 text-muted-foreground" />
                    登录密码
                  </CardTitle>
                  <CardDescription>修改后当前登录状态会保留，其他设备需重新登录。</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={savePassword} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="old">原密码</Label>
                      <PasswordInput
                        id="old"
                        value={oldPassword}
                        onChange={setOldPassword}
                        autoComplete="current-password"
                        placeholder="输入当前使用的密码"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new">新密码</Label>
                      <PasswordInput
                        id="new"
                        value={newPassword}
                        onChange={setNewPassword}
                        autoComplete="new-password"
                        placeholder="至少 8 位"
                        minLength={8}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="confirm">确认新密码</Label>
                      <PasswordInput
                        id="confirm"
                        value={confirm}
                        onChange={setConfirm}
                        autoComplete="new-password"
                        placeholder="再次输入新密码"
                        minLength={8}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">建议使用 8 位以上、包含字母和数字的组合。</p>
                    {passErr && (
                      <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                        {passErr}
                      </p>
                    )}
                    <div className="border-t border-border/60 pt-4">
                      <Button type="submit" className="w-full sm:w-auto" disabled={savingPass}>
                        {savingPass ? "更新中…" : "更新密码"}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
              <AccountSecurity />
            </TabsContent>

            <TabsContent value="notify" className="mt-0 space-y-5 focus-visible:outline-none">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Mail className="size-4 text-muted-foreground" />
                    邮件提醒
                  </CardTitle>
                  <CardDescription>有人回复、@你或给你发私信时，会向注册邮箱发送提醒。</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-secondary/30 px-3.5 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">接收邮件提醒</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {emailNotify ? "已开启，每天最多 10 封" : "已关闭，仅站内通知"}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={emailNotify}
                      aria-label="邮件提醒"
                      disabled={savingNotify}
                      onClick={toggleEmailNotify}
                      className={cn(
                        "relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50",
                        emailNotify ? "bg-foreground" : "bg-foreground/15",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 size-5 rounded-full bg-background shadow ring-1 ring-black/10 transition-transform",
                          emailNotify ? "translate-x-[22px]" : "translate-x-0.5",
                        )}
                      />
                    </button>
                  </div>
                  <ul className="mt-4 space-y-2 text-xs text-muted-foreground">
                    <li className="flex gap-2">
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-muted-foreground/60" />
                      触发场景：帖子被回复、被 @、收到私信、私信被回复。
                    </li>
                    <li className="flex gap-2">
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-muted-foreground/60" />
                      邮箱未验证时无法开启，请先在注册邮箱完成验证。
                    </li>
                  </ul>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="data" className="mt-0 space-y-5 focus-visible:outline-none">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Download className="size-4 text-muted-foreground" />
                    数据导出
                  </CardTitle>
                  <CardDescription>下载你的资料、主题、回复与收藏（JSON 文件）。</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={exportAccount}>
                    <Download className="size-4" />
                    导出我的数据
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-destructive/30">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base text-destructive">
                    <UserX className="size-4" />
                    注销账号
                  </CardTitle>
                  <CardDescription>
                    提交注销申请后需管理员审批；审批通过后身份匿名化、全部登录吊销，内容保留并归属「已注销用户」。
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {!deletionInfo.open ? (
                    <p className="rounded-lg bg-secondary/40 px-3 py-2.5 text-sm text-muted-foreground">
                      站点当前未开放自助注销申请，如需注销请联系管理员。
                    </p>
                  ) : deletionInfo.status === "open" ? (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
                      你的注销申请正在等待管理员审批，请耐心等待。
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {deletionInfo.status === "rejected" && (
                        <p className="rounded-lg border border-border bg-secondary/50 p-2 text-xs text-muted-foreground">
                          上一次申请已被管理员驳回，你可以修改理由后重新提交。
                        </p>
                      )}
                      <div className="space-y-2">
                        <Label htmlFor="deleteReason">申请理由（选填）</Label>
                        <Textarea
                          id="deleteReason"
                          value={deleteReason}
                          onChange={(e) => setDeleteReason(e.target.value)}
                          maxLength={500}
                          rows={3}
                          placeholder="简单说明注销原因，便于管理员审核"
                          className="resize-none"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="deletePass">登录密码</Label>
                        <PasswordInput
                          id="deletePass"
                          value={deletePassword}
                          onChange={setDeletePassword}
                          autoComplete="current-password"
                          placeholder="确认身份"
                        />
                      </div>
                      {deleteErr && (
                        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                          {deleteErr}
                        </p>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full border-destructive/50 text-destructive hover:bg-destructive/10 sm:w-auto"
                        disabled={deleting}
                        onClick={submitDeletion}
                      >
                        {deleting ? "提交中…" : "提交注销申请"}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </div>
        </div>
      </Tabs>

      <AvatarCropper file={cropFile} onCancel={() => setCropFile(null)} onDone={uploadAvatar} />
    </div>
  )
}
