/**
 * One face per runway tier in the state tokens (destructive, warning, success),
 * the same on lines, bars, dots and badges.
 */
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import { TIERS, type Tier } from "./data"

type Tone = { stroke: string; fill: string; bg: string }

/** Tier colours as values, for SVG gradient stops that cannot take a class. */
export const TIER_COLOR: Record<Tier, string> = {
  critical: "var(--destructive)",
  watch: "var(--warning)",
  healthy: "var(--success)",
  unknown: "var(--muted-foreground)",
}

/** Static class strings, so Tailwind keeps every tone in the build. */
export const TIER_TONE: Record<Tier, Tone> = {
  critical: {
    stroke: "stroke-destructive",
    fill: "fill-destructive",
    bg: "bg-destructive",
  },
  watch: {
    stroke: "stroke-warning",
    fill: "fill-warning",
    bg: "bg-warning",
  },
  healthy: {
    stroke: "stroke-success",
    fill: "fill-success",
    bg: "bg-success",
  },
  unknown: {
    stroke: "stroke-muted-foreground",
    fill: "fill-muted-foreground",
    bg: "bg-muted-foreground",
  },
}

export function TierDot({
  tier,
  className,
}: {
  tier: Tier
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-2 shrink-0 rounded-full",
        TIER_TONE[tier].bg,
        className
      )}
    />
  )
}

export function TierFace({ tier }: { tier: Tier }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <TierDot tier={tier} />
      {TIERS[tier].label}
    </span>
  )
}

export function TierBadge({ tier }: { tier: Tier }) {
  return (
    <Badge variant="outline">
      <TierFace tier={tier} />
    </Badge>
  )
}