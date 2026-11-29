import { useRef, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { ArrowLeft, KeyRound, UserRound } from "lucide-react"
import { api } from "@/lib/api"
import type { User } from "@/lib/types"
import { useApp } from "@/context/AppContext"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import { UserAvatar } from "@/components/UserAvatar"
import { Empty } from "@/components/Empty"
import { displayName } from "@/lib/format"
import { useToast } from "@/components/Toast"

export function SettingsPage() {
  const { user, setUser } = useApp()
  const toast = useToast()
  const navigate = useNavigate()
  const [nickname, setNickname] = useState(user?.nickname || "")
  const [bio, setBio] = useState(user?.bio || "")
  const [avatar, setAvatar] = useState(user?.avatar || "")
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileErr, setProfileErr] = useState("")
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const avatarFileRef = useRef<HTMLInputElement>(null)

  const [oldPassword, setOldPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [savingPass, setSavingPass] = useState(false)
  const [passErr, setPassErr] = useState("")

  if (!user) {
    return (
      <Empty
        title="请先登录"
        description="登录后即可管理你的资料。"
        action={
          <Button asChild size="sm">
            <Link to={`/login?next=${encodeURIComponent("/settings")}`}>去登录</Link>
          </Button>
        }
      />
    )
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    setSavingProfile(true)
    setProfileErr("")
    try {
      await api<User>("/auth/profile", { method: "PUT", json: { nickname, bio, avatar } })
      setUser({ ...user!, nickname, bio, avatar })
      toast.success("资料已保存")
    } catch (e: any) {
      setProfileErr(e.message || "保存失败")
    } finally {
      setSavingProfile(false)
    }
  }

  async function uploadAvatar(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("请选择图片文件")
      return
    }
    if (file.size > 6 * 1024 * 1024) {
      toast.error("头像不能超过 6MB")
      return
    }
    setUploadingAvatar(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/uploads", { method: "POST", body: fd, credentials: "same-origin" })
      const payload = await res.json().catch(() => null)
      if (!res.ok || payload?.ok === false) throw new Error(payload?.error || "头像上传失败")
      setAvatar(payload.data.url)
      toast.success("头像已上传，保存资料后生效")
    } catch (e: any) {
      toast.error(e?.message || "头像上传失败")
    } finally {
      setUploadingAvatar(false)
      if (avatarFileRef.current) avatarFileRef.current.value = ""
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
      await api("/auth/password", { method: "POST", json: { oldPassword, newPassword } })
      toast.success("密码已更新")
      setOldPassword("")
      setNewPassword("")
      setConfirm("")
    } catch (e: any) {
      setPassErr(e.message || "修改失败")
    } finally {
      setSavingPass(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="-ml-2">
          <ArrowLeft className="size-4" /> 返回
        </Button>
      </div>

      <div>
        <h1 className="text-[26px] font-semibold tracking-tight">账号设置</h1>
        <p className="mt-1 text-sm text-muted-foreground">管理你的公开资料与登录密码。</p>
      </div>

      <Card className="gap-0 rounded-xl p-5 shadow-none sm:p-6">
        <div className="flex items-center gap-2 text-sm font-medium">
          <UserRound className="size-4" /> 公开资料
        </div>
        <Separator className="my-4" />

        <div className="mb-5 flex items-center gap-4">
          <UserAvatar user={{ id: user?.id, nickname, avatar }} className="size-14 text-lg" />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold">{displayName({ nickname })}</p>
            <p className="truncate text-sm text-muted-foreground">UID {user.id}</p>
          </div>
        </div>

        <form onSubmit={saveProfile} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nickname">昵称</Label>
            <Input
              id="nickname"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="对外显示的名字，留空则显示用户名"
              maxLength={32}
            />
          </div>
          <div className="space-y-2">
            <Label>头像</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => avatarFileRef.current?.click()}
                disabled={uploadingAvatar}
              >
                {uploadingAvatar ? "上传中…" : "上传头像"}
              </Button>
              {avatar && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setAvatar("")}>
                  移除
                </Button>
              )}
              <input
                ref={avatarFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) uploadAvatar(file)
                }}
              />
            </div>
            <Input
              id="avatar"
              value={avatar}
              onChange={(e) => setAvatar(e.target.value)}
              placeholder="https://…，或使用上方上传"
            />
            <p className="text-xs text-muted-foreground">支持 JPG、PNG、WebP，最大 6MB；上传后可再微调地址。</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="bio">个人签名</Label>
            <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={200} placeholder="介绍一下自己" />
          </div>
          {profileErr && <p className="text-sm text-destructive">{profileErr}</p>}
          <Button type="submit" disabled={savingProfile}>
            {savingProfile ? "保存中…" : "保存资料"}
          </Button>
        </form>
      </Card>

      <Card className="gap-0 rounded-xl p-5 shadow-none sm:p-6">
        <div className="flex items-center gap-2 text-sm font-medium">
          <KeyRound className="size-4" /> 修改密码
        </div>
        <Separator className="my-4" />
        <form onSubmit={savePassword} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="old">原密码</Label>
            <Input id="old" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} autoComplete="current-password" required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="new">新密码</Label>
              <Input id="new" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="至少 8 位" autoComplete="new-password" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm">确认新密码</Label>
              <Input id="confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
            </div>
          </div>
          {passErr && <p className="text-sm text-destructive">{passErr}</p>}
          <Button type="submit" variant="outline" disabled={savingPass}>
            {savingPass ? "更新中…" : "更新密码"}
          </Button>
        </form>
      </Card>
    </div>
  )
}
