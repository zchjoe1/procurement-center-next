import { useLayoutEffect, useRef } from "react"
import { cn } from "cn"
import { useReducedMotion } from "motion/react"

import { CUE_ICONS, TREND_ICONS } from "./icons"
import { delayStyle, EASE_OUT, REVEAL } from "./plot-motion"
import { RollingNumber } from "./rolling-number"
import { CAP_TRUNCATE } from "./value-faces"

type Direction = "up" | "down"

export type Kpi = {
  id: string
  label: string
  value: string
  /** The unrounded figure, which tells the cue which way it moved. */
  raw: number
  /** Which way is good news for this figure. */
  good: Direction
  /** The meta line's direction; `good` tones its glyph, null keeps it muted. */
  meta: { direction: Direction; good: boolean | null; text: string }
}

const TONE = { good: "text-success", bad: "text-destructive" } as const

/** A cue rises or falls 3px as it flashes in, then fades. */
const CUE_FRAMES: Record<Direction, Keyframe[]> = {
  up: [
    { opacity: 0, transform: "translateY(3px)" },
    { opacity: 1, transform: "none", offset: 0.3 },
    { opacity: 0, transform: "translateY(-2px)" },
  ],
  down: [
    { opacity: 0, transform: "translateY(-3px)" },
    { opacity: 1, transform: "none", offset: 0.3 },
    { opacity: 0, transform: "translateY(2px)" },
  ],
}
const CUE_TIMING: KeyframeAnimationOptions = {
  duration: 420,
  easing: `cubic-bezier(${EASE_OUT.join(", ")})`,
}

/** The way a figure just moved: both glyphs stay mounted and the one that
 *  matches flashes, so a quick run of changes retargets, never remounts. */
function ChangeCue({ value, raw, good }: Pick<Kpi, "value" | "raw" | "good">) {
  const up = useRef<HTMLSpanElement>(null)
  const down = useRef<HTMLSpanElement>(null)
  const flash = useRef<Animation | null>(null)
  const heading = useRef<Direction>("up")
  const last = useRef({ value, raw })
  const reduce = useReducedMotion()
  useLayoutEffect(() => {
    const before = last.current
    last.current = { value, raw }
    // Only a change the digits show earns a cue; reduced motion drops it.
    if (before.value === value || reduce) return
    if (document.visibilityState === "hidden") return
    const direction: Direction = raw > before.raw ? "up" : "down"
    // A burst the same way rides the running cue; a turn replaces it.
    const running = flash.current?.playState === "running"
    if (running && heading.current === direction) return
    const node = direction === "up" ? up.current : down.current
    flash.current?.cancel()
    flash.current = node?.animate(CUE_FRAMES[direction], CUE_TIMING) ?? null
    heading.current = direction
  }, [value, raw, reduce])
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute start-full top-0 ms-1.5 flex h-full items-center"
    >
      <span
        ref={up}
        className={cn(
          "absolute opacity-0",
          TONE[good === "up" ? "good" : "bad"]
        )}
      >
        {CUE_ICONS.up}
      </span>
      <span
        ref={down}
        className={cn(
          "absolute opacity-0",
          TONE[good === "down" ? "good" : "bad"]
        )}
      >
        {CUE_ICONS.down}
      </span>
    </span>
  )
}

function Tile({ kpi, index }: { kpi: Kpi; index: number }) {
  const delay = REVEAL.tiles + index * REVEAL.tileStep
  return (
    <div
      data-chart-36-enter=""
      style={delayStyle(delay)}
      className="flex min-w-0 flex-col gap-2 text-center @2xl:px-(--frame-panel-px) @2xl:py-(--frame-panel-py) @2xl:not-first:border-s"
    >
      <dt className="truncate text-sm text-muted-foreground">{kpi.label}</dt>
      <dd className="flex min-w-0 flex-col gap-1.5">
        <span className="relative flex h-6 items-center self-center">
          <RollingNumber
            value={kpi.value}
            className={cn(
              "leading-none font-semibold tracking-tight",
              index === 0 ? "text-2xl" : "text-xl"
            )}
          />
          <ChangeCue value={kpi.value} raw={kpi.raw} good={kpi.good} />
        </span>
        <span className="flex h-4 min-w-0 items-center justify-center gap-1 text-xs text-muted-foreground">
          <span
            className={cn(
              "flex shrink-0",
              kpi.meta.good !== null && TONE[kpi.meta.good ? "good" : "bad"]
            )}
          >
            {TREND_ICONS[kpi.meta.direction]}
          </span>
          <span className={cn(CAP_TRUNCATE, "tabular-nums")}>
            {kpi.meta.text}
          </span>
        </span>
      </dd>
    </div>
  )
}

export function KpiStrip({ kpis }: { kpis: Kpi[] }) {
  return (
    <dl className="grid grid-cols-2 gap-5 @2xl:-mx-(--frame-panel-px) @2xl:-my-(--frame-panel-py) @2xl:grid-cols-4 @2xl:gap-0">
      {kpis.map((kpi, index) => (
        <Tile key={kpi.id} kpi={kpi} index={index} />
      ))}
    </dl>
  )
}
