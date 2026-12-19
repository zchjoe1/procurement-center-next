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

// Varied widths, so the keys and figures read as words, not a uniform grid.
const LEGEND = ["w-16", "w-20", "w-28", "w-14"]
const TILES = ["w-20", "w-24", "w-20", "w-14"]
const ENTRIES = ["w-28", "w-24", "w-32"]

/** The three panels while the ledger loads, at their own heights, so nothing
 *  moves when the figures land: the stats, the plot, the entry strip. */
export function MarginSkeleton() {
  return (
    <>
      <FramePanel
        role="status"
        aria-busy="true"
        aria-label="Loading operating margin"
        className="@container"
      >
        <div className="grid grid-cols-2 gap-5 @2xl:grid-cols-4">
          {TILES.map((width, index) => (
            <div
              key={index}
              className="flex flex-col gap-2"
            >
              <div className="flex h-5 items-center">
                <Skeleton className="h-3.5 w-20" />
              </div>
              <Skeleton className={cn("h-5", width)} />
              <div className="flex h-4 items-center">
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
          ))}
        </div>
      </FramePanel>
      <FramePanel aria-hidden="true" className="flex flex-col gap-4">
        <div className="flex h-4 flex-wrap items-center gap-x-4">
          {LEGEND.map((width, index) => (
            <Skeleton key={index} className={cn("h-3", width)} />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </FramePanel>
      <FramePanel aria-hidden="true">
        <div className="flex h-5 items-center gap-5">
          {ENTRIES.map((width, index) => (
            <Skeleton key={index} className={cn("h-3", width)} />
          ))}
        </div>
      </FramePanel>
    </>
  )
}

/** A year with nothing posted: the first step is pulling the ledger. */
export function MarginEmpty({ onSync }: { onSync: () => void }) {
  return (
    <FramePanel>
      <Empty className="min-h-96">
        <EmptyHeader>
          <EmptyMedia variant="icon">{UI_ICONS.empty}</EmptyMedia>
          <EmptyTitle>No Entries Yet</EmptyTitle>
          <EmptyDescription>
            No entries have posted this fiscal year.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button type="button" variant="outline" size="sm" onClick={onSync}>
            {UI_ICONS.sync}
            Sync Now
          </Button>
        </EmptyContent>
      </Empty>
    </FramePanel>
  )
}

/** The feed dropped: what broke, and a Retry that reconnects it. */
export function MarginError({ onRetry }: { onRetry: () => void }) {
  return (
    <FramePanel>
      <Empty className="min-h-96">
        <EmptyHeader>
          <EmptyMedia variant="icon" className="text-destructive">
            {UI_ICONS.error}
          </EmptyMedia>
          <EmptyTitle>Ledger Unavailable</EmptyTitle>
          <EmptyDescription>
            The live feed stopped responding. Retry to reconnect.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            {UI_ICONS.sync}
            Retry
          </Button>
        </EmptyContent>
      </Empty>
    </FramePanel>
  )
}
