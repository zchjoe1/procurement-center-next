import { useId, useLayoutEffect, useRef, useState } from "react"
import { cn } from "cn"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { FY_MONTHS, monthLabel, type KpiId } from "./data"
import { TIP_DARK } from "./value-faces"

const PITCH = 4
/** A trend dot's diameter, drawn as a round dash. */
const DOT = 3
const MONTHS = FY_MONTHS.length

export type TrendKey = KpiId | "goal" | "momentum"

/** Stroke tones as text colour, read through currentColor. */
const STROKE: Record<TrendKey, string> = {
  netSales: "text-amber-500 dark:text-amber-400",
  orders: "text-blue-500 dark:text-blue-400",
  aov: "text-pink-500 dark:text-pink-400",
  margin: "text-violet-500 dark:text-violet-400",
  customers: "text-lime-600 dark:text-lime-400",
  upt: "text-cyan-500 dark:text-cyan-400",
  returnRate: "text-rose-500 dark:text-rose-400",
  goal: "text-fuchsia-500 dark:text-fuchsia-400",
  momentum: "text-green-500 dark:text-green-400",
}

export const TREND_SWATCH: Record<TrendKey, string> = {
  netSales: "bg-amber-500 dark:bg-amber-400",
  orders: "bg-blue-500 dark:bg-blue-400",
  aov: "bg-pink-500 dark:bg-pink-400",
  margin: "bg-violet-500 dark:bg-violet-400",
  customers: "bg-lime-600 dark:bg-lime-400",
  upt: "bg-cyan-500 dark:bg-cyan-400",
  returnRate: "bg-rose-500 dark:bg-rose-400",
  goal: "bg-fuchsia-500 dark:bg-fuchsia-400",
  momentum: "bg-green-500 dark:bg-green-400",
}

/** The width the trend fills, read after layout and on every resize. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const read = () => setWidth(Math.floor(element.clientWidth))
    read()
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** Dots per column, 1 to rows; the floor sits a quarter span under the
 *  quietest month, so a small move still reads as a step. */
function heightsOf(values: (number | null)[], columns: number, rows: number) {
  const known = values.filter((value): value is number => value !== null)
  if (known.length === 0) return []
  const high = Math.max(...known)
  const spread = high - Math.min(...known)
  const low = Math.min(...known) - (spread || Math.abs(high) || 1) * 0.25
  const span = high - low || 1
  return Array.from({ length: columns }, (_, column) => {
    const at = Math.min(
      Math.max(((column + 0.5) * MONTHS) / columns - 0.5, 0),
      MONTHS - 1
    )
    const from = values[Math.floor(at)]
    const to = values[Math.ceil(at)]
    if (from === null || to === null) return null
    const value = from + (to - from) * (at - Math.floor(at))
    return 1 + Math.round(((rows - 1) * (value - low)) / span)
  })
}

const monthOf = (column: number, columns: number) =>
  Math.min(Math.floor((column * MONTHS) / columns), MONTHS - 1)

function DotMatrix({
  trend,
  values,
  picked,
  rows,
  width,
}: {
  trend: TrendKey
  values: (number | null)[]
  picked: number
  rows: number
  width: number
}) {
  const pattern = `dga16-dots-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const columns = Math.floor(width / PITCH)
  // The columns spread over the whole width, so no sliver is left at the end.
  const step = columns > 0 ? width / columns : PITCH
  const height = rows * PITCH
  const heights = heightsOf(values, columns, rows)
  // The bottom dots sit on the cell's rule, the grid's rows shifted to match.
  const floor = height - DOT / 2
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${Math.max(width, 1)} ${height}`}
      aria-hidden="true"
      className="pointer-events-none relative block"
    >
      <defs>
        <pattern
          id={pattern}
          y={(floor - PITCH / 2) % PITCH}
          width={step}
          height={PITCH}
          patternUnits="userSpaceOnUse"
        >
          <circle
            cx={step / 2}
            cy={PITCH / 2}
            r={1}
            className="fill-foreground/10 dark:fill-foreground/15"
          />
        </pattern>
      </defs>
      <rect width={width} height={height} fill={`url(#${pattern})`} />
      {heights.map((dots, column) => {
        if (dots === null) return null
        const month = monthOf(column, columns)
        const x = step / 2 + column * step
        return (
          <line
            key={column}
            x1={x}
            x2={x}
            y1={floor - (dots - 1) * PITCH}
            // A hair past the last dot, so its zero length dash still draws.
            y2={floor + 0.01}
            stroke="currentColor"
            strokeWidth={DOT}
            strokeLinecap="round"
            strokeDasharray={`0 ${PITCH}`}
            className={cn(
              "transition-[color,opacity] duration-200 ease-out motion-reduce:transition-none",
              month > picked
                ? "text-muted-foreground/35"
                : cn(STROKE[trend], month < picked && "opacity-55")
            )}
          />
        )
      })}
    </svg>
  )
}

/** The trend in its box; with onPick it is one slider over the year: a press
 *  or the arrow keys pick the month, and the readout follows the cursor. */
export function DotTrend({
  trend,
  label,
  values,
  picked,
  format,
  onPick,
  readout = false,
  rows = 10,
  className,
}: {
  trend: TrendKey
  label: string
  /** One value per FY26 month. */
  values: (number | null)[]
  /** Index into FY_MONTHS. */
  picked: number
  format: (value: number) => string
  onPick?: (month: number) => void
  /** Without onPick, still read each month out on hover. */
  readout?: boolean
  /** Dots tall. */
  rows?: number
  className?: string
}) {
  const [ref, width] = useWidth()
  const [hovered, setHovered] = useState<number | null>(null)
  const height = rows * PITCH
  const matrix = width > 0 && (
    <DotMatrix
      trend={trend}
      values={values}
      picked={picked}
      rows={rows}
      width={width}
    />
  )
  if (!onPick && !readout) {
    return (
      <div
        ref={ref}
        role="img"
        aria-label={`${label} by month`}
        className={cn("w-full", className)}
        style={{ height }}
      >
        {matrix}
      </div>
    )
  }
  const shown = hovered ?? picked
  const valueText = (index: number) => {
    const value = values[index]
    return value === null ? "No sales" : format(value)
  }
  const indexAt = (clientX: number, element: HTMLElement) => {
    const box = element.getBoundingClientRect()
    const index = Math.floor(((clientX - box.left) / box.width) * MONTHS)
    return Math.min(Math.max(index, 0), MONTHS - 1)
  }
  const step = (index: number) =>
    onPick?.(FY_MONTHS[Math.min(Math.max(index, 0), MONTHS - 1)])
  // A readout only names the month under the pointer; a slider also picks.
  const slider = onPick
    ? {
        role: "slider",
        tabIndex: 0,
        "aria-label": `${label} month`,
        "aria-valuemin": 0,
        "aria-valuemax": MONTHS - 1,
        "aria-valuenow": picked,
        "aria-valuetext": `${monthLabel(FY_MONTHS[picked])}, ${valueText(picked)}`,
      }
    : { role: "img", "aria-label": `${label} by month` }
  return (
    <Tooltip trackCursorAxis="x">
      <TooltipTrigger
        render={
          <div
            ref={ref}
            {...slider}
            style={{ height }}
            className={cn(
              "focus-visible:outline-ring relative w-full outline-offset-[-2px] focus-visible:outline-2",
              onPick && "cursor-pointer",
              className
            )}
            onPointerMove={(event) => {
              const index = indexAt(event.clientX, event.currentTarget)
              if (index !== hovered) setHovered(index)
            }}
            onPointerLeave={() => setHovered(null)}
            onClick={(event) =>
              step(indexAt(event.clientX, event.currentTarget))
            }
            onKeyDown={(event) => {
              if (!onPick) return
              const moves: Record<string, number> = {
                ArrowLeft: picked - 1,
                ArrowDown: picked - 1,
                ArrowRight: picked + 1,
                ArrowUp: picked + 1,
                Home: 0,
                End: MONTHS - 1,
              }
              if (!(event.key in moves)) return
              event.preventDefault()
              step(moves[event.key])
            }}
          />
        }
      >
        {hovered !== null && width > 0 ? (
          <span
            aria-hidden="true"
            style={{
              transform: `translateX(${(hovered * width) / MONTHS}px)`,
              width: width / MONTHS,
            }}
            className="bg-foreground/[0.06] absolute inset-y-0 start-0"
          />
        ) : null}
        {matrix}
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4} className={TIP_DARK}>
        <span className="flex items-center gap-1.5 tabular-nums">
          <span
            aria-hidden="true"
            className={cn("size-2 rounded-full", TREND_SWATCH[trend])}
          />
          {/* The month labels the readout; the figure is what it reads. */}
          <span className="text-background/70">
            {monthLabel(FY_MONTHS[shown])}
          </span>
          <span className="font-medium">{valueText(shown)}</span>
        </span>
      </TooltipContent>
    </Tooltip>
  )
}