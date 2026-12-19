import type { ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import { formatChange, formatUsd } from "./format"
import { UI_ICONS } from "./icons"
import type { Status } from "./spend"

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

/** The rose's legend marks, as the rose draws them: the dashed budget
 *  ring, an at risk edge and overspend past the ring. */
export function LegendKey({ mark }: { mark: "budget" | "risk" | "over" }) {
  return mark === "budget" ? (
    <svg aria-hidden="true" viewBox="0 0 12 4" className="h-1 w-3 shrink-0">
      <path
        d="M0 2h12"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeDasharray="2.5 2"
      />
    </svg>
  ) : (
    <span
      aria-hidden="true"
      className={cn(
        "h-1.5 w-3 shrink-0 rounded-full",
        mark === "risk" ? "bg-warning" : "bg-destructive"
      )}
    />
  )
}

/** A budget state's text tone, wherever a figure carries it. */
export const STATUS_TEXT: Record<Exclude<Status, null>, string> = {
  over: "text-destructive",
  risk: "text-warning-foreground dark:text-warning",
}

/** What is left of a budget, or how far past it: a short, cap-trimmed
 *  fact in a quiet tone, as the badge beside it already carries the alarm. */
export function HeadroomText({
  headroom,
  className,
}: {
  headroom: number
  className?: string
}) {
  return (
    <span
      className={cn("text-muted-foreground tabular-nums", CAP_BOX, className)}
    >
      {headroom < 0
        ? `超出 ${formatUsd(-headroom)}`
        : `尚差 ${formatUsd(headroom)}`}
    </span>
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

/** A budget state reads as one small badge: over budget, or at risk of it;
 *  small so it stays a tag beside a dense row's name. */
export function StatusBadge({ status }: { status: Exclude<Status, null> }) {
  return status === "over" ? (
    <Badge variant="destructive-light" size="sm">
      <span className={CAP_BOX}>超计划</span>
    </Badge>
  ) : (
    <Badge variant="warning-light" size="sm">
      <span className={CAP_BOX}>接近达标</span>
    </Badge>
  )
}

/** Cost against the period before: up costs more, so it reads as a warning
 *  in words and a plain glyph, never as good news. */
export function ChangeText({ change }: { change: number }) {
  const up = change > 0
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center justify-end gap-1 tabular-nums [&_svg]:size-3.5",
        up ? "text-foreground" : "text-muted-foreground"
      )}
    >
      {up ? UI_ICONS.up : UI_ICONS.down}
      <span className="sr-only">{up ? "Up" : "Down"}</span>
      <span className={CAP_BOX}>{formatChange(change)}</span>
    </span>
  )
}