import { type PointerEvent, type ReactNode } from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import { cn } from "cn"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { TIP_DARK } from "./value-faces"

const trackTip = TooltipPrimitive.createHandle<ReactNode>()

/** The readout's rhythm, as data-grid-advanced-13 lays it, 16px all round. */
const TIP_CONTENT = cn(
  "flex min-w-56 flex-col items-stretch gap-3 p-4 tabular-nums",
  TIP_DARK
)

/** The one popup every TrackingTip opens; the grid view mounts it once. */
export function CellTooltip() {
  return (
    <Tooltip handle={trackTip} trackCursorAxis="x">
      {({ payload }) => (
        <TooltipContent side="top" sideOffset={6} className={TIP_CONTENT}>
          {payload as ReactNode}
        </TooltipContent>
      )}
    </Tooltip>
  )
}

/** A readout that follows the pointer along the cell, on the shared popup. */
export function TrackingTip({
  children,
  tip,
  className,
  onPointerMove,
  onPointerLeave,
}: {
  children: ReactNode
  tip: ReactNode
  className?: string
  onPointerMove: (event: PointerEvent<HTMLDivElement>) => void
  onPointerLeave: () => void
}) {
  return (
    <TooltipTrigger
      handle={trackTip}
      payload={tip}
      render={
        <div
          className={cn("flex h-full items-center", className)}
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
        />
      }
    >
      {children}
    </TooltipTrigger>
  )
}