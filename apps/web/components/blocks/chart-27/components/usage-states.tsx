import { FramePanel } from "@/components/reui/frame"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"

import { UI_ICONS } from "./icons"

// Varied widths, so the rows read as names, not a uniform grid.
const ROWS = ["w-20", "w-14", "w-12", "w-16", "w-28", "w-12"]

/** The two panels while the counts load, at their own heights, so nothing
 *  moves when the data lands: the donut's ring, then the table's rows. */
export function UsageSkeleton({ split }: { split: string }) {
  return (
    <div aria-busy="true" aria-label="正在加载采购品类数据" className={split}>
      <FramePanel className="flex min-h-72 items-center justify-center">
        <Skeleton className="size-60 rounded-full" />
      </FramePanel>
      <FramePanel className="flex min-h-82 flex-col gap-5">
        <Skeleton className="h-4 w-28" />
        {ROWS.map((width, index) => (
          <div key={index} className="flex h-5 items-center gap-3">
            <Skeleton className="size-2.5 rounded-full" />
            <Skeleton className={cn("h-3.5", width)} />
            <Skeleton className="ms-auto h-3.5 w-14" />
            <Skeleton className="h-1.5 w-24 @max-md/c27:hidden" />
          </div>
        ))}
      </FramePanel>
    </div>
  )
}

/** A site with no tag sends no visits: the first step is adding it. */
export function UsageEmpty({ onCopy }: { onCopy: () => void }) {
  return (
    <Empty className="min-h-72">
      <EmptyHeader>
        <EmptyMedia variant="icon">{UI_ICONS.globe}</EmptyMedia>
        <EmptyTitle>暂无数据</EmptyTitle>
        <EmptyDescription>
          接入数据后即可按品类查看采购额。
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button type="button" variant="outline" size="sm" onClick={onCopy}>
          {UI_ICONS.snippet}
          复制标签
        </Button>
      </EmptyContent>
    </Empty>
  )
}

/** The analytics service failed: what broke, and a Retry that recovers. */
export function UsageError({ onRetry }: { onRetry: () => void }) {
  return (
    <Empty className="min-h-72">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="text-destructive">
          {UI_ICONS.error}
        </EmptyMedia>
        <EmptyTitle>数据不可用</EmptyTitle>
        <EmptyDescription>
          数据服务响应超时，请重试。
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {UI_ICONS.retry}
          重试
        </Button>
      </EmptyContent>
    </Empty>
  )
}