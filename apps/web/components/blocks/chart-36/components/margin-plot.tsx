"use client"

import {
  createContext,
  memo,
  useCallback,
  useContext,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"
import { animate, useReducedMotion } from "motion/react"
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  DefaultZIndexes,
  Rectangle,
  useActiveTooltipLabel,
  usePlotArea,
  useXAxisScale,
  useYAxisScale,
  XAxis,
  YAxis,
  ZIndexLayer,
  type BarShapeProps,
  type TooltipContentProps,
} from "recharts"

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"

import {
  CHART_CONFIG,
  TARGET_MARGIN,
  type BarKey,
  type Period,
  type Status,
} from "./data"
import { useFrozenDemo } from "./demo-state"
import { formatAxis, formatPercent, formatTons, periodTitle } from "./format"
import { TREND_ICONS } from "./icons"
import {
  barId,
  captureMorph,
  delayStyle,
  EASE_OUT,
  fadeInLayers,
  flashPart,
  GLIDE_MS,
  isMorphing,
  LAND_AT,
  monotonePath,
  morphBar,
  REVEAL,
  sourceOf,
  staggerOf,
  tickPart,
  timeAt,
  type Box,
  type Morph,
  type Tick,
} from "./plot-motion"
import { useRevealRef } from "./use-reveal"
import { CAP_BOX, LineKey, ProjectedKey, SeriesDot } from "./value-faces"

/** The bars' top tick sits at this share of the plot; the margin line runs
 *  between the lane's two shares above it. */
const BAR_SHARE = 0.6
const LANE: [number, number] = [0.68, 0.95]
/** Room above the highest closed margin, so a live month never rescales. */
const LANE_HEADROOM = 0.04
/** The forecast rule's name, with its 6px gap, at text-xs. */
const FORECAST_LABEL_WIDTH = 60
/** Where the money axis's labels end, left of the plot; the lane's share it. */
const AXIS_LABEL_INSET = 12
/** 吨位轴的候选步长：取第一个让刻度不超过 4 档的，避免顶部空一大截。 */
const STEPS = [500, 1000, 2000, 2500, 3000, 5000]
const RADIUS = 3
const MAX_BAR_SIZE = 18
const BAR_GAP = 3
/** 轴标签宽：吨位是 5 位数（"12,000"），44 会把首位裁掉，留 52。 */
const AXIS_WIDTH = 52
/** Air right of the plot, so the last column's band never meets the edge. */
const PLOT_RIGHT = 4
const MARGIN = { top: 16, right: PLOT_RIGHT, bottom: 0, left: 0 }

type LabelBox = { x1: number; x2: number; y1: number; y2: number }

/**
 * 12px（text-xs tabular-nums）标签矩形粗估：CJK 12px、ASCII 7px，textAnchor=end → 右缘即 x。
 * 宁大勿小，用于目标线标签与最新值标签的避让判断。
 */
function labelBox(x: number, y: number, text: string): LabelBox {
  let width = 0
  for (const ch of text) width += /[\u2E80-\u9FFF]/.test(ch) ? 12 : 7
  return { x1: x - width, x2: x, y1: y - 11, y2: y + 3 }
}

function boxesOverlap(a: LabelBox, b: LabelBox) {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1
}
/** The pointer crossfade; arrow keys snap, since a held key outruns it. */
const HOVER_FADE =
  "transition-opacity duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-has-[:focus-visible]/c36:transition-none"
/** Bars morph from their own top-left corner in plot coordinates. */
const FLIP_ORIGIN: CSSProperties = {
  transformBox: "view-box",
  transformOrigin: "0 0",
}
/** The margin line's glide to the margins a posted entry leaves. */
const GLIDE = { duration: GLIDE_MS / 1000, ease: EASE_OUT }

/** The latest posted entry: its place in the feed and the series it moved. */
export type Pulse = { seq: number; kind: BarKey }

/** What the custom layers read, through context so the shape functions stay
 *  stable: an inline one would remount every bar per render. */
type PlotScope = {
  rows: Period[]
  id: string
  target: boolean
  live: boolean
  pulse: Pulse | null
  reduce: boolean
  frozen: boolean
  settled: boolean
  host: RefObject<HTMLDivElement | null>
  layer: RefObject<SVGGElement | null>
  morph: RefObject<Morph | null>
  ticks: Map<string, Tick>
  flashes: Map<number, number>
}
const PlotContext = createContext<PlotScope | null>(null)

/** The plot's entrances join the block's reveal clock as they attach. */
function usePlotReveal() {
  return useRevealRef(useContext(PlotContext)?.settled ?? true)
}

/** Marks the read column's bars, band and dot lit, so a hover re-renders
 *  this alone and restyles only the columns it leaves and enters. */
function ReadSync() {
  const label = useActiveTooltipLabel()
  const scope = useContext(PlotContext)
  const index =
    scope && label !== undefined
      ? scope.rows.findIndex((row) => row.key === `${label}`)
      : -1
  useLayoutEffect(() => {
    const host = scope?.host.current
    if (!host) return
    if (index < 0) {
      host.removeAttribute("data-chart-36-reading")
      return
    }
    host.setAttribute("data-chart-36-reading", "")
    const lit = host.querySelectorAll(
      `[data-chart-36-col="${index}"], [data-chart-36-band="${index}"], [data-chart-36-dot="${index}"]`
    )
    for (const node of lit) node.setAttribute("data-chart-36-lit", "")
    return () => {
      for (const node of lit) node.removeAttribute("data-chart-36-lit")
    }
  }, [scope, index])
  return null
}

/** Round ticks from zero, as a string key, so the axis only re-renders when
 *  they change; the domain leaves the plot's top to the lane. */
function usdAxis(rows: Period[]) {
  const max = Math.max(
    ...rows.map((row) => Math.max(row.revenue, row.expenses))
  )
  const step = STEPS.find((item) => max / item <= 4) ?? STEPS[STEPS.length - 1]
  const top = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let tick = 0; tick <= top; tick += step) ticks.push(tick)
  return { ticks: ticks.join(), top }
}

type DelayStyle = CSSProperties & { "--chart-36-delay": string }

type BarGeometry = Pick<
  BarShapeProps,
  "x" | "y" | "width" | "height" | "originalDataIndex"
>

/** A bar part that glides to its new box when an entry posts. Recharts
 *  remounts every bar on a data change, so the glide is kept by id. */
function TickPart({
  id,
  box,
  children,
}: {
  id: string
  box: Box
  children: ReactNode
}) {
  const scope = useContext(PlotContext)
  const ref = useRef<SVGGElement>(null)
  const { x, y, width, height } = box
  useLayoutEffect(() => {
    const node = ref.current
    if (!node || !scope) return
    const still =
      scope.reduce ||
      scope.frozen ||
      isMorphing(scope.morph.current) ||
      document.visibilityState === "hidden"
    tickPart(node, scope.ticks, id, { x, y, width, height }, still)
  }, [scope, id, x, y, width, height])
  return (
    <g ref={ref} data-chart-36-tick="" style={FLIP_ORIGIN}>
      {children}
    </g>
  )
}

/** The beat of light where the latest entry landed. */
function Flash({ seq, box }: { seq: number; box: Box }) {
  const scope = useContext(PlotContext)
  const ref = useRef<SVGRectElement>(null)
  const flashes = scope?.flashes
  const frozen = scope?.frozen ?? true
  useLayoutEffect(() => {
    const node = ref.current
    if (!node || !flashes || frozen || document.visibilityState === "hidden")
      return
    flashPart(node, flashes, seq)
  }, [flashes, frozen, seq])
  return (
    <rect
      ref={ref}
      x={box.x}
      y={box.y}
      width={box.width}
      height={box.height}
      fill="white"
      opacity={0}
    />
  )
}

/** Memoised on its geometry, so Recharts' own re-renders skip it. */
const PlotBar = memo(function PlotBar({
  series,
  width,
  originalDataIndex,
  ...geometry
}: BarGeometry & { series: BarKey }) {
  const scope = useContext(PlotContext)
  const riseRef = usePlotReveal()
  const flipRef = useRef<SVGGElement>(null)
  const xScale = useXAxisScale()
  const yScale = useYAxisScale()
  const row = scope?.rows[originalDataIndex]
  // Height comes from the live row, not Recharts' copy of the data, which
  // only changes when the columns do; so a posted entry never re-renders it.
  const zero = yScale?.(0)
  const top = row ? yScale?.(row[series]) : undefined
  const y = top ?? geometry.y
  const height =
    zero !== undefined && top !== undefined ? zero - top : geometry.height
  // Recharts centres a clamped bar in its own slot, so a wide column would
  // split the pair; both hug the column's middle instead.
  const middle = row ? xScale?.(row.key, { position: "middle" }) : undefined
  const x =
    middle === undefined
      ? geometry.x
      : series === "revenue"
        ? middle - BAR_GAP / 2 - width
        : middle + BAR_GAP / 2
  const id = row ? barId(series, row.start, row.months) : ""
  useLayoutEffect(() => {
    const node = flipRef.current
    const morph = scope?.morph.current ?? null
    if (!node || !row) return
    const box = { x, y, width, height }
    morphBar(node, morph, id, box, sourceOf(morph, series, row))
  }, [scope, row, series, id, x, y, width, height])
  if (!scope || !row || height <= 0) return <g />
  const delay =
    REVEAL.bars +
    originalDataIndex * staggerOf(scope.rows.length) +
    (series === "expenses" ? REVEAL.expenseLag : 0)
  const riseStyle: DelayStyle = {
    transformBox: "view-box",
    transformOrigin: `0 ${y + height}px`,
    "--chart-36-delay": `${Math.round(delay)}ms`,
  }
  // The solid part is what has posted; the hatched rest is projected.
  const share =
    row.status === "closed"
      ? 1
      : row.status === "forecast"
        ? 0
        : Math.min(1, row.posted[series] / row[series])
  const postedHeight = height * share
  const total: Box = { x, y, width, height }
  const posted: Box = {
    x,
    y: y + height - postedHeight,
    width,
    height: postedHeight,
  }
  const pulse =
    row.status === "open" && scope.pulse?.kind === series
      ? scope.pulse.seq
      : null
  return (
    <g
      ref={flipRef}
      data-chart-36-bar={id}
      data-chart-36-col={originalDataIndex}
      className={HOVER_FADE}
      style={FLIP_ORIGIN}
    >
      {/* Each bar scales from the zero line on the first reveal. */}
      <g ref={riseRef} data-chart-36-rise="" style={riseStyle}>
        {share < 1 ? (
          <TickPart id={`${id}:projected`} box={total}>
            <Rectangle
              {...total}
              radius={[RADIUS, RADIUS, 0, 0]}
              fill={`url(#${scope.id}-${series})`}
              // A pale hatch alone fades into the card; the outline holds it.
              stroke={`var(--color-${series})`}
              strokeWidth={1}
            />
          </TickPart>
        ) : null}
        {postedHeight > 0 ? (
          <TickPart id={`${id}:posted`} box={posted}>
            <Rectangle
              {...posted}
              radius={share < 1 ? 0 : [RADIUS, RADIUS, 0, 0]}
              fill={`var(--color-${series})`}
            />
            {pulse === null ? null : <Flash seq={pulse} box={posted} />}
          </TickPart>
        ) : null}
      </g>
    </g>
  )
})

const SHAPES = {
  revenue: (props: BarShapeProps) => (
    <PlotBar
      series="revenue"
      x={props.x}
      y={props.y}
      width={props.width}
      height={props.height}
      originalDataIndex={props.originalDataIndex}
    />
  ),
  expenses: (props: BarShapeProps) => (
    <PlotBar
      series="expenses"
      x={props.x}
      y={props.y}
      width={props.width}
      height={props.height}
      originalDataIndex={props.originalDataIndex}
    />
  ),
} satisfies Record<BarKey, (props: BarShapeProps) => ReactElement>

/** A diagonal hatch in a series colour, for its forecast bars. */
function Hatch({ id, series }: { id: string; series: BarKey }) {
  return (
    <pattern
      id={`${id}-${series}`}
      width={5}
      height={5}
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <rect
        width={5}
        height={5}
        fill={`var(--color-${series})`}
        fillOpacity={0.18}
      />
      <line
        x1={0}
        y1={0}
        x2={0}
        y2={5}
        stroke={`var(--color-${series})`}
        strokeWidth={2}
      />
    </pattern>
  )
}

/** A band behind every column, lit by the plot sheet while it is read;
 *  each keeps its own, so moving between columns crossfades. */
function ColumnBands() {
  const plot = usePlotArea()
  const xScale = useXAxisScale()
  const rows = useContext(PlotContext)?.rows ?? []
  if (!plot || !xScale || rows.length === 0) return null
  const band = plot.width / rows.length
  return (
    <g aria-hidden="true" className="pointer-events-none">
      {rows.map((row, index) => {
        const middle = xScale(row.key, { position: "middle" })
        if (middle === undefined) return null
        return (
          <g key={row.key} data-chart-36-band={index} className={HOVER_FADE}>
            <Rectangle
              x={middle - band / 2}
              y={plot.y}
              width={band}
              height={plot.height}
              radius={4}
              className="fill-muted"
            />
          </g>
        )
      })}
    </g>
  )
}

/** Holds the old layer's fading copies during a regroup, above the plot. */
function MorphLayer() {
  const layer = useContext(PlotContext)?.layer
  return <g ref={layer} aria-hidden="true" className="pointer-events-none" />
}

/** Where the forecast starts: a rule before the first forecast column,
 *  named in the gap between the bars and the lane. Context: drawn at once. */
function ForecastRule() {
  const plot = usePlotArea()
  const xScale = useXAxisScale()
  const rows = useContext(PlotContext)?.rows ?? []
  const first = rows.findIndex((row) => row.status === "forecast")
  if (!plot || !xScale || first <= 0) return null
  const middle = xScale(rows[first].key, { position: "middle" })
  if (middle === undefined) return null
  const x = middle - plot.width / rows.length / 2
  const top = plot.y + plot.height * (1 - (BAR_SHARE + LANE[0]) / 2)
  // Near the right edge the name sits left of the rule, so it never clips.
  const flip = x + FORECAST_LABEL_WIDTH > plot.x + plot.width
  return (
    <g aria-hidden="true" className="pointer-events-none">
      <line
        x1={x}
        x2={x}
        y1={top - 6}
        y2={plot.y + plot.height}
        stroke="var(--muted-foreground)"
        strokeOpacity={0.4}
        strokeDasharray="2 3"
      />
      <text
        x={flip ? x - 6 : x + 6}
        y={top}
        dy="0.35em"
        textAnchor={flip ? "end" : "start"}
        className="fill-muted-foreground text-xs"
      >
        预测
      </text>
    </g>
  )
}

type Point = { x: number; y: number }

/** Where the lane draws a margin: closed months and the target set its
 *  scale, with headroom, so a posted entry never rescales the lane. */
function laneScale(rows: Period[], plot: { y: number; height: number }) {
  const fixed = [
    ...rows.filter((row) => row.status === "closed").map((row) => row.margin),
    TARGET_MARGIN,
  ]
  const low = Math.min(...fixed) - 0.01
  const span = Math.max(...fixed) + LANE_HEADROOM - low
  const yOf = (margin: number) =>
    plot.y +
    plot.height * (1 - LANE[0] - ((margin - low) / span) * (LANE[1] - LANE[0]))
  return { low, span, yOf }
}

type Geometry = {
  xs: number[]
  yOf: (margin: number) => number
  actual: number
}

/** Operating margin above the bars: solid through the actuals, dashed through
 *  the forecast. Entries glide it frame by frame in the DOM, never in React. */
function MarginLane() {
  const plot = usePlotArea()
  const xScale = useXAxisScale()
  const revealRef = usePlotReveal()
  const scope = useContext(PlotContext)
  const rows = scope?.rows
  const target = useMemo(() => rows?.map((row) => row.margin) ?? [], [rows])
  const actualPath = useRef<SVGPathElement>(null)
  const projectedPath = useRef<SVGPathElement>(null)
  const pointNodes = useRef<(SVGGElement | null)[]>([])
  const liveNode = useRef<SVGGElement>(null)
  const onScreen = useRef<number[] | null>(null)
  const shown = useRef<string | null>(null)
  const geometry = useRef<Geometry>({ xs: [], yOf: () => 0, actual: 0 })

  const scale = rows && plot ? laneScale(rows, plot) : null
  const xs =
    rows && xScale
      ? rows.map((row) => xScale(row.key, { position: "middle" }) ?? 0)
      : []
  const actual = rows?.filter((row) => row.status !== "forecast").length ?? 0
  // A new set of columns, or a resized plot, lands without a glide.
  const family = `${rows?.map((row) => row.key).join()}|${actual}|${plot?.width}|${plot?.height}`
  const still = !scope || scope.reduce || scope.frozen

  useLayoutEffect(() => {
    if (scale) geometry.current = { xs, yOf: scale.yOf, actual }
  })

  /** Writes a set of margins onto the line, its points and the live point. */
  const draw = useCallback((values: number[]) => {
    onScreen.current = values
    const { xs: at, yOf, actual: solid } = geometry.current
    const points = values.map((value, i) => ({ x: at[i], y: yOf(value) }))
    actualPath.current?.setAttribute("d", monotonePath(points.slice(0, solid)))
    projectedPath.current?.setAttribute(
      "d",
      monotonePath(points.slice(Math.max(0, solid - 1)))
    )
    points.forEach((point, i) =>
      pointNodes.current[i]?.setAttribute(
        "transform",
        `translate(${point.x},${point.y})`
      )
    )
    const last = points[solid - 1]
    if (last)
      liveNode.current?.setAttribute(
        "transform",
        `translate(${last.x},${last.y})`
      )
  }, [])

  useLayoutEffect(() => {
    const before = shown.current
    shown.current = family
    const from = onScreen.current
    const moved =
      from !== null &&
      from.length === target.length &&
      from.some((value, i) => Math.abs(value - target[i]) > 1e-6)
    const glide =
      moved &&
      before === family &&
      !still &&
      document.visibilityState !== "hidden"
    if (!glide || !from) return draw(target)
    // React has drawn the new margins; put the old ones back before paint,
    // then glide from wherever the last glide had reached.
    draw(from)
    const controls = animate(0, 1, {
      ...GLIDE,
      onUpdate: (t) =>
        draw(from.map((value, i) => value + (target[i] - value) * t)),
    })
    return () => controls.stop()
  }, [family, target, still, draw])

  if (!plot || !xScale || !scope || !rows || !scale || rows.length === 0)
    return null
  const points: Point[] = rows.map((row, i) => ({
    x: xs[i],
    y: scale.yOf(row.margin),
  }))
  const last = rows[actual - 1]
  const lastPoint = points[actual - 1]
  const ringing =
    last?.status === "open" && scope.live && scope.settled && !scope.frozen
  const targetY = scale.yOf(TARGET_MARGIN)
  const right = plot.x + plot.width
  const targetText = `目标 ${formatPercent(TARGET_MARGIN)}`
  const latestText = last ? formatPercent(last.margin) : ""
  // 标签避让（2026-12-22）：目标线标签默认在虚线右端下方，最新值在末点左上方（上方放不下转下方）。
  // 末点贴近目标线时两段文字会在右侧叠印（390 实测重叠 34×11px）：撞了才挪——
  // ① 最新值翻到另一侧；② 目标标签改到虚线上方；③ 最新值向左让开。不撞时坐标与原来完全一致。
  let targetLabelDy = 14
  let latestLabelX = -9
  let latestLabelY = lastPoint ? (lastPoint.y - 22 >= 0 ? -9 : 18) : -9
  if (last && lastPoint) {
    const latestBox = (dx: number, dy: number) =>
      labelBox(lastPoint.x + dx, lastPoint.y + dy, latestText)
    const targetBox = (dy: number) => labelBox(right, targetY + dy, targetText)
    if (
      boxesOverlap(
        latestBox(latestLabelX, latestLabelY),
        targetBox(targetLabelDy)
      )
    ) {
      const altY = latestLabelY < 0 ? 18 : -9
      const altFits = altY > 0 || lastPoint.y - 22 >= 0
      if (
        altFits &&
        !boxesOverlap(
          latestBox(latestLabelX, altY),
          targetBox(targetLabelDy)
        )
      ) {
        latestLabelY = altY
      } else if (
        !boxesOverlap(
          latestBox(latestLabelX, latestLabelY),
          targetBox(-6)
        )
      ) {
        targetLabelDy = -6
      } else {
        const box = latestBox(latestLabelX, latestLabelY)
        latestLabelX -= Math.max(
          0,
          box.x2 - targetBox(targetLabelDy).x1 + 4
        )
      }
    }
  }
  // Each point pops as the eased stroke reaches it; the live one waits.
  const left = points[0].x
  const width = Math.max(points[points.length - 1].x - left, 1)
  const popAt = (i: number) =>
    i === actual - 1
      ? LAND_AT
      : REVEAL.draw +
        REVEAL.drawFor * timeAt(Math.min((points[i].x - left) / width, 0.985))
  // 10% steps on a wide lane, 5% on a narrow one, so one always lands.
  const step = scale.span >= 0.15 ? 0.1 : 0.05
  const ticks: number[] = []
  for (
    let k = Math.ceil(scale.low / step);
    k * step <= scale.low + scale.span;
    k += 1
  )
    ticks.push(k * step)
  return (
    <g data-chart-36-lane="" aria-hidden="true" className="pointer-events-none">
      {/* Context: the scale and the target are there from the first frame. */}
      {ticks.map((tick) => (
        <text
          key={tick}
          x={plot.x - AXIS_LABEL_INSET}
          y={scale.yOf(tick)}
          dy="0.35em"
          textAnchor="end"
          className="fill-muted-foreground text-xs tabular-nums"
        >
          {`${Math.round(tick * 100)}%`}
        </text>
      ))}
      <g
        className={cn(
          "transition-opacity duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
          !scope.target && "opacity-0"
        )}
      >
        <line
          x1={plot.x}
          x2={right}
          y1={targetY}
          y2={targetY}
          stroke="var(--muted-foreground)"
          strokeOpacity={0.7}
          strokeDasharray="4 4"
        />
        <text
          x={right}
          y={targetY + targetLabelDy}
          textAnchor="end"
          stroke="var(--card)"
          strokeWidth={3}
          strokeLinejoin="round"
          paintOrder="stroke"
          className="fill-muted-foreground text-xs tabular-nums"
        >
          {targetText}
        </text>
      </g>
      {/* One stroke, solid then dashed, swept left to right by a clip. */}
      <g ref={revealRef} data-chart-36-draw="">
        <path
          ref={projectedPath}
          d={monotonePath(points.slice(Math.max(0, actual - 1)))}
          fill="none"
          stroke="var(--color-margin)"
          strokeWidth={2}
          strokeDasharray="4 4"
        />
        <path
          ref={actualPath}
          d={monotonePath(points.slice(0, actual))}
          fill="none"
          stroke="var(--color-margin)"
          strokeWidth={2}
          strokeLinecap="round"
        />
      </g>
      {points.map((point, i) => {
        const row = rows[i]
        const forecast = row.status === "forecast"
        return (
          <g
            key={row.key}
            ref={(node) => {
              pointNodes.current[i] = node
            }}
            transform={`translate(${point.x},${point.y})`}
          >
            <circle
              ref={revealRef}
              data-chart-36-pop=""
              style={delayStyle(popAt(i))}
              r={2.5}
              fill={forecast ? "var(--card)" : "var(--color-margin)"}
              stroke={forecast ? "var(--color-margin)" : "var(--card)"}
              strokeWidth={1.5}
            />
            {/* The read column's dot, lit by the plot sheet. */}
            <circle
              data-chart-36-dot={i}
              r={4}
              fill="var(--color-margin)"
              stroke="var(--card)"
              strokeWidth={2}
            />
          </g>
        )
      })}
      {last && lastPoint ? (
        <g
          ref={liveNode}
          transform={`translate(${lastPoint.x},${lastPoint.y})`}
        >
          <g ref={revealRef} data-chart-36-land="">
            <circle r={7} fill="var(--color-margin)" fillOpacity={0.16} />
            {ringing ? (
              <circle
                r={4}
                fill="var(--color-margin)"
                className="chart-36-ring chart-36-ping"
              />
            ) : null}
            {/* The latest actual names the line; it drops below the dot
                when the lane's top leaves no room above. */}
            {/* 坐标相对 translate(lastPoint.x, lastPoint.y)：y 只放偏移量，别再加 lastPoint.y。 */}
            <text
              x={latestLabelX}
              y={latestLabelY}
              textAnchor="end"
              stroke="var(--card)"
              strokeWidth={3}
              strokeLinejoin="round"
              paintOrder="stroke"
              className="fill-foreground text-xs font-medium tabular-nums"
            >
              {latestText}
            </text>
          </g>
        </g>
      ) : null}
    </g>
  )
}

/** A tooltip row: a 16px glyph slot, the label, then the amount. */
function CardRow({
  glyph,
  label,
  value,
}: {
  glyph: ReactNode
  label: string
  value: string
}) {
  return (
    <div className="flex h-4 items-center justify-between gap-4">
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <span className="flex size-4 shrink-0 items-center justify-center">
          {glyph}
        </span>
        <span className={CAP_BOX}>{label}</span>
      </span>
      <span className={cn("font-medium tabular-nums", CAP_BOX)}>{value}</span>
    </div>
  )
}

/** A column's place in the close, beside its title; closed needs no word. */
const STATUS_BADGES: Record<Status, ReactNode> = {
  closed: null,
  open: <Badge variant="info-light">Open</Badge>,
  forecast: <Badge variant="outline">预测</Badge>,
}

function PeriodCard({
  active,
  payload,
}: Partial<Pick<TooltipContentProps, "active" | "payload">>) {
  const scope = useContext(PlotContext)
  const stale: Period | undefined = payload?.[0]?.payload
  // Recharts holds the data as the columns last changed; read the live row.
  const row = scope?.rows.find((item) => item.key === stale?.key) ?? stale
  const items =
    payload?.filter(
      (item) => item.dataKey === "revenue" || item.dataKey === "expenses"
    ) ?? []
  if (!active || !row || items.length === 0) return null
  // An open column reads its actuals to date; its projection closes the card.
  const open = row.status === "open"
  const projecting = open && row.revenue > row.posted.revenue
  return (
    <ChartTooltipContent
      active
      payload={items}
      className="w-auto min-w-52"
      labelFormatter={() => (
        <span className="flex h-5 items-center justify-between gap-3">
          <span className={CAP_BOX}>{periodTitle(row)}</span>
          {STATUS_BADGES[row.status]}
        </span>
      )}
      formatter={(_value, name, _item, index) => {
        const key: BarKey = name === "expenses" ? "expenses" : "revenue"
        const amount = open ? row.posted[key] : row[key]
        return (
          <div className="flex flex-1 flex-col gap-1.5">
            <CardRow
              glyph={<SeriesDot series={key} />}
              label={`${CHART_CONFIG[key].label}${open ? "（已采）" : ""}`}
              value={formatTons(amount)}
            />
            {index === items.length - 1 ? (
              <div className="flex flex-col gap-1.5 border-t pt-1.5">
                <CardRow
                  glyph={<LineKey />}
                  label={open ? "覆盖率（已采）" : "安全库存覆盖率"}
                  value={formatPercent(row.margin)}
                />
                {projecting ? (
                  <CardRow
                    glyph={<ProjectedKey />}
                    label="预测覆盖率"
                    value={formatPercent(row.projectedMargin)}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        )
      }}
    />
  )
}

// A stable element: a function content would remount the card every render.
const PERIOD_CARD = <PeriodCard />

export type PlotHandle = {
  /** Called before the rows change, so the new layout morphs from this one. */
  regroup: (next: Period[]) => void
}

export function MarginPlot({
  rows,
  target,
  live,
  pulse,
  settled,
  label,
  ref,
}: {
  rows: Period[]
  target: boolean
  /** Whether entries are posting, so the live point rings. */
  live: boolean
  /** The latest posted entry, flashed where it landed. */
  pulse: Pulse | null
  /** Whether the first reveal has landed: until then the plot takes no
   *  pointer, so no tooltip or read runs ahead of the stroke. */
  settled: boolean
  label: string
  ref?: Ref<PlotHandle>
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "")
  const host = useRef<HTMLDivElement>(null)
  const layer = useRef<SVGGElement>(null)
  const morph = useRef<Morph | null>(null)
  const [ticks] = useState(() => new Map<string, Tick>())
  const [flashes] = useState(() => new Map<number, number>())
  const reduce = Boolean(useReducedMotion())
  const frozen = useFrozenDemo()
  useImperativeHandle(
    ref,
    () => ({
      regroup(next) {
        const svg = layer.current?.ownerSVGElement
        // Frozen demo guard: a frozen demo regroups without motion.
        if (!svg || !layer.current) return
        if (document.documentElement.dataset.demo === "frozen") return
        morph.current = captureMorph(svg, layer.current, next)
      },
    }),
    []
  )

  // The new margin lane and axis labels fade in under the outgoing copies.
  useLayoutEffect(() => {
    if (host.current) fadeInLayers(host.current, morph.current)
  }, [rows])

  const scope = useMemo(
    () => ({
      rows,
      id,
      target,
      live,
      pulse,
      reduce,
      frozen,
      settled,
      host,
      layer,
      morph,
      ticks,
      flashes,
    }),
    [rows, id, target, live, pulse, reduce, frozen, settled, ticks, flashes]
  )
  // Recharts gets new data only when the columns change shape; a posted
  // entry moves bars, line and tooltip through context instead.
  const shape = rows.map((row) => `${row.key}:${row.status}`).join()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => rows, [shape])
  const { ticks: axisTicks, top: axisTop } = usdAxis(rows)
  const axis = useMemo(
    () => ({
      ticks: axisTicks.split(",").map(Number),
      domain: [0, axisTop / BAR_SHARE] satisfies [number, number],
    }),
    [axisTicks, axisTop]
  )

  return (
    // A click focuses Recharts' layer group; only keyboard focus rings.
    <ChartContainer
      ref={host}
      config={CHART_CONFIG}
      role="group"
      aria-label={label}
      className={cn(
        "group/c36 aspect-auto h-72 w-full min-w-0 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50 [&_[class*=recharts-zIndex-layer]]:outline-hidden",
        !settled && "pointer-events-none"
      )}
    >
      <PlotContext.Provider value={scope}>
        <ComposedChart
          accessibilityLayer
          data={data}
          barGap={BAR_GAP}
          barCategoryGap="26%"
          margin={MARGIN}
        >
          <defs>
            <Hatch id={id} series="revenue" />
            <Hatch id={id} series="expenses" />
          </defs>
          <ReadSync />
          <CartesianGrid vertical={false} strokeDasharray="2 4" syncWithTicks />
          <XAxis
            dataKey="key"
            interval="equidistantPreserveStart"
            minTickGap={6}
            tickLine={false}
            axisLine={false}
            tickMargin={10}
          />
          <YAxis
            ticks={axis.ticks}
            domain={axis.domain}
            allowDataOverflow
            tickFormatter={formatAxis}
            tickLine={false}
            axisLine={false}
            tickMargin={6}
            width={AXIS_WIDTH}
          />
          <ZIndexLayer zIndex={DefaultZIndexes.cursorRectangle}>
            <ColumnBands />
          </ZIndexLayer>
          <ChartTooltip
            cursor={false}
            isAnimationActive={false}
            content={PERIOD_CARD}
          />
          {/* Recharts' own interpolation stays off: the shapes glide
                themselves and rise on the block's reveal clock. */}
          <Bar
            dataKey="revenue"
            fill="var(--color-revenue)"
            maxBarSize={MAX_BAR_SIZE}
            isAnimationActive={false}
            shape={SHAPES.revenue}
          />
          <Bar
            dataKey="expenses"
            fill="var(--color-expenses)"
            maxBarSize={MAX_BAR_SIZE}
            isAnimationActive={false}
            shape={SHAPES.expenses}
          />
          <ZIndexLayer zIndex={DefaultZIndexes.line}>
            <ForecastRule />
            <MarginLane />
          </ZIndexLayer>
          <ZIndexLayer zIndex={DefaultZIndexes.activeBar}>
            <MorphLayer />
          </ZIndexLayer>
        </ComposedChart>
      </PlotContext.Provider>
    </ChartContainer>
  )
}
