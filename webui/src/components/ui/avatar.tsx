import * as React from "react"
import { cn } from "@/lib/utils"

interface AvatarProps extends React.ComponentProps<"div"> {
  src?: string
  alt?: string
  fallback?: string
}

function Avatar({ src, alt, fallback, className, ...props }: AvatarProps) {
  return (
    <div
      data-slot="avatar"
      className={cn(
        "relative flex size-9 shrink-0 overflow-hidden rounded-full bg-accent text-accent-foreground ring-1 ring-border/60",
        className,
      )}
      {...props}
    >
      {src ? (
        <img
          src={src}
          alt={alt || ""}
          loading="lazy"
          decoding="async"
          className="aspect-square size-full object-cover"
        />
      ) : (
        <span className="flex size-full items-center justify-center text-sm font-semibold">{fallback || "?"}</span>
      )}
    </div>
  )
}

export { Avatar }
