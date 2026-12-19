import { createContext, memo, useContext } from "react"
import { cn } from "cn"
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  usePlotArea,
  XAxis,
  YAxis,
  type BarShapeProps,
  type YAxisTickContentProps,
} from "recharts"

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"

import {
  formatChange,
  formatMoney,
  formatSigned,
  formatTick,
  type BridgeStep,
} from "./cashflow"
import { chartConfig, RESERVE_FLOOR } from "./data"
import {
  axisWidthOf,
  CashBar,
  CHART_CLASS,
  niceStep,
  PeriodTick,
  PlotContext,
  Readout,
  renderBand,
  RevealText,
} from "./plot-parts"

// The block's height, and the chart's minimum; a taller plot is filled.
const HEIGHT = 304
// Room on the right so the Close label never clips.
const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 }

/** The periods that carry a direct label: the largest rise and fall. */
const CalloutContext = createContext<Set<string>>(new Set())

/** Change ticks, with the opening's own figure on the zero line. */
function ChangeTick({
  x,
  y,
  payload,
  opening,
}: Partial<YAxisTickContentProps> & { opening: number }) {
  const value = Number(payload?.value)
  const zero = value === 0
  return (
    <text
      x={x}
      y={y}
      dy="0.355em"
      textAnchor="end"
      className={cn(
        "tabular-nums",
        zero ? "fill-foreground font-medium" : "fill-muted-foreground"
      )}
    >
      {zero ? formatMoney(opening) : formatChange(value)}
    </text>
  )
}

function BridgeBar(props: BarShapeProps) {
  const callouts = useContext(CalloutContext)
  const count = useContext(PlotContext)?.count ?? 1
  const plot = usePlotArea()
  const step = props.payload as BridgeStep
  const rising = step.to >= step.from
  const close = step.kind === "close"
  const top = Math.min(props.y, props.y + props.height)
  const bottom = top + Math.abs(props.height)
  const x = props.x + props.width / 2
  return (
    <>
      <CashBar
        {...props}
        fill={
          close
            ? "var(--color-balance)"
            : rising
              ? "var(--color-rise)"
              : "var(--color-fall)"
        }
        reveal={rising ? "up" : "down"}
        // Steps float, so both ends round; the close rounds its data end.
        corners={close ? (rising ? "top" : "bottom") : "all"}
        gap={close ? (rising ? "bottom" : "top") : undefined}
      />
      {close ? (
        // The closing balance ends on the column's edge, so it never clips.
        <RevealText
          x={props.x + props.width}
          y={rising ? top - 8 : bottom + 16}
          anchor="end"
          strong
        >
          {formatMoney(step.to)}
        </RevealText>
      ) : (
        // The largest rise and fall, once a column is wide enough to hold one.
        callouts.has(step.key) &&
        (plot?.width ?? 0) / count >= 40 && (
          <RevealText x={x} y={rising ? top - 8 : bottom + 16}>
            {formatSigned(step.to - step.from)}
          </RevealText>
        )
      )}
    </>
  )
}

const renderBridgeBar = (props: BarShapeProps) => <BridgeBar {...props} />

function BridgeReadout({ step }: { step: BridgeStep }) {
  const net = step.to - step.from
  return (
    <Readout
      caption={step.caption}
      rows={[
        {
          key: "from",
          swatch: "balance",
          label: "Opening",
          value: formatMoney(step.from),
        },
        {
          key: "net",
          swatch: step.kind === "close" ? "close" : net >= 0 ? "rise" : "fall",
          label: "Net Change",
          value: formatSigned(net),
        },
        {
          key: "to",
          swatch: "balance",
          label: "Closing",
          value: formatMoney(step.to),
        },
      ]}
    />
  )
}

export const BridgeChart = memo(function BridgeChart({
  opening,
  steps,
  width,
  height,
}: {
  opening: number
  steps: BridgeStep[]
  width: number
  /** The plot's measured height, at least HEIGHT. */
  height: number
}) {
  const reserve = RESERVE_FLOOR - opening
  const ends = steps.flatMap((step) => step.range)
  const low = Math.min(0, reserve, ...ends)
  const high = Math.max(0, reserve, ...ends)
  // Clean steps on an axis that starts at a true zero, the opening.
  const tick = niceStep((high - low) / 4, [1, 2, 2.5, 5, 10])
  const bottom = Math.floor((low - (high - low) * 0.06) / tick) * tick
  const top = Math.ceil((high + (high - low) * 0.12) / tick) * tick
  const ticks: number[] = []
  for (let value = bottom; value <= top; value += tick) ticks.push(value)
  const periods = steps.filter((step) => step.kind === "step")
  const rise = periods.reduce((best, step) =>
    step.to - step.from > best.to - best.from ? step : best
  )
  const fall = periods.reduce((best, step) =>
    step.to - step.from < best.to - best.from ? step : best
  )
  const callouts = new Set(
    [rise.to > rise.from && rise.key, fall.to < fall.from && fall.key].filter(
      (key): key is string => Boolean(key)
    )
  )

  return (
    <ChartContainer
      config={chartConfig}
      initialDimension={{ width, height: Math.max(height, HEIGHT) }}
      className={cn(CHART_CLASS, "aspect-auto min-h-76 flex-1")}
    >
      <CalloutContext.Provider value={callouts}>
        <ComposedChart
          accessibilityLayer
          data={steps}
          margin={MARGIN}
          barCategoryGap="30%"
        >
          <CartesianGrid
            vertical={false}
            syncWithTicks
            stroke="var(--border)"
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            interval={0}
            tick={<PeriodTick />}
          />
          <YAxis
            width={axisWidthOf(ticks)}
            domain={[ticks[0], ticks[ticks.length - 1]]}
            ticks={ticks}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tick={<ChangeTick opening={opening} />}
          />
          <ChartTooltip
            isAnimationActive={false}
            cursor={false}
            content={
              <ChartTooltipContent
                hideLabel
                hideIndicator
                className="w-56"
                formatter={(_value, _name, item) => (
                  <BridgeReadout step={item.payload as BridgeStep} />
                )}
              />
            }
          />
          <ReferenceLine
            y={reserve}
            stroke="var(--muted-foreground)"
            strokeDasharray="4 4"
            label={{
              value: `Reserve ${formatTick(RESERVE_FLOOR)}`,
              // Recharts measures a flat line from below: "bottom" is above.
              position: "insideBottomRight",
              fill: "var(--muted-foreground)",
            }}
            className="c21-reserve"
          />
          {/* The opening, a step stronger than the grid, under the columns. */}
          <ReferenceLine
            y={0}
            stroke="var(--muted-foreground)"
            strokeOpacity={0.5}
            zIndex={250}
          />
          <Line
            dataKey="level"
            type="stepAfter"
            zIndex={250}
            stroke="var(--muted-foreground)"
            strokeOpacity={0.5}
            dot={false}
            activeDot={false}
            tooltipType="none"
            isAnimationActive={false}
            className="c21-wipe"
          />
          <Bar
            dataKey="range"
            maxBarSize={24}
            isAnimationActive={false}
            background={renderBand}
            shape={renderBridgeBar}
          />
        </ComposedChart>
      </CalloutContext.Provider>
    </ChartContainer>
  )
})
