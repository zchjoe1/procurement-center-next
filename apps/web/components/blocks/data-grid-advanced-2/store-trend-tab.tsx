import { useMemo, useState } from "react"
import { cn } from "cn"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  XAxis,
  YAxis,
  type XAxisTickContentProps,
} from "recharts"

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"

import { FY_LABEL, PRIOR_FY_LABEL } from "./data"
import { SheetSection } from "./sheet-section"
import {
  formatCompactCurrency,
  formatPoints,
  formatSignedCurrency,
  formatWholeCurrency,
  monthlyOf,
  type StoreRecord,
} from "./store-metrics"
import { type SectionState } from "./store-overview-tab"
import { DIRECTION_TEXT, MarginFace, TrendFace } from "./value-faces"

type TrendMetric = "sales" | "profit"

const TREND_CONFIG = {
  sales: { label: "Net sales", color: "var(--color-blue-500)" },
  profit: { label: "Operating profit", color: "var(--color-blue-500)" },
  loss: { label: "Loss", color: "var(--color-red-500)" },
} satisfies ChartConfig

const TREND_OPTIONS: { value: TrendMetric; label: string }[] = [
  { value: "sales", label: "Sales" },
  { value: "profit", label: "Profit" },
]

const directionOf = (value: number) =>
  value > 0 ? "up" : value < 0 ? "down" : "flat"

// Recharts measures every tick label in a hidden span, and each measure forces
// a full-page style pass: plain labels, interval 0 and no column generator.
const NO_GRID_COLUMNS = () => []

/** A plain SVG label, so Recharts' Text never measures it. A narrow sheet
 *  keeps every other month, so twelve labels never run together. */
function MonthTick({
  x,
  y,
  textAnchor,
  payload,
  index,
}: XAxisTickContentProps) {
  return (
    <text
      x={x}
      y={y}
      dy="0.71em"
      textAnchor={textAnchor}
      className={cn(
        "fill-muted-foreground",
        index % 2 === 1 && "@max-md/section:hidden"
      )}
    >
      {String(payload.value)}
    </text>
  )
}

function MonthlyChart({ store }: { store: StoreRecord }) {
  const [metric, setMetric] = useState<TrendMetric>("sales")
  const months = useMemo(() => monthlyOf(store), [store])
  const ticks = months.map((point) => point.label)
  const peak = months.reduce(
    (best, point) => (point[metric] > best[metric] ? point : best),
    months[0]
  )
  const traded = months.some((point) => point.sales > 0)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <p className="text-muted-foreground truncate text-xs tabular-nums">
          {traded
            ? `Peak ${peak.label}, ${formatCompactCurrency(peak[metric])}`
            : "Opening costs only"}
        </p>
        {/* One joined control: the metric is a single choice, not two buttons. */}
        <ToggleGroup
          multiple={false}
          variant="outline"
          size="sm"
          spacing={0}
          value={[metric]}
          onValueChange={(value: string[]) => {
            const next = TREND_OPTIONS.find((item) => item.value === value[0])
            if (next) setMetric(next.value)
          }}
          aria-label="Chart metric"
        >
          {TREND_OPTIONS.map((item) => (
            <ToggleGroupItem
              key={item.value}
              value={item.value}
              className="text-muted-foreground data-pressed:text-foreground"
            >
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <ChartContainer
        config={TREND_CONFIG}
        initialDimension={{ width: 480, height: 176 }}
        className="aspect-auto h-44 w-full"
      >
        {/* The default accessibility layer lets arrow keys walk the months. */}
        <BarChart
          data={months}
          margin={{ top: 8, right: 4, bottom: 0, left: 4 }}
        >
          <CartesianGrid
            vertical={false}
            verticalCoordinatesGenerator={NO_GRID_COLUMNS}
          />
          <YAxis hide interval={0} />
          <XAxis
            dataKey="label"
            ticks={ticks}
            interval={0}
            tick={MonthTick}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
          />
          {/* The zero line reads even when every month is a loss. */}
          <ReferenceLine
            y={0}
            stroke="var(--muted-foreground)"
            strokeOpacity={0.5}
          />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", fillOpacity: 0.5 }}
            isAnimationActive={false}
            content={
              <ChartTooltipContent
                hideIndicator
                formatter={(value) => (
                  <div className="flex flex-1 items-center justify-between gap-6">
                    <span className="text-muted-foreground">
                      {TREND_CONFIG[metric].label}
                    </span>
                    <span className="text-foreground font-medium tabular-nums">
                      {formatWholeCurrency(Number(value))}
                    </span>
                  </div>
                )}
              />
            }
          />
          <Bar
            key={metric}
            dataKey={metric}
            radius={2}
            maxBarSize={28}
            isAnimationActive={false}
          >
            {months.map((point) => (
              <Cell
                key={point.month}
                fill={
                  point[metric] < 0
                    ? "var(--color-loss)"
                    : `var(--color-${metric})`
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ChartContainer>
    </div>
  )
}

/** The closed year beside the one before, line by line. */
function VersusTable({ store }: { store: StoreRecord }) {
  const priorMargin =
    store.priorSales > 0 ? store.priorProfit / store.priorSales : null
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="ps-(--frame-panel-px)">Line</TableHead>
          <TableHead className="text-right">{FY_LABEL}</TableHead>
          <TableHead className="text-right">{PRIOR_FY_LABEL}</TableHead>
          <TableHead className="pe-(--frame-panel-px) text-right">
            Change
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell className="text-muted-foreground ps-(--frame-panel-px) whitespace-normal">
            Net sales
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {formatCompactCurrency(store.sales)}
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {formatCompactCurrency(store.priorSales)}
          </TableCell>
          <TableCell className="pe-(--frame-panel-px) text-right">
            <TrendFace change={store.yoy} className="justify-end" />
          </TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="text-muted-foreground ps-(--frame-panel-px) whitespace-normal">
            Operating profit
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {formatCompactCurrency(store.operatingProfit)}
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {formatCompactCurrency(store.priorProfit)}
          </TableCell>
          <TableCell
            className={cn(
              "pe-(--frame-panel-px) text-right tabular-nums",
              DIRECTION_TEXT[directionOf(store.change)]
            )}
          >
            {formatSignedCurrency(store.change)}
          </TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="text-muted-foreground ps-(--frame-panel-px) whitespace-normal">
            Operating margin
          </TableCell>
          <TableCell className="text-right">
            <span className="inline-flex">
              <MarginFace margin={store.margin} />
            </span>
          </TableCell>
          <TableCell className="text-right">
            <span className="inline-flex">
              <MarginFace margin={priorMargin} />
            </span>
          </TableCell>
          <TableCell className="text-muted-foreground pe-(--frame-panel-px) text-right tabular-nums">
            {store.margin !== null && priorMargin !== null
              ? formatPoints(store.margin - priorMargin)
              : "None"}
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  )
}

export function StoreTrendTab({
  store,
  sections,
}: {
  store: StoreRecord
  sections: SectionState
}) {
  return (
    <>
      <SheetSection
        title="Monthly Trend"
        description={`${FY_LABEL}, October to September`}
        open={sections.isOpen("trend")}
        onOpenChange={(open) => sections.setOpen("trend", open)}
      >
        <MonthlyChart store={store} />
      </SheetSection>
      <SheetSection
        title={`Versus ${PRIOR_FY_LABEL}`}
        description="Closed year against the year before"
        open={sections.isOpen("versus")}
        onOpenChange={(open) => sections.setOpen("versus", open)}
        flush
      >
        <VersusTable store={store} />
      </SheetSection>
    </>
  )
}