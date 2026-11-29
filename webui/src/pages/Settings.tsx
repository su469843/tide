import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowLeft, Camera, ShieldCheck, UserRound } from "lucide-react"
import { api } from "@/lib/api"
import type { User } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { useToast } from "@/components/Toast"
import { Avatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { AvatarCropper } from "@/components/AvatarCropper"

export function SettingsPage() {
  const { user, setUser } = useApp()
  const toast = useToast()
  const [nickname, setNickname] = useState(user?.nickname ?? "")
  const [bio, setBio] = useState(user?.bio ?? "")
  const [avatar, setAvatar] = useState(user?.avatar ?? "")
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [cropFile, setCropFile] = useState<File | null>(null)

  const [oldPassword, setOldPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [savingPass, setSavingPass] = useState(false)
  const [passErr, setPassErr] = useState("")

  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setNickname(user?.nickname ?? "")
    setBio(user?.bio ?? "")
    setAvatar(user?.avatar ?? "")
  }, [user])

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
          json: { nickname: user?.nickname ?? "", bio: user?.bio ?? "", avatar: url },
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

  return (
    <div className="mx-auto w-full max-w-[980px]">
      <Link to="/me" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeft className="size-3.5" />
        我的
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">设置</h1>
      <p className="mt-1 text-sm text-muted-foreground">管理你的公开资料与登录密码。</p>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserRound className="size-4 text-muted-foreground" />
              公开资料
            </CardTitle>
            <CardDescription>昵称与头像会显示在帖子、回复和主页中。</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveProfile} className="space-y-5">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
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
                  className="group relative size-20 shrink-0 self-center overflow-hidden rounded-full ring-1 ring-border transition-shadow hover:ring-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-24 sm:self-auto"
                >
                  <Avatar src={avatar} fallback={(nickname || "?").charAt(0)} className="size-full text-2xl ring-0" />
                  <span className="absolute inset-0 grid place-items-center bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Camera className="size-5" />
                  </span>
                  <span className="absolute bottom-0.5 right-0.5 grid size-6 place-items-center rounded-full bg-background text-foreground shadow ring-1 ring-border sm:hidden">
                    <Camera className="size-3" />
                  </span>
                </button>
                <div className="min-w-0 flex-1 space-y-1.5 text-center sm:text-left">
                  <p className="truncate text-base font-medium">{nickname || "未设置昵称"}</p>
                  <p className="text-xs text-muted-foreground">UID {user?.id}</p>
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                      {user?.group?.name ?? (user?.role === "admin" ? "管理员" : "成员")}
                    </span>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      更换头像
                    </button>
                    {avatar && (
                      <button
                        type="button"
                        onClick={() => setAvatar("")}
                        className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                      >
                        恢复默认
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <Separator />

              <div className="space-y-2">
                <Label htmlFor="nickname">昵称</Label>
                <Input id="nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={32} placeholder="展示给其他用户的名字" />
                <p className="text-xs text-muted-foreground">留空则显示用户名，最多 32 字。</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="bio">签名</Label>
                <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={200} rows={4} placeholder="用一句话介绍自己" className="resize-none" />
                <p className="text-right text-xs text-muted-foreground">{bio.length}/200</p>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={savingProfile || uploading}>
                  {savingProfile ? "保存中…" : uploading ? "上传中…" : "保存资料"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-5">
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
                  <Input id="old" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} autoComplete="current-password" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new">新密码</Label>
                  <Input id="new" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="至少 8 位" autoComplete="new-password" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm">确认新密码</Label>
                  <Input id="confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
                </div>
                {passErr && <p className="text-sm text-destructive">{passErr}</p>}
                <Button type="submit" variant="outline" className="w-full" disabled={savingPass}>
                  {savingPass ? "更新中…" : "更新密码"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      <AvatarCropper file={cropFile} onCancel={() => setCropFile(null)} onDone={uploadAvatar} />
    </div>
  )
}
