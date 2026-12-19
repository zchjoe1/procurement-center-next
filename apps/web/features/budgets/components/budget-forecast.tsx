import { useId, useState, type ReactNode } from "react"
import { Alert, AlertAction, AlertDescription } from "@/components/reui/alert"
import { cn } from "cn"
import {
  Area,
  CartesianGrid,
  Line as ChartLine,
  ComposedChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts"

import { Button } from "@/components/ui/button"
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { budgetOf, forecastOf, spendOf } from "./budget-math"
import { addDays, aheadOf, forecastEndOf, fridayOf } from "./burn-math"
import { TODAY, type Line } from "./data"
import { formatK, formatMoney, formatShort } from "./format"
import { UI_ICONS } from "./icons"
import { CAP_BOX, StartTick, TipRow } from "./value-faces"

interface Point {
  /** The Friday that closes the week. */
  week: string
  /** The budget gone out at the plan's even pace. */
  planned: number
  /** Billed to date; null once the week is ahead. */
  actual: number | null
  /** Billed plus still to bill; null before this week. */
  forecast: number | null
}

const config = {
  planned: { label: "Planned" },
  actual: { label: "Actual" },
  forecast: { label: "Forecast" },
} satisfies ChartConfig

const PLANNED = "var(--color-violet-500)"
const ACTUAL = "var(--color-emerald-500)"
const FORECAST = "var(--color-red-500)"

const THIS_WEEK = fridayOf(TODAY)

/** The weeks around today the short range keeps. */
const RANGE_WEEKS = 13

/** Four round steps reach the top; past $1k they stay whole thousands. */
const STEPS = [100, 200, 250, 1000, 2000, 3000, 4000, 5000, 10000, 15000, 20000]

/** A week reads by its Monday. */
const weekLabel = (week: string) => formatShort(addDays(week, -4))

function pointsOf(line: Line): Point[] {
  const budget = budgetOf(line)
  const spent = spendOf(line)
  const ahead = aheadOf(line)
  const first = fridayOf(line.start)
  const planEnd = fridayOf(line.end)
  const last = [planEnd, fridayOf(forecastEndOf(line))]
    .concat([...spent, ...ahead].map((entry) => fridayOf(entry.day)))
    .sort()
    .at(-1)!
  let planWeeks = 0
  for (let week = first; week <= planEnd; week = addDays(week, 7))
    planWeeks += 1
  const inWeek = (entries: typeof spent, week: string) =>
    entries
      .filter((entry) => fridayOf(entry.day) === week)
      .reduce((sum, entry) => sum + entry.amount, 0)

  const points: Point[] = []
  let planned = 0
  let actual = 0
  let forecast = 0
  for (let week = first; week <= last; week = addDays(week, 7)) {
    if (week <= planEnd)
      planned = Math.min(budget, planned + budget / planWeeks)
    actual += inWeek(spent, week)
    if (week <= THIS_WEEK) forecast = actual
    else forecast += inWeek(ahead, week)
    points.push({
      week,
      planned,
      actual: week <= THIS_WEEK ? actual : null,
      // The forecast picks up where the billing stands this week.
      forecast: week >= THIS_WEEK ? forecast : null,
    })
  }
  return points
}

function Tip({ active, payload }: { active?: boolean; payload?: unknown[] }) {
  const point = (payload?.[0] as { payload?: Point } | undefined)?.payload
  if (!active || !point) return null
  return (
    <span className="flex min-w-44 flex-col items-stretch gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs text-background">
      <span className="font-medium">{`Week of ${weekLabel(point.week)}`}</span>
      <TipRow
        dot="bg-violet-400"
        label="Planned"
        value={formatMoney(point.planned)}
      />
      {point.actual !== null ? (
        <TipRow
          dot="bg-emerald-400"
          label="Actual"
          value={formatMoney(point.actual)}
        />
      ) : null}
      {point.forecast !== null ? (
        <TipRow
          dot="bg-red-400"
          label="Forecast"
          value={formatMoney(point.forecast)}
        />
      ) : null}
    </span>
  )
}

function Key({ mark, children }: { mark: ReactNode; children: string }) {
  return (
    <span className="flex items-center gap-1.5">
      {mark}
      <span className={CAP_BOX}>{children}</span>
    </span>
  )
}

export function BudgetForecast({
  line,
  onDecide,
}: {
  line: Line
  /** Opens the Decision tab. */
  onDecide: () => void
}) {
  const [range, setRange] = useState<"all" | "near">("all")
  const id = useId().replace(/:/g, "")
  const budget = budgetOf(line)
  const gap = forecastOf(line) - budget

  const all = pointsOf(line)
  const long = all.length > RANGE_WEEKS
  // Six weeks either side of this one, kept inside the line's run.
  const at = all.findIndex((point) => point.week >= THIS_WEEK)
  const from = Math.max(
    0,
    Math.min((at === -1 ? all.length : at) - 6, all.length - RANGE_WEEKS)
  )
  const points =
    long && range === "near" ? all.slice(from, from + RANGE_WEEKS) : all

  const top = Math.max(
    budget,
    ...points.map((point) =>
      Math.max(point.planned, point.actual ?? 0, point.forecast ?? 0)
    )
  )
  const step = STEPS.find((item) => item * 4 >= top) ?? STEPS.at(-1)!
  const hasActual = points.some((point) => point.actual !== null)
  const hasForecast = points.some((point) => point.forecast !== null)
  const today = points.some((point) => point.week === THIS_WEEK)
  const dot = (color: string) => ({ r: 2.5, fill: color, strokeWidth: 0 })
  const fill = (name: string) => `url(#${id}-${name})`

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Key mark={<span className="size-2 rounded-full bg-violet-500" />}>
            Planned
          </Key>
          {hasActual ? (
            <Key mark={<span className="size-2 rounded-full bg-emerald-500" />}>
              Actual
            </Key>
          ) : null}
          {hasForecast ? (
            <Key
              mark={
                <span className="w-4 border-t-[1.5px] border-dashed border-red-500" />
              }
            >
              Forecast
            </Key>
          ) : null}
          <Key
            mark={
              <span className="w-4 border-t-[1.5px] border-dashed border-muted-foreground" />
            }
          >
            Budget limit
          </Key>
        </div>
        {long ? (
          <ToggleGroup
            multiple={false}
            value={[range]}
            onValueChange={(value: string[]) => {
              if (value[0] === "all" || value[0] === "near") setRange(value[0])
            }}
            variant="outline"
            aria-label="Chart range"
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="near">3M</ToggleGroupItem>
          </ToggleGroup>
        ) : null}
      </div>

      <ChartContainer
        config={config}
        initialDimension={{ width: 480, height: 208 }}
        className="aspect-auto h-52 w-full [&_.recharts-surface]:overflow-visible"
        role="img"
        aria-label={`${line.name}: planned, actual and forecast to date against a ${formatMoney(budget)} budget`}
      >
        <ComposedChart
          data={points}
          margin={{ top: 4.5, right: 0, bottom: 0, left: 0 }}
        >
          <defs>
            {[
              ["planned", PLANNED],
              ["actual", ACTUAL],
            ].map(([name, color]) => (
              <linearGradient
                key={name}
                id={`${id}-${name}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor={color} stopOpacity={0.2} />
                <stop offset="100%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="week"
            tickFormatter={(week) => weekLabel(String(week))}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis
            tick={(props: object) => <StartTick {...props} format={formatK} />}
            tickLine={false}
            axisLine={false}
            width={44}
            domain={[0, step * 4]}
            ticks={[0, step, step * 2, step * 3, step * 4]}
            interval={0}
          />
          <ReferenceLine
            y={budget}
            stroke="var(--color-muted-foreground)"
            strokeDasharray="4 4"
            strokeOpacity={0.6}
          />
          {today ? (
            <ReferenceLine
              x={THIS_WEEK}
              stroke={PLANNED}
              strokeDasharray="3 3"
              strokeOpacity={0.6}
            />
          ) : null}
          <ChartTooltip
            cursor={false}
            isAnimationActive={false}
            content={<Tip />}
          />
          <Area
            dataKey="planned"
            type="linear"
            stroke={PLANNED}
            strokeWidth={1.5}
            fill={fill("planned")}
            dot={dot(PLANNED)}
            activeDot={{ r: 4, fill: PLANNED, strokeWidth: 0 }}
            isAnimationActive={false}
          />
          {hasActual ? (
            <Area
              dataKey="actual"
              type="linear"
              stroke={ACTUAL}
              strokeWidth={1.5}
              fill={fill("actual")}
              dot={dot(ACTUAL)}
              activeDot={{ r: 4, fill: ACTUAL, strokeWidth: 0 }}
              isAnimationActive={false}
            />
          ) : null}
          {hasForecast ? (
            <ChartLine
              dataKey="forecast"
              type="linear"
              stroke={FORECAST}
              strokeWidth={1.5}
              strokeDasharray="5 5"
              dot={false}
              activeDot={{ r: 4, fill: FORECAST, strokeWidth: 0 }}
              isAnimationActive={false}
            />
          ) : null}
        </ComposedChart>
      </ChartContainer>

      {gap !== 0 ? (
        <Alert variant={gap > 0 ? "destructive" : "success"}>
          {gap > 0 ? UI_ICONS.warning : UI_ICONS.check}
          <AlertDescription className="block text-foreground">
            <span
              className={cn(
                "font-medium",
                gap > 0 ? "text-destructive" : "text-success-foreground"
              )}
            >
              {`Forecast is ${formatMoney(gap)} ${gap > 0 ? "over" : "under"} budget.`}
            </span>{" "}
            {gap > 0
              ? "Cover it from contingency or adjust what is left."
              : "Release it back to contingency."}
          </AlertDescription>
          <AlertAction>
            <Button variant="outline" size="sm" onClick={onDecide}>
              Decide
              {UI_ICONS.chevron}
            </Button>
          </AlertAction>
        </Alert>
      ) : null}
    </div>
  )
}
