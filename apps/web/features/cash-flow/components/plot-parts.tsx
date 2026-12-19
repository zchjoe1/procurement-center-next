import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react"
import { cn } from "cn"
import {
  Rectangle,
  useActiveTooltipLabel,
  useChartHeight,
  usePlotArea,
  type BarShapeProps,
  type XAxisTickContentProps,
} from "recharts"

import { formatTick } from "./cashflow"
import { CAP_BOX, LineKey, type SwatchKey } from "./value-faces"

/** No tap flash and no ring on the layer groups a tap focuses; one outline
 *  when the keyboard reaches the chart. */
export const CHART_CLASS =
  "w-full outline-ring/50 outline-offset-4 [-webkit-tap-highlight-color:transparent] has-[.recharts-surface:focus-visible]:outline-2 [&_g]:outline-hidden"

/** What the marks, band and ticks read, so their render functions stay stable. */
type PlotScope = {
  /** True only while the plot draws in. Recharts remounts its marks on a
   *  resize, so the reveal is gated on this, never on mounting. */
  revealing: boolean
  stagger: number
  /** Pins a mark's reveal to the shared start, so a remount resumes it. */
  join: (reveal: Animation) => void
  /** Columns on the axis, for the band width, and the one called out. */
  count: number
  latest: string
}

export const PlotContext = createContext<PlotScope | null>(null)

/** The smallest friendly step at or above a value, from the given factors. */
export function niceStep(
  value: number,
  factors = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
) {
  const exponent = 10 ** Math.floor(Math.log10(value))
  const factor = factors.find((step) => step * exponent >= value)
  return (factor ?? 10) * exponent
}

/** About 8px a character plus the tick gap, so "-$800K" never clips. */
export const axisWidthOf = (ticks: number[]) =>
  Math.max(...ticks.map((tick) => formatTick(tick).length)) * 8 + 16

/** Joins a mark's reveal to the shared start once it mounts mid-entrance. */
function useReveal<T extends Element>() {
  const scope = useContext(PlotContext)
  const ref = useRef<T>(null)
  const join = scope?.revealing ? scope.join : undefined
  useLayoutEffect(() => {
    const reveal = ref.current
      ?.getAnimations()
      .find((item) => item instanceof CSSAnimation)
    if (join && reveal) join(reveal)
  }, [join])
  return { ref, revealing: Boolean(scope?.revealing), stagger: scope?.stagger }
}

type Reveal = "up" | "down"
type Corners = "top" | "bottom" | "all"

// A 4px radius on the data end; square where a column meets its baseline.
const RADIUS: Record<Corners, [number, number, number, number]> = {
  top: [4, 4, 0, 0],
  bottom: [0, 0, 4, 4],
  all: [4, 4, 4, 4],
}

export function CashBar({
  x,
  y,
  width,
  height,
  index,
  fill,
  reveal,
  corners,
  gap,
}: BarShapeProps & {
  reveal: Reveal
  corners: Corners
  /** The baseline side, kept 1px clear so in and out meet with a 2px gap. */
  gap?: "top" | "bottom"
}) {
  const { ref, revealing, stagger } = useReveal<SVGGElement>()
  let top = Math.min(y, y + height)
  let size = Math.abs(height)
  if (gap) {
    // Zero rows draw nothing; the baseline side keeps its 1px of surface.
    if (!size) return null
    size -= 1
    if (gap === "top") top += 1
  }
  // A near-flat step still shows a 2px mark.
  if (size < 2) {
    top -= (2 - size) / 2
    size = 2
  }
  return (
    <g
      ref={ref}
      data-c21-rise={revealing ? reveal : undefined}
      style={
        {
          "--c21-delay": `${Math.round(index * (stagger ?? 0))}ms`,
        } as CSSProperties
      }
    >
      <Rectangle
        x={x}
        y={top}
        width={width}
        height={size}
        radius={RADIUS[corners]}
        fill={fill}
      />
    </g>
  )
}

export const renderColumnUp = (props: BarShapeProps) => (
  <CashBar {...props} reveal="up" corners="top" gap="bottom" />
)

export const renderColumnDown = (props: BarShapeProps) => (
  <CashBar {...props} reveal="down" corners="bottom" gap="top" />
)

/** Draws nothing; a bar that only carries the hovered-period band. */
export const renderNothing = () => <g />

/** An 8px dot with a 2px surface ring, shown after the bars land. */
export function RevealDot({
  cx,
  cy,
  fill,
  layer,
  children,
}: {
  cx?: number
  cy?: number
  fill: string
  /** The layer class the plot's Display toggles fade. */
  layer: string
  children?: ReactNode
}) {
  const { ref, revealing } = useReveal<SVGGElement>()
  if (cx == null || cy == null) return null
  return (
    <g ref={ref} data-c21-after={revealing ? "" : undefined} className={layer}>
      <circle
        cx={cx}
        cy={cy}
        r={5}
        fill={fill}
        stroke="var(--frame-panel-bg)"
        strokeWidth={2}
      />
      {children}
    </g>
  )
}

/** A direct label in a text token, shown after the bars land. */
export function RevealText({
  x,
  y,
  anchor = "middle",
  strong = false,
  children,
}: {
  x: number
  y: number
  anchor?: "start" | "middle" | "end"
  strong?: boolean
  children: ReactNode
}) {
  const { ref, revealing } = useReveal<SVGTextElement>()
  return (
    <text
      ref={ref}
      x={x}
      y={y}
      textAnchor={anchor}
      data-c21-after={revealing ? "" : undefined}
      className={cn(
        "tabular-nums",
        strong ? "fill-foreground font-medium" : "fill-muted-foreground"
      )}
    >
      {children}
    </text>
  )
}

/** The full-height column behind the period the tooltip reads; each panel
 *  draws its own, and the panels touch, so the band runs through both. */
function PeriodBand({ x, width, payload }: BarShapeProps) {
  const count = useContext(PlotContext)?.count ?? 1
  const plot = usePlotArea()
  const height = useChartHeight()
  const active = useActiveTooltipLabel()
  if (active !== (payload as { label: string }).label || !plot || !height)
    return null
  const band = plot.width / count
  return (
    <rect
      x={x + width / 2 - band / 2}
      y={0}
      width={band}
      height={height}
      className="fill-muted"
    />
  )
}

export const renderBand = (props: BarShapeProps) => <PeriodBand {...props} />

/** About the widest period label plus its gap, so neighbours never touch. */
const LABEL_SLOT = 44

/** Period labels at an even step counted back from the latest, which is
 *  always shown and in the foreground. Pass as an element, with `interval={0}`. */
export function PeriodTick({ x, y, payload }: Partial<XAxisTickContentProps>) {
  const scope = useContext(PlotContext)
  const plot = usePlotArea()
  const count = scope?.count ?? 1
  const fits = Math.max(1, Math.floor((plot?.width ?? 0) / LABEL_SLOT))
  if (!payload || (count - 1 - payload.index) % Math.ceil(count / fits))
    return null
  const latest = scope?.latest === payload.value
  return (
    <text
      x={x}
      y={y}
      dy="0.71em"
      textAnchor="middle"
      className={cn(
        latest ? "fill-foreground font-medium" : "fill-muted-foreground"
      )}
    >
      {String(payload.value)}
    </text>
  )
}

/** The tooltip of a panel that defers to its synced neighbour's. */
export function NoReadout() {
  return null
}

type ReadoutRow = {
  key: string
  swatch: SwatchKey
  label: string
  value: string
}

/** A tooltip card: the column's caption, then one keyed row per series. */
export function Readout({
  caption,
  rows,
}: {
  caption: string
  rows: ReadoutRow[]
}) {
  return (
    <div className="flex w-full flex-col gap-2.5">
      <span className="flex h-6 items-center border-b border-border/50 pb-2 text-xs font-medium">
        <span className={CAP_BOX}>{caption}</span>
      </span>
      <ul className="flex flex-col gap-2">
        {rows.map((row) => (
          <li
            key={row.key}
            className="flex h-4 items-center justify-between gap-6"
          >
            <span className="flex items-center gap-2">
              <LineKey layer={row.swatch} />
              <span className={cn("text-muted-foreground", CAP_BOX)}>
                {row.label}
              </span>
            </span>
            <span
              className={cn(
                "font-medium text-foreground tabular-nums",
                CAP_BOX
              )}
            >
              {row.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
