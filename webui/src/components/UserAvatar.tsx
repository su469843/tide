import { Avatar } from "@/components/ui/avatar"
import { displayName, initials } from "@/lib/format"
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
  const fallbackSrc = `/avatars/${String(((id - 1) % 12) + 1).padStart(2, "0")}.svg`
  return <Avatar src={user?.avatar || fallbackSrc} alt={name} fallback={initials(name)} className={className} />
}
