import { memo, useContext } from "react"
import { cn } from "cn"
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts"

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"

import { formatMoney, formatSigned, formatTick, type Period } from "./cashflow"
import { chartConfig, LAYERS, RESERVE_FLOOR, SERIES_KEYS } from "./data"
import {
  axisWidthOf,
  CHART_CLASS,
  niceStep,
  NoReadout,
  PeriodTick,
  PlotContext,
  Readout,
  renderBand,
  renderColumnDown,
  renderColumnUp,
  renderNothing,
  RevealDot,
  RevealText,
} from "./plot-parts"

// The balance panel takes a third of the plot; 24px between the panels
// keeps their two axes reading as two scales, not one. These are the block's
// heights and the panels' minimum; a taller plot splits its height between
// them in the same 96:208 (6:13) ratio.
const TOP_HEIGHT = 96
const BOTTOM_HEIGHT = 208
// Room on the right so the latest period's label never clips.
const TOP_MARGIN = { top: 8, right: 8, bottom: 12, left: 0 }
const BOTTOM_MARGIN = { top: 12, right: 8, bottom: 0, left: 0 }
const RESERVE_LABEL = {
  value: `Reserve ${formatTick(RESERVE_FLOOR)}`,
  // Recharts measures a flat line from below, so "bottom" sits above it.
  position: "insideBottomRight",
  fill: "var(--muted-foreground)",
} as const

/** Both panels' scales, so their axes share one width and one plot edge. */
function scalesOf(periods: Period[]) {
  // Flows share one symmetric axis, so zero sits mid-panel.
  const flowStep = niceStep(
    Math.max(
      ...periods.map((period) => Math.max(period.inflow, -period.outflow))
    ) / 2
  )
  const flowTicks = [-2, -1, 0, 1, 2].map((step) => step * flowStep)
  const balances = periods.map((period) => period.balance)
  const low = Math.min(RESERVE_FLOOR, ...balances)
  const high = Math.max(...balances)
  const span = high - low || high / 10
  // Room under the floor and over the peak for the direct labels.
  const balanceDomain: [number, number] = [low - span * 0.18, high + span * 0.3]
  const tick = niceStep(span / 2)
  const balanceTicks: number[] = []
  for (
    let value = Math.ceil(balanceDomain[0] / tick) * tick;
    value <= balanceDomain[1];
    value += tick
  )
    // The reserve line carries its own label, so its tick would repeat it.
    if (Math.abs(value - RESERVE_FLOOR) > tick / 10) balanceTicks.push(value)
  return {
    flowTicks,
    balanceDomain,
    balanceTicks,
    axisWidth: Math.max(axisWidthOf(flowTicks), axisWidthOf(balanceTicks)),
  }
}

const VALUE_OF = {
  inflow: (period: Period) => formatMoney(period.inflow),
  outflow: (period: Period) => formatMoney(period.outflow),
  net: (period: Period) => formatSigned(period.net),
  balance: (period: Period) => formatMoney(period.balance),
}

// The one tooltip, on the flows panel, reads every series for the column.
function FlowsReadout({ period }: { period: Period }) {
  return (
    <Readout
      caption={period.caption}
      rows={SERIES_KEYS.map((key) => ({
        key,
        swatch: key,
        label: LAYERS.find((layer) => layer.key === key)?.label ?? key,
        value: VALUE_OF[key](period),
      }))}
    />
  )
}

/** The latest balance with its value, and the window's low when it is a
 *  plotted point; every other point draws nothing. */
function BalanceMark({
  cx,
  cy,
  index,
  payload,
  lowKey,
}: {
  cx?: number
  cy?: number
  index?: number
  payload?: Period
  lowKey: string | null
}) {
  const scope = useContext(PlotContext)
  const latest = index === (scope?.count ?? 0) - 1
  const low = !latest && payload?.key === lowKey
  if ((!latest && !low) || cx == null || cy == null || !payload) return null
  return (
    <RevealDot cx={cx} cy={cy} fill="var(--color-balance)" layer="c21-balance">
      {latest ? (
        <RevealText x={cx - 10} y={cy - 9} anchor="end" strong>
          {formatMoney(payload.balance)}
        </RevealText>
      ) : (
        <RevealText x={cx} y={cy - 11}>
          Low
        </RevealText>
      )}
    </RevealDot>
  )
}

const renderNetDot = (props: { cx?: number; cy?: number }) => (
  <RevealDot
    cx={props.cx}
    cy={props.cy}
    fill="var(--color-net)"
    layer="c21-net"
  />
)

// Memoised: a Display toggle fades layers in CSS and never reaches the
// charts, so Recharts keeps every mark mounted and the fade plays.
export const FlowsChart = memo(function FlowsChart({
  periods,
  lowKey,
  width,
  height,
  syncId,
}: {
  periods: Period[]
  /** The period whose balance is the window's low, when one is. */
  lowKey: string | null
  width: number
  /** The plot's measured height, at least TOP_HEIGHT + BOTTOM_HEIGHT. */
  height: number
  syncId: string
}) {
  const { flowTicks, balanceDomain, balanceTicks, axisWidth } =
    scalesOf(periods)
  // Six columns or fewer get wider bars, so a short window still reads.
  const barSize = periods.length > 6 ? 16 : 24
  // The two panels' first-paint heights, as their flex shares will lay out.
  const topHeight = Math.round(
    (Math.max(height, TOP_HEIGHT + BOTTOM_HEIGHT) * TOP_HEIGHT) /
      (TOP_HEIGHT + BOTTOM_HEIGHT)
  )
  const bottomHeight = Math.max(height, TOP_HEIGHT + BOTTOM_HEIGHT) - topHeight

  return (
    <>
      <ChartContainer
        config={chartConfig}
        initialDimension={{ width, height: topHeight }}
        className={cn(CHART_CLASS, "aspect-auto min-h-24 flex-[6_1_0%]")}
      >
        <ComposedChart
          accessibilityLayer={false}
          data={periods}
          syncId={syncId}
          margin={TOP_MARGIN}
          barCategoryGap="30%"
        >
          <CartesianGrid
            vertical={false}
            syncWithTicks
            stroke="var(--border)"
          />
          <XAxis dataKey="label" hide />
          <YAxis
            width={axisWidth}
            domain={balanceDomain}
            ticks={balanceTicks}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tickFormatter={formatTick}
          />
          <ChartTooltip
            isAnimationActive={false}
            cursor={false}
            content={<NoReadout />}
          />
          {/* Invisible; it lays the panel out in the same bands as the flows
              below and carries the hovered-period band. */}
          <Bar
            dataKey="balance"
            fill="transparent"
            tooltipType="none"
            isAnimationActive={false}
            shape={renderNothing}
            background={renderBand}
          />
          <ReferenceLine
            y={RESERVE_FLOOR}
            stroke="var(--muted-foreground)"
            strokeDasharray="4 4"
            label={RESERVE_LABEL}
            className="c21-reserve"
          />
          <Area
            dataKey="balance"
            type="monotone"
            // The wash rests on the reserve floor: the cushion above it.
            baseValue={RESERVE_FLOOR}
            stroke="var(--color-balance)"
            strokeWidth={2}
            fill="var(--color-balance)"
            fillOpacity={0.1}
            dot={(props: {
              cx?: number
              cy?: number
              index?: number
              payload?: Period
            }) => (
              <BalanceMark
                cx={props.cx}
                cy={props.cy}
                index={props.index}
                payload={props.payload}
                lowKey={lowKey}
              />
            )}
            activeDot={false}
            tooltipType="none"
            isAnimationActive={false}
            className="c21-wipe c21-balance"
          />
        </ComposedChart>
      </ChartContainer>
      <ChartContainer
        config={chartConfig}
        initialDimension={{ width, height: bottomHeight }}
        className={cn(CHART_CLASS, "aspect-auto min-h-52 flex-[13_1_0%]")}
      >
        <ComposedChart
          accessibilityLayer
          data={periods}
          syncId={syncId}
          stackOffset="sign"
          margin={BOTTOM_MARGIN}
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
            // Every tick renders; PeriodTick thins them evenly from the latest.
            interval={0}
            tick={<PeriodTick />}
          />
          <YAxis
            width={axisWidth}
            domain={[flowTicks[0], flowTicks[4]]}
            ticks={flowTicks}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tickFormatter={formatTick}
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
                  <FlowsReadout period={item.payload as Period} />
                )}
              />
            }
          />
          {/* The zero line, a step stronger than the grid, under the columns. */}
          <ReferenceLine
            y={0}
            stroke="var(--muted-foreground)"
            strokeOpacity={0.5}
            zIndex={250}
          />
          <Bar
            dataKey="inflow"
            stackId="flow"
            fill="var(--color-inflow)"
            maxBarSize={barSize}
            isAnimationActive={false}
            // The hovered-period band; it draws in its own layer, so it stays
            // when Cash In is hidden. The one series the tooltip keys on.
            background={renderBand}
            shape={renderColumnUp}
            className="c21-inflow"
          />
          <Bar
            dataKey="outflow"
            stackId="flow"
            fill="var(--color-outflow)"
            maxBarSize={barSize}
            tooltipType="none"
            isAnimationActive={false}
            shape={renderColumnDown}
            className="c21-outflow"
          />
          <Line
            dataKey="net"
            stroke="none"
            dot={renderNetDot}
            activeDot={false}
            tooltipType="none"
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartContainer>
    </>
  )
})
