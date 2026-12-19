"use client"

import { useEffect } from "react"
import { TriangleAlertIcon } from "lucide-react"

import { Frame, FramePanel } from "@/components/reui/frame"
import { Button } from "@/components/ui/button"

/**
 * 业务页的错误边界：只接管 (app) 这一段，侧栏与顶栏照常，出错时用户还能换页，
 * 不必刷新整站。根级 app/error.tsx 仍是兜底。
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="flex w-full flex-1 items-start justify-center">
      <Frame stacked spacing="sm" className="w-full max-w-xl">
        <FramePanel className="flex flex-col items-center gap-3 py-14 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <TriangleAlertIcon className="size-5" aria-hidden="true" />
          </span>
          <h2 className="text-base font-semibold tracking-tight">这一页没能加载出来</h2>
          <p className="max-w-sm text-xs leading-5 text-muted-foreground text-pretty">
            可能是数据服务暂时不可用。可以重试一次；如果一直失败，刷新页面或稍后再来，
            具体原因在浏览器控制台。
          </p>
          <Button onClick={reset} className="mt-1">
            重试
          </Button>
        </FramePanel>
      </Frame>
    </div>
  )
}
