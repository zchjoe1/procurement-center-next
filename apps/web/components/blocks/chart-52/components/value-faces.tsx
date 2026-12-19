import type { CSSProperties } from "react"
import { cn } from "cn"

import type { SeriesKey } from "./data"

/**
 * Resolves --leads-current on a surface: the picked accent when one is set,
 * else teal in each theme. The card and the expanded view both carry it.
 */
export const ACCENT_SCOPE =
  "[--leads-current:var(--leads-accent,var(--color-teal-600))] dark:[--leads-current:var(--leads-accent,var(--color-teal-400))]"

export function accentStyle(accent: string | null) {
  return accent ? ({ "--leads-accent": accent } as CSSProperties) : undefined
}

const SERIES_TONE: Record<SeriesKey, string> = {
  current: "bg-(--leads-current)",
  prior: "bg-muted-foreground/50",
}

/** The one face of a series: its dot, in the legend and the tooltip. */
export function SeriesSwatch({ series }: { series: SeriesKey }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-2 shrink-0 rounded-full", SERIES_TONE[series])}
    />
  )
}

/** The trend line's face: a short dash run in the accent. */
export function TrendSwatch() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 2"
      className="h-0.5 w-4 shrink-0 text-(--leads-current)"
    >
      <line
        x1={0}
        x2={16}
        y1={1}
        y2={1}
        stroke="currentColor"
        strokeWidth={2}
        strokeDasharray="4 2"
      />
    </svg>
  )
}