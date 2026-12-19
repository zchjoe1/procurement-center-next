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
const ROWS = ["w-20", "w-16", "w-24", "w-20", "w-16", "w-24"]

/** The two panels while the costs load, at their own heights, so nothing
 *  moves when the data lands: the rose, then the summary and its rows. */
export function SpendSkeleton({ split }: { split: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading cloud spend"
      className={split}
    >
      <FramePanel className="flex aspect-square items-center justify-center @2xl/c54:aspect-auto">
        <Skeleton className="size-96 max-w-full rounded-full" />
      </FramePanel>
      <FramePanel className="flex flex-col gap-4">
        <div className="flex h-8 items-center">
          <Skeleton className="h-3.5 w-24" />
        </div>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-2 w-full rounded-full" />
        <div className="flex h-4 items-center justify-between">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-3 w-20" />
        </div>
        <div className="flex flex-col">
          <div className="flex h-8 items-center gap-3">
            <Skeleton className="h-3 w-16" />
          </div>
          {ROWS.map((width, index) => (
            <div key={index} className="flex h-10 items-center gap-2">
              <Skeleton className="size-2.5 rounded-full" />
              <Skeleton className={cn("h-3.5", width)} />
              <Skeleton className="ms-auto h-3.5 w-14" />
              <Skeleton className="h-3.5 w-12" />
            </div>
          ))}
        </div>
      </FramePanel>
    </div>
  )
}

/** No billing export, no costs: the first step is connecting one. */
export function SpendEmpty({ onCopy }: { onCopy: () => void }) {
  return (
    <Empty className="min-h-80">
      <EmptyHeader>
        <EmptyMedia variant="icon">{UI_ICONS.connect}</EmptyMedia>
        <EmptyTitle>No Costs Yet</EmptyTitle>
        <EmptyDescription>
          Connect a billing export to start tracking spend.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button type="button" variant="outline" size="sm" onClick={onCopy}>
          {UI_ICONS.copy}
          Copy Command
        </Button>
      </EmptyContent>
    </Empty>
  )
}

/** The billing export failed: what broke, and a Retry that recovers. */
export function SpendError({ onRetry }: { onRetry: () => void }) {
  return (
    <Empty className="min-h-80">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="text-destructive">
          {UI_ICONS.error}
        </EmptyMedia>
        <EmptyTitle>Costs Unavailable</EmptyTitle>
        <EmptyDescription>
          The billing export timed out. Budgets are unchanged.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {UI_ICONS.retry}
          Retry
        </Button>
      </EmptyContent>
    </Empty>
  )
}