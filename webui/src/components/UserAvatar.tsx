import { Avatar } from "@/components/ui/avatar"
import { displayName, initials } from "@/lib/format"
import type { User } from "@/lib/types"

export function UserAvatar({ user, className }: { user?: Pick<User, "nickname" | "avatar"> | null; className?: string }) {
  const name = displayName(user)
  return <Avatar src={user?.avatar || undefined} alt={name} fallback={initials(name)} className={className} />
}
