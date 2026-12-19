import type { ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import { formatPoints } from "./format"
import { UI_ICONS } from "./icons"

/** Trims a label to its caps, so `items-center` centres the letters exactly.
 *  Needs a fixed-height row. */
export const CAP_BOX = "[text-box:trim-both_cap_alphabetic]"
export const CAP_TRUNCATE = `${CAP_BOX} overflow-x-clip text-ellipsis whitespace-nowrap`

/** A slice's face: a dot in the slice's own color, on every surface. */
export function SliceDot({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="size-2.5 shrink-0 rounded-full"
      style={{ background: color }}
    />
  )
}

export function DotSeparator() {
  return (
    <span
      aria-hidden="true"
      className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"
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

/** Under this gap a share counts as unchanged. */
const FLAT = 0.0005

/** A share's move on the period before, in points: up and down read as
 *  state, a flat share stays neutral. */
export function ChangeBadge({ change }: { change: number }) {
  if (Math.abs(change) < FLAT) {
    return (
      <Badge variant="outline">
        <span className={cn(CAP_BOX, "tabular-nums")}>{formatPoints(0)}</span>
      </Badge>
    )
  }
  const up = change > 0
  return (
    <Badge variant={up ? "success-light" : "destructive-light"}>
      {up ? UI_ICONS.up : UI_ICONS.down}
      <span className="sr-only">{up ? "上升" : "下降"}</span>
      <span className={cn(CAP_BOX, "tabular-nums")}>
        {formatPoints(change)}
      </span>
    </Badge>
  )
}

/** A version under the support line: its share of every visitor is too
 *  small to keep testing against. */
export function UnderLineBadge({ line }: { line: string }) {
  return (
    <Badge variant="warning-light">
      <span className={CAP_BOX}>{`低于 ${line}`}</span>
    </Badge>
  )
}

const LINE_TICKS = { "0.5": 4, "1": 8, "2": 12 } as const

/** A support line's face: a short track with the line's tick along it. */
export function LineFace({ line }: { line: keyof typeof LINE_TICKS }) {
  const x = LINE_TICKS[line]
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="size-4 shrink-0"
    >
      <path
        d="M2 10h12"
        stroke="currentColor"
        strokeOpacity={0.4}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <path
        d={`M${x} 5v8`}
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
      />
    </svg>
  )
}