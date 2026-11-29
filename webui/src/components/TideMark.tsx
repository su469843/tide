import { cn } from "@/lib/utils"

export function TideMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="1.5" opacity="0.9" />
      <circle cx="16" cy="11.2" r="2.5" fill="currentColor" />
      <path
        d="M6.9 19.4c3.1 0 4.7-3.7 7.6-3.7 2.2 0 3.3 2.2 4.7 2.2 1.7 0 2.6-2.2 4.9-2.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M8.7 24c2.8 0 4.3-2.9 6.8-2.9 1.9 0 2.9 1.8 4.1 1.8 1.4 0 2.2-1.8 4.2-1.8"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.38"
      />
    </svg>
  )
}
