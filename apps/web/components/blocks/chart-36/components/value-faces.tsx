import { type ReactNode } from "react"
import { cn } from "cn"

import { SWATCHES, type SeriesKey } from "./data"

/** Trims a label to its caps, so `items-center` lines the letters up with
 *  the dot or control beside it. Needs a fixed-height row. */
export const CAP_BOX = "[text-box:trim-both_cap_alphabetic]"
/** CAP_BOX for a label that truncates: clips across only, so descenders stay. */
export const CAP_TRUNCATE = `${CAP_BOX} overflow-x-clip text-ellipsis whitespace-nowrap`

export function DotSeparator() {
  return (
    <span
      aria-hidden="true"
      className="size-1 shrink-0 rounded-full bg-muted-foreground/40"
    />
  )
}

export function SeriesDot({ series }: { series: SeriesKey }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-2 shrink-0 rounded-full", SWATCHES[series])}
    />
  )
}

/** The margin line's key: a short stroke with a dot at its end. */
export function LineKey() {
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center">
      <span className={cn("h-0.5 w-2.5 rounded-full", SWATCHES.margin)} />
      <span className={cn("-ms-0.5 size-1.5 rounded-full", SWATCHES.margin)} />
    </span>
  )
}

/** A projected margin's key: the forecast leg's hollow dot. */
export function ProjectedKey() {
  return (
    <span
      aria-hidden="true"
      className="size-2 shrink-0 rounded-full border-[1.5px] border-emerald-600 dark:border-emerald-400"
    />
  )
}

/** The feed's state: green while entries post, with one ring sent out on a
 *  loop when `pulse` is on; muted while paused. */
export function LiveDot({ live, pulse }: { live: boolean; pulse: boolean }) {
  return (
    <span aria-hidden="true" className="relative flex size-1.5 shrink-0">
      {live && pulse ? (
        <span className="chart-36-ping absolute inset-0 rounded-full bg-success" />
      ) : null}
      <span
        className={cn(
          "relative size-1.5 rounded-full transition-colors duration-200 ease-[ease]",
          live ? "bg-success" : "bg-muted-foreground/50"
        )}
      />
    </span>
  )
}

/** The target's key: a short dashed stroke. */
export function TargetKey() {
  return (
    <span
      aria-hidden="true"
      className="w-3 shrink-0 border-t-2 border-dashed border-muted-foreground/70"
    />
  )
}

/** A text-xs fact on a status line: cap-trimmed inside an h-4 row. */
export function Fact({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <span className={cn("flex h-4 items-center", className)}>
      <span className={CAP_BOX}>{children}</span>
    </span>
  )
}
