import {
  createContext,
  memo,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { cn } from "cn"
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  useActiveTooltipCoordinate,
  useActiveTooltipDataPoints,
  useChartWidth,
  usePlotArea,
  useYAxisScale,
  XAxis,
  YAxis,
  type ActiveDotProps,
  type DotItemDotProps,
} from "recharts"

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"

import {
  chartConfig,
  years as demoYears,
  type CurveKey,
  type LayerKey,
  type SeriesKey,
  type TrendKey,
  type Years,
} from "./data"
import { FillParticles, PARTICLE_CSS } from "./fill-particles"
import { curveTypeOf, valueTicks } from "./plot-math"
import {
  drawTrend,
  playIntro,
  prefersStill,
  watchMorphs,
  whenPlotReady,
} from "./plot-motion"
import type { PlotRow } from "./series-views"
import { SeriesSwatch } from "./value-faces"

const PLOT_HEIGHT = "h-60 @xl/leads:h-72"

// Recharts mounts fresh nodes whenever its inputs change identity, so every
// object it reads is fixed here and layer toggles never reach it.
const MARGIN = { top: 20, right: 4, bottom: 0, left: 0 }
const X_PADDING = { left: 16, right: 16 }
const AXIS_LINE = { stroke: "var(--border)" }

// Thousands read as 1.5k, so quarter totals fit the narrow value axis.
const formatTick = (value: number) =>
  value >= 1000 ? `${value / 1000}k` : String(value)

// The tooltip card is a fixed width, so it can be centered and clamped.
const TOOLTIP_WIDTH = 160
const TOOLTIP_GAP = 16

const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
})

// Whether last year is in view and which years to label; read by the tooltip.
const CompareContext = createContext<{ compare: boolean; years: Years }>({
  compare: true,
  years: demoYears,
})

export function LeadsPlot({
  rows,
  curve,
  compare,
  trend,
  layers,
  heightClassName = PLOT_HEIGHT,
  years: activeYears = demoYears,
}: {
  rows: PlotRow[]
  curve: CurveKey
  compare: boolean
  trend: TrendKey
  layers: Record<LayerKey, boolean>
  /** The plot's height; the expanded view passes a taller one. */
  heightClassName?: string
  /** Tooltip 里两条线的年份标签，真数据由页面传入。 */
  years?: Years
}) {
  const plotRef = useRef<HTMLDivElement>(null)
  const trendRef = useRef(trend)
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null
  )
  const plotReady = size !== null

  // Mount the chart at its measured size, so the first paint already has
  // its final geometry.
  useEffect(() => {
    const plot = plotRef.current
    if (!plot) return
    const observer = new ResizeObserver(([entry]) => {
      setSize({
        width: Math.round(entry.contentRect.width),
        height: Math.round(entry.contentRect.height),
      })
    })
    observer.observe(plot)
    return () => observer.disconnect()
  }, [])

  // The entrance, once per mount after the first paint has every layer;
  // later changes run their own transitions. Motion off rests at once.
  const dotCount = rows.length * 2
  useEffect(() => {
    const plot = plotRef.current
    if (!plotReady || !plot || prefersStill()) return
    let animations: Animation[] = []
    const stopWaiting = whenPlotReady(plot, dotCount, () => {
      animations = playIntro(plot, trendRef.current)
    })
    return () => {
      stopWaiting()
      animations.forEach((animation) => animation.cancel())
    }
  }, [plotReady, dotCount])

  // A curve switch morphs every series into its new shape.
  useEffect(() => {
    const plot = plotRef.current
    if (!plotReady || !plot) return
    return watchMorphs(plot)
  }, [plotReady])

  // A trend line that comes into view draws in from the left, before the
  // frame that would show it whole.
  useLayoutEffect(() => {
    const plot = plotRef.current
    const previous = trendRef.current
    trendRef.current = trend
    if (trend === previous || trend === "none" || !plot || prefersStill()) {
      return
    }
    const animation = drawTrend(plot, trend)
    return () => animation?.cancel()
  }, [trend])

  return (
    <div
      ref={plotRef}
      data-points={layers.points ? "on" : "off"}
      data-fill={layers.fill ? "on" : "off"}
      data-grid={layers.grid ? "on" : "off"}
      data-compare={compare ? "on" : "off"}
      data-trend={trend}
      className={cn(
        "group/plot w-full",
        // No tap flash and no ring on the layer groups a tap focuses; one
        // outline when the keyboard reaches the chart.
        "outline-ring/50 outline-offset-4 [-webkit-tap-highlight-color:transparent] has-[.recharts-surface:focus-visible]:outline-2 [&_g]:outline-hidden",
        // Gridlines fade with their toggle, like every other layer.
        "[&_.recharts-cartesian-grid]:transition-opacity [&_.recharts-cartesian-grid]:duration-300 data-[grid=off]:[&_.recharts-cartesian-grid]:opacity-0",
        "motion-reduce:[&_*]:transition-none",
        heightClassName
      )}
    >
      <style>{PARTICLE_CSS}</style>
      {size ? (
        <CompareContext.Provider value={{ compare, years: activeYears }}>
          <PlotChart
            rows={rows}
            curve={curve}
            width={size.width}
            height={size.height}
            heightClassName={heightClassName}
          />
        </CompareContext.Provider>
      ) : null}
    </div>
  )
}

// Memoized: only a curve switch or a resize re-renders the chart itself.
const PlotChart = memo(function PlotChart({
  rows,
  curve,
  width,
  height,
  heightClassName,
}: {
  rows: PlotRow[]
  curve: CurveKey
  width: number
  height: number
  heightClassName: string
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "")
  const curveType = curveTypeOf(curve)
  const ticks = valueTicks(
    Math.max(...rows.flatMap((row) => [row.current, row.prior]))
  )
  // Narrow plots label every other month; four quarters always fit.
  const stride = width < 480 && rows.length > 6 ? 2 : 1
  // Gridlines between periods only: none on the first or last period.
  const gridValues = rows.slice(1, -1).map((row) => row.label)

  return (
    <ChartContainer
      config={chartConfig}
      initialDimension={{ width, height }}
      className={cn("aspect-auto w-full", heightClassName)}
    >
      <ComposedChart
        data={rows}
        margin={MARGIN}
        aria-label="各期采购额"
        desc="This year against last year, period by period; arrow keys move through the periods."
      >
        <defs>
          <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor="var(--color-current)"
              stopOpacity={0.2}
            />
            <stop
              offset="100%"
              stopColor="var(--color-current)"
              stopOpacity={0}
            />
          </linearGradient>
        </defs>
        <CartesianGrid horizontal={false} verticalValues={gridValues} />
        <XAxis
          dataKey="label"
          interval={0}
          tickLine={false}
          axisLine={AXIS_LINE}
          tickMargin={10}
          padding={X_PADDING}
          tick={({ x, y, index, payload }) => (
            <text
              x={x}
              y={y}
              dy="0.71em"
              textAnchor="middle"
              // A custom tick misses the container's muted tick fill.
              className="fill-muted-foreground"
            >
              {index % stride === 0 ? payload.value : ""}
            </text>
          )}
        />
        <YAxis
          width={36}
          domain={[0, ticks[ticks.length - 1]]}
          ticks={ticks}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tickFormatter={formatTick}
        />
        <AnchoredTooltip />
        <FillParticles id={id} rows={rows} curve={curve} />
        <Area
          dataKey="current"
          type={curveType}
          fill={`url(#${id}-fill)`}
          fillOpacity={1}
          stroke="none"
          activeDot={false}
          tooltipType="none"
          isAnimationActive={false}
          data-series="fill"
          className="transition-opacity duration-300 group-data-[fill=off]/plot:opacity-0"
        />
        {/* This year registers first, so it leads the tooltip; the lower
            layers below keep it painted on top. */}
        <Line
          dataKey="current"
          type={curveType}
          stroke="var(--color-current)"
          strokeWidth={2}
          dot={CurrentDot}
          activeDot={renderActiveMark}
          isAnimationActive={false}
          data-series="current"
        />
        <Line
          dataKey="prior"
          type={curveType}
          stroke="var(--color-prior)"
          strokeWidth={1.5}
          dot={PriorDot}
          activeDot={PriorActiveDot}
          isAnimationActive={false}
          zIndex={390}
          data-series="prior"
          className="transition-opacity duration-300 group-data-[compare=off]/plot:opacity-0"
        />
        {/* Both fits stay mounted, so a switch crossfades between them. */}
        <Line
          dataKey="linear"
          type={curveType}
          stroke="var(--color-current)"
          strokeOpacity={0.7}
          strokeWidth={1.5}
          strokeDasharray="5 4"
          dot={false}
          activeDot={false}
          tooltipType="none"
          isAnimationActive={false}
          zIndex={395}
          data-series="linear"
          className="opacity-0 transition-opacity duration-300 group-data-[trend=linear]/plot:opacity-100"
        />
        <Line
          dataKey="average"
          type={curveType}
          stroke="var(--color-current)"
          strokeOpacity={0.7}
          strokeWidth={1.5}
          strokeDasharray="5 4"
          dot={false}
          activeDot={false}
          tooltipType="none"
          isAnimationActive={false}
          zIndex={395}
          data-series="average"
          className="opacity-0 transition-opacity duration-300 group-data-[trend=average]/plot:opacity-100"
        />
      </ComposedChart>
    </ChartContainer>
  )
})

// The tooltip card floats centered above the hovered point, clamped to the
// chart's sides, and drops below the point when the top has no room.
function AnchoredTooltip() {
  const { compare, years: activeYears } = useContext(CompareContext)
  const coordinate = useActiveTooltipCoordinate()
  const points = useActiveTooltipDataPoints<PlotRow>()
  const yScale = useYAxisScale()
  const chartWidth = useChartWidth()
  const row = points?.[0]
  const pointY = row ? yScale?.(row.current) : undefined
  // One title line plus one line per series in view; the card may rise
  // into the open gap above the plot, never as far as the header.
  const estimatedHeight = 30 + (compare ? 2 : 1) * 22
  const above =
    pointY !== undefined && pointY - TOOLTIP_GAP - estimatedHeight >= -24
  const position =
    coordinate && pointY !== undefined && chartWidth
      ? {
          x: Math.min(
            Math.max(coordinate.x - TOOLTIP_WIDTH / 2, 0),
            chartWidth - TOOLTIP_WIDTH
          ),
          y: above ? pointY - TOOLTIP_GAP : pointY + TOOLTIP_GAP,
        }
      : undefined

  return (
    <ChartTooltip
      cursor={false}
      isAnimationActive={false}
      position={position}
      content={({ active, payload, label }) => (
        <ChartTooltipContent
          active={active}
          label={label}
          // Last year leaves the readout with its line.
          payload={
            compare
              ? payload
              : payload?.filter((item) => item.dataKey !== "prior")
          }
          className={cn("w-40", above && "-translate-y-full")}
          labelFormatter={(_, items) => {
            const point = items[0]?.payload as PlotRow | undefined
            if (!point) return null
            const change = point.current / point.prior - 1
            return (
              <span className="flex items-center justify-between gap-3">
                {point.name}
                {compare ? (
                  <span
                    className={cn(
                      "tabular-nums",
                      change >= 0 ? "text-success" : "text-destructive"
                    )}
                  >
                    {percent.format(change)}
                  </span>
                ) : null}
              </span>
            )
          }}
          formatter={(value, _name, item) => {
            const series: SeriesKey =
              item.dataKey === "prior" ? "prior" : "current"
            return (
              <span className="flex w-full items-center gap-2">
                <SeriesSwatch series={series} />
                <span className="text-muted-foreground flex-1">
                  {activeYears[series]} 年
                </span>
                <span className="text-foreground font-medium tabular-nums">
                  {Number(value).toLocaleString("en-US")}
                </span>
              </span>
            )
          }}
        />
      )}
    />
  )
}

const renderActiveMark = (props: ActiveDotProps) => <ActiveMark {...props} />

// The hovered month: a ringed dot with a soft halo, and a hairline that
// drops from it to the axis.
function ActiveMark({ cx, cy }: ActiveDotProps) {
  const plot = usePlotArea()
  if (cx === undefined || cy === undefined || !plot) return null
  return (
    <g className="pointer-events-none">
      <line
        x1={cx}
        x2={cx}
        y1={cy + 7}
        y2={plot.y + plot.height}
        stroke="var(--color-current)"
        strokeOpacity={0.55}
      />
      <g className="animate-in fade-in zoom-in-50 origin-center duration-200 transform-fill motion-reduce:animate-none">
        <circle
          cx={cx}
          cy={cy}
          r={11}
          fill="var(--color-current)"
          fillOpacity={0.14}
        />
        <circle
          cx={cx}
          cy={cy}
          r={5}
          fill="var(--color-current)"
          stroke="var(--card)"
          strokeWidth={2.5}
        />
      </g>
    </g>
  )
}

// Hidden with its line while last year is out of view.
function PriorActiveDot({ cx, cy }: ActiveDotProps) {
  if (cx === undefined || cy === undefined) return null
  return (
    <circle
      cx={cx}
      cy={cy}
      r={4.5}
      fill="var(--color-prior)"
      stroke="var(--card)"
      strokeWidth={2}
      className="pointer-events-none group-data-[compare=off]/plot:opacity-0"
    />
  )
}

// Every month carries a dot; the Data Points toggle shrinks and fades them.
const DOT_CLASS =
  "pointer-events-none origin-center transition-[opacity,scale] duration-300 ease-out transform-fill group-data-[points=off]/plot:scale-50 group-data-[points=off]/plot:opacity-0"

function CurrentDot({ cx, cy }: DotItemDotProps) {
  if (cx === undefined || cy === undefined) return null
  return (
    <circle
      cx={cx}
      cy={cy}
      r={4}
      fill="var(--color-current)"
      stroke="var(--card)"
      strokeWidth={2}
      data-dot="current"
      className={DOT_CLASS}
    />
  )
}

function PriorDot({ cx, cy }: DotItemDotProps) {
  if (cx === undefined || cy === undefined) return null
  return (
    <circle
      cx={cx}
      cy={cy}
      r={3.5}
      fill="var(--color-prior)"
      stroke="var(--card)"
      strokeWidth={1.5}
      data-dot="prior"
      className={cn(DOT_CLASS, "group-data-[compare=off]/plot:opacity-0")}
    />
  )
}