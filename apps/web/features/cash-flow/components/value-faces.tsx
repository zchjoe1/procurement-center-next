import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import type { LayerKey } from "./data"
import { UI_ICONS } from "./icons"

/** Trims a label to its caps, so `items-center` centres the letters exactly. */
export const CAP_BOX = "[text-box:trim-both_cap_alphabetic]"

/** A cap-trimmed label that ellipsizes, clipping only sideways for descenders;
 *  `min-w-0` lets it shrink as a flex item. */
export const CAP_TRUNCATE = `${CAP_BOX} min-w-0 overflow-x-clip text-ellipsis whitespace-nowrap`

export type SwatchKey = LayerKey | "rise" | "fall" | "close" | "opening"

// Static literals so Tailwind sees every tone.
const TONE: Record<SwatchKey, string> = {
  inflow: "bg-(--color-inflow)",
  outflow: "bg-(--color-outflow)",
  net: "bg-(--color-net)",
  balance: "bg-(--color-balance)",
  reserve: "border-t border-dashed border-muted-foreground",
  rise: "bg-(--color-rise)",
  fall: "bg-(--color-fall)",
  close: "bg-(--color-balance)",
  opening: "bg-muted-foreground/60",
}

// A legend key mirrors its mark: a square for columns, a dot for the net
// dots, a stroke for the balance line, a dash for the threshold.
const SHAPE: Record<SwatchKey, string> = {
  inflow: "size-2",
  outflow: "size-2",
  net: "size-2 rounded-full",
  balance: "h-0.5 w-3 rounded-full",
  reserve: "w-3",
  rise: "size-2",
  fall: "size-2",
  close: "size-2",
  opening: "h-0.5 w-3 rounded-full",
}

export function LayerSwatch({ layer }: { layer: SwatchKey }) {
  return (
    <span
      aria-hidden="true"
      className={cn("shrink-0", SHAPE[layer], TONE[layer])}
    />
  )
}

/** A tooltip row's key: a short stroke in the series tone, never a box. */
export function LineKey({ layer }: { layer: SwatchKey }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "w-3 shrink-0",
        layer === "reserve"
          ? TONE.reserve
          : cn("h-0.5 rounded-full", TONE[layer])
      )}
    />
  )
}

/** A change against the prior window; `good` sets the tone, so rising burn is red. */
export function TrendBadge({
  label,
  rising,
  good,
}: {
  label: string
  rising: boolean
  good: boolean
}) {
  return (
    <Badge
      variant={good ? "success-light" : "destructive-light"}
      className="shrink-0 tabular-nums"
    >
      {rising ? UI_ICONS.up : UI_ICONS.down}
      <span className="sr-only">{rising ? "Up" : "Down"}</span>
      <span className={CAP_BOX}>{label}</span>
    </Badge>
  )
}
