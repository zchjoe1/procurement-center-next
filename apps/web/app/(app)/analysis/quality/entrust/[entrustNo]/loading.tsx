import { Frame, FramePanel } from "@/components/reui/frame"
import { Spinner } from "@/components/ui/spinner"

// 详情走本地快照（0.4s 左右），桥兜底才可能慢；先给一块占位，别让整页白着。

export default function Loading() {
  return (
    <div className="flex w-full flex-1 items-start justify-center">
      <Frame stacked spacing="sm" className="w-full">
        <FramePanel className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-xs">
          <Spinner className="size-4" />
          正在读取检测明细…
        </FramePanel>
      </Frame>
    </div>
  )
}
