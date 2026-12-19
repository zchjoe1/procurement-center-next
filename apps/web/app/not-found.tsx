import Link from "next/link"

import { Button } from "@/components/ui/button"

// Next 对未匹配路径与显式 notFound() 都用这个页面。
export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6 text-center">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium tracking-widest text-muted-foreground uppercase">
          404
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          页面不存在
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          你访问的页面不存在，或已经移动到别处。
        </p>
      </div>
      {/* Base UI 通过 render 组合，不是 shadcn 的 asChild；渲染到非原生 button
          时必须 nativeButton={false}，否则 Base UI 会丢掉按钮语义并告警。 */}
      <Button nativeButton={false} render={<Link href="/" />}>
        返回首页
      </Button>
    </main>
  )
}
