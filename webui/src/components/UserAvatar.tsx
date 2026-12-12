import { Avatar } from "@/components/ui/avatar"
import { displayName, initials, thumbUrl } from "@/lib/format"
import type { User } from "@/lib/types"

export function UserAvatar({
  user,
  className,
}: {
  user?: (Pick<User, "nickname" | "avatar"> & { id?: number }) | null
  className?: string
}) {
  const name = displayName(user)
  const id = user?.id && user.id > 0 ? user.id : 1
  const fallbackSrc = `/avatars/tide/${(id - 1) % 57}.png`
  // 上传头像常常是几 MB 的原图，列表里按 240px 取缩略图；内置头像和外链原样返回。
  const src = user?.avatar ? thumbUrl(user.avatar, 240) : fallbackSrc
  return <Avatar src={src} alt={name} fallback={initials(name)} className={className} />
}
