import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { TideMark } from "@/components/TideMark"

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-accent text-accent-foreground">
        <TideMark className="size-8" />
      </span>
      <h1 className="mt-5 font-display text-4xl font-semibold">404</h1>
      <p className="mt-2 text-muted-foreground">这片海域没有你要找的页面。</p>
      <Button asChild className="mt-6">
        <Link to="/">返回首页</Link>
      </Button>
    </div>
  )
}
