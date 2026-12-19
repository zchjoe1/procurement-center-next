import { Badge } from "@/components/reui/badge"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"

import { type RevenuePlan } from "./data"
import { UI_ICONS } from "./icons"
import { formatPercent } from "./model"

/** Trims a label to its caps, so `items-center` lines the letters up with
 *  the icon or swatch beside it. Needs a fixed-height row. */
export const CAP_BOX = "[text-box:trim-both_cap_alphabetic]"

export function PlanLogo({ plan }: { plan: RevenuePlan }) {
  return (
    <IconTile size="xs" variant="outline">
      <plan.Logo aria-hidden="true" />
    </IconTile>
  )
}

export function PlanSwatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="size-2 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
  )
}

export function GrowthBadge({ growth }: { growth: number }) {
  return (
    <Badge variant={growth >= 0 ? "success-light" : "destructive-light"}>
      {growth >= 0 ? UI_ICONS.up : UI_ICONS.down}
      <span className="tabular-nums">{formatPercent(growth, true)}</span>
    </Badge>
  )
}

export function DotSeparator({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-1 shrink-0 rounded-full bg-muted-foreground/40",
        className
      )}
    />
  )
}
