import { Badge, type BadgeProps } from "@/components/reui/badge"
import { cn } from "cn"

import type { ChartConfig } from "@/components/ui/chart"

import { type SeriesKey } from "./data"
import { formatChange } from "./format"
import { TREND_ICONS } from "./icons"

/** Trims a label to its caps, so `items-center` centres the letters exactly. */
export const CAP_BOX = "[text-box:trim-both_cap_alphabetic]"

/** A cap-trimmed label that still ellipsizes; it clips only sideways, so
 *  descenders survive the trimmed box. */
export const CAP_TRUNCATE = `${CAP_BOX} overflow-x-clip text-ellipsis whitespace-nowrap`

// One categorical set whose steps stay apart for colour-blind readers on
// both themes' card surfaces; labels and values keep the text tokens.
export const chartConfig = {
  net: { label: "Net revenue", color: "var(--color-violet-500)" },
  subscriptions: { label: "Subscriptions", color: "var(--color-teal-600)" },
  oneTime: { label: "One-time", color: "var(--color-orange-600)" },
  compare: { color: "var(--muted-foreground)" },
} satisfies ChartConfig

// Static class literals so Tailwind sees every series tone.
const SERIES_TONE: Record<SeriesKey, string> = {
  net: "text-violet-500",
  subscriptions: "text-teal-600",
  oneTime: "text-orange-600",
  compare: "text-muted-foreground",
}

/** A series' face: a short stroke in its line's style, dashed for the
 *  baseline, greyed while the series is off. */
export function SeriesMark({
  series,
  off = false,
}: {
  series: SeriesKey
  off?: boolean
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 12 2"
      className={cn(
        "h-0.5 w-3 shrink-0 overflow-visible",
        off ? "text-muted-foreground/40" : SERIES_TONE[series]
      )}
    >
      <line
        x1="1"
        y1="1"
        x2="11"
        y2="1"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={series === "compare" ? "2 3" : undefined}
      />
    </svg>
  )
}

type Trend = keyof typeof TREND_ICONS

const TREND_VARIANT: Record<Trend, BadgeProps["variant"]> = {
  up: "success-light",
  down: "destructive-light",
  flat: "outline",
}

/** A change against the baseline: arrow, sign and tone, so no channel
 *  carries the direction alone. Up is good for every figure here. */
export function ChangeBadge({ change }: { change: number | null }) {
  if (change === null) {
    return (
      <Badge variant="outline">
        <span className={CAP_BOX}>New</span>
      </Badge>
    )
  }
  const trend: Trend =
    Math.abs(change) < 0.0005 ? "flat" : change > 0 ? "up" : "down"
  return (
    <Badge variant={TREND_VARIANT[trend]} className="tabular-nums">
      {TREND_ICONS[trend]}
      <span className={CAP_BOX}>{formatChange(change)}</span>
    </Badge>
  )
}