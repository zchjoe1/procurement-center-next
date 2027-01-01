import { useId, useState, type ReactNode } from "react"
import { Frame, FrameHeader, FramePanel } from "@/components/reui/frame"
import { cn } from "cn"
import {
  Bar,
  CartesianGrid,
  Line as ChartLine,
  ComposedChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts"

import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart"
import { Button } from "@/components/ui/button"

import { spendOf, type SpendEntry } from "./budget-math"
import { addDays, aheadOf, fridayOf } from "./burn-math"
import { TODAY, WORKSTREAMS, type Line } from "./data"
import { formatCount, formatK, formatMoney, formatShort } from "./format"
import { CAP_BOX, StartTick, TipRow } from "./value-faces"

type Measure = "spend" | "hours"

interface Point {
  /** The Friday that closes the week. */
  key: string
  billed: number
  /** Still to bill once the week is ahead. */
  ahead: number
  /** The open line's part; null outside the stretch it runs. */
  line: number | null
}

const config = {
  billed: { label: "实际" },
  ahead: { label: "预测" },
  line: { label: "本明细" },
} satisfies ChartConfig

/** Past this many weeks the blocks turn thin, so a long workstream shows
 *  the weeks around today. */
const MAX_WEEKS = 16

const THIS_WEEK = fridayOf(TODAY)

const formatOf = (measure: Measure) => (value: number) =>
  measure === "spend"
    ? formatMoney(value)
    : `${formatCount(Math.round(value))} h`

/** Four round steps reach the tallest block; money steps stay whole
 *  thousands once past $1k, so "$k" ticks never round. */
const STEPS: Record<Measure, number[]> = {
  spend: [50, 100, 200, 250, 1000, 2000, 3000, 4000, 5000, 10000, 20000],
  hours: [1, 2, 5, 10, 15, 20, 25, 50, 100, 200],
}

/** A week reads by its Monday. */
const weekLabel = (key: string) => formatShort(addDays(key, -4))

function pointsOf(lines: Line[], open: Line, measure: Measure): Point[] {
  const amountOf = (line: Line, entry: SpendEntry) =>
    measure === "spend"
      ? entry.amount
      : entry.kind === "hours"
        ? entry.amount / line.plan.rate
        : 0
  const dated = lines.flatMap((line) =>
    [
      ...spendOf(line).map((entry) => ({ entry, ahead: false })),
      ...aheadOf(line).map((entry) => ({ entry, ahead: true })),
    ].map(({ entry, ahead }) => ({
      line,
      ahead,
      key: fridayOf(entry.day),
      amount: amountOf(line, entry),
    }))
  )
  if (dated.length === 0) return []
  const keys = dated.map((item) => item.key).sort()
  const mine = dated
    .filter((item) => item.line.id === open.id && item.amount > 0)
    .map((item) => item.key)
    .sort()
  const sum = (items: typeof dated) =>
    items.reduce((total, item) => total + item.amount, 0)

  const points: Point[] = []
  for (let key = keys[0]; key <= keys[keys.length - 1]; key = addDays(key, 7)) {
    const inKey = dated.filter((item) => item.key === key)
    const runs = mine.length > 0 && key >= mine[0] && key <= mine.at(-1)!
    points.push({
      key,
      billed: sum(inKey.filter((item) => !item.ahead)),
      ahead: sum(inKey.filter((item) => item.ahead)),
      line: runs ? sum(inKey.filter((item) => item.line.id === open.id)) : null,
    })
  }
  return points
}

/** The pace so far: full weeks billed, this one still running. */
function paceOf(weeks: Point[]) {
  const past = weeks.filter((point) => point.key < THIS_WEEK)
  const billed = past.reduce((total, point) => total + point.billed, 0)
  return past.length === 0 || billed === 0 ? null : billed / past.length
}

/** A flat top on a fading wash, solid for billed, light for forecast. */
function StepBlock(props: {
  x?: number
  y?: number
  width?: number
  height?: number
  fill: string
  strokeOpacity: number
}) {
  const { x = 0, y = 0, width = 0, height = 0, fill, strokeOpacity } = props
  if (height <= 0) return <g />
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={`url(#${fill})`} />
      <line
        x1={x}
        x2={x + width}
        y1={y}
        y2={y}
        stroke="var(--color-info)"
        strokeOpacity={strokeOpacity}
        strokeWidth={2}
      />
    </g>
  )
}

function Tip({
  active,
  payload,
  workstream,
  format,
}: {
  active?: boolean
  payload?: unknown[]
  workstream: string
  format: (value: number) => string
}) {
  const point = (payload?.[0] as { payload?: Point } | undefined)?.payload
  if (!active || !point) return null
  return (
    <span className="flex min-w-48 flex-col items-stretch gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs text-background">
      <span className="font-medium">{`${weekLabel(point.key)} 当周`}</span>
      {point.billed > 0 || point.ahead === 0 ? (
        <TipRow
          dot="bg-info"
          label={`${workstream}实际`}
          value={format(point.billed)}
        />
      ) : null}
      {point.ahead > 0 ? (
        <TipRow
          dot="bg-info/40"
          label={`${workstream}预测`}
          value={format(point.ahead)}
        />
      ) : null}
      {point.line !== null ? (
        <TipRow
          dot="bg-current opacity-60"
          label="本明细"
          value={format(point.line)}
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

export function WeeklySpend({ line, lines }: { line: Line; lines: Line[] }) {
  const [picked, setPicked] = useState<Measure>("spend")
  const id = useId().replace(/:/g, "")
  const fills = { billed: `${id}-billed`, ahead: `${id}-ahead` }
  const workstream = WORKSTREAMS[line.workstream].label

  const weekly: Record<Measure, Point[]> = {
    spend: pointsOf(lines, line, "spend"),
    hours: pointsOf(lines, line, "hours"),
  }
  const hasHours = weekly.hours.some((point) => point.billed + point.ahead > 0)
  const measure: Measure = picked === "hours" && hasHours ? "hours" : "spend"
  // Seven weeks back and eight ahead of this one, kept inside the range.
  const all = weekly[measure]
  const at = all.findIndex((point) => point.key >= THIS_WEEK)
  const from = Math.max(
    0,
    Math.min((at === -1 ? all.length : at) - 7, all.length - MAX_WEEKS)
  )
  const shown = all.slice(from, from + MAX_WEEKS)
  // Empty weeks at either edge only shrink the blocks; gaps inside stay.
  const filled = (point: Point) => point.billed + point.ahead > 0
  const first = Math.max(0, shown.findIndex(filled))
  let last = shown.length - 1
  while (last > first && !filled(shown[last])) last -= 1
  const points = shown.slice(first, last + 1)
  const format = formatOf(measure)
  const top = Math.max(1, ...points.map((point) => point.billed + point.ahead))
  const step =
    STEPS[measure].find((item) => item * 4 >= top) ?? STEPS[measure].at(-1)!
  // A key only for what the chart draws.
  const billed = points.some((point) => point.billed > 0)
  const ahead = points.some((point) => point.ahead > 0)
  const linePoints = points.filter((point) => point.line !== null).length
  const showsLine = linePoints > 0
  const today = points.some((point) => point.key === THIS_WEEK)

  const tiles: { value: Measure; label: string; pace: number | null }[] = [
    {
      value: "spend",
      label: `${workstream}支出`,
      pace: paceOf(weekly.spend),
    },
    ...(hasHours
      ? [
          {
            value: "hours" as const,
            label: `${workstream}工时`,
            pace: paceOf(weekly.hours),
          },
        ]
      : []),
  ]

  return (
    <Frame dense spacing="default" className="min-w-0">
      {/* The band's own vertical inset on every side, so the active tile
          sits square in it. */}
      <FrameHeader className="px-0">
        <div
          role="group"
          aria-label="图表指标"
          className={cn(
            "grid gap-(--frame-panel-header-py) px-(--frame-panel-header-py)",
            tiles.length > 1 && "grid-cols-2"
          )}
        >
          {tiles.map((tile) => {
            const active = tile.value === measure
            return (
              <Button
                key={tile.value}
                variant="ghost"
                type="button"
                aria-pressed={active}
                onClick={() => setPicked(tile.value)}
                className={cn(
                  "flex h-auto min-w-0 shrink flex-col items-start justify-start gap-2.5 rounded-(--frame-panel-radius) bg-transparent px-3 py-3 text-start font-normal whitespace-normal transition-colors outline-none hover:bg-transparent focus-visible:ring-[3px] focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-0",
                  active
                    ? "border-(--frame-panel-border-color) bg-(--frame-panel-bg)"
                    : "border-transparent hover:bg-muted/40"
                )}
              >
                <span className={cn("text-xs text-muted-foreground", CAP_BOX)}>
                  {tile.label}
                </span>
                {/* A pace is a figure, at the page's 24px; with none yet the
                    slot says so in words, at the body's 14px, where at 24px
                    "Not Started" took two lines on a phone. */}
                <span
                  className={cn(
                    tile.pace === null
                      ? "text-sm font-medium text-muted-foreground"
                      : "text-2xl font-semibold tracking-tight tabular-nums",
                    CAP_BOX
                  )}
                >
                  {tile.pace === null
                    ? "未开始"
                    : formatOf(tile.value)(tile.pace)}
                  {tile.pace === null ? null : (
                    // One unit: on a phone it goes under the 24px figure
                    // whole, not split across two lines.
                    <span className="ms-1 text-xs font-normal whitespace-nowrap text-muted-foreground">
                      / 周
                    </span>
                  )}
                </span>
              </Button>
            )
          })}
        </div>
      </FrameHeader>
      <FramePanel className="flex flex-col gap-3">
        <ChartContainer
          config={config}
          initialDimension={{ width: 480, height: 208 }}
          className="aspect-auto h-52 w-full [&_.recharts-surface]:overflow-visible"
          role="img"
          aria-label={`${workstream}${measure === "spend" ? "支出" : "工时"}按周分布${billed ? "，截至目前实际" : ""}${ahead ? "，后续预测" : ""}${showsLine ? `，${line.name} 虚线` : ""}`}
        >
          <ComposedChart
            data={points}
            barCategoryGap={2}
            margin={{ top: 4.5, right: 0, bottom: 0, left: 0 }}
          >
            <defs>
              {[
                [fills.billed, 0.24],
                [fills.ahead, 0.1],
              ].map(([fill, opacity]) => (
                <linearGradient
                  key={fill}
                  id={String(fill)}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor="var(--color-info)"
                    stopOpacity={Number(opacity)}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--color-info)"
                    stopOpacity={0.02}
                  />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="key"
              tickFormatter={(key) => weekLabel(String(key))}
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              interval="preserveStartEnd"
              minTickGap={24}
            />
            <YAxis
              tick={(props: object) => (
                <StartTick
                  {...props}
                  format={(value) =>
                    measure === "spend"
                      ? formatK(value)
                      : `${formatCount(value)} h`
                  }
                />
              )}
              tickLine={false}
              axisLine={false}
              width={44}
              domain={[0, step * 4]}
              ticks={[0, step, step * 2, step * 3, step * 4]}
              interval={0}
            />
            <ChartTooltip
              cursor={false}
              isAnimationActive={false}
              content={<Tip workstream={workstream} format={format} />}
            />
            <Bar
              dataKey="billed"
              stackId="spend"
              isAnimationActive={false}
              shape={(props: object) => (
                <StepBlock {...props} fill={fills.billed} strokeOpacity={1} />
              )}
            />
            <Bar
              dataKey="ahead"
              stackId="spend"
              isAnimationActive={false}
              shape={(props: object) => (
                <StepBlock {...props} fill={fills.ahead} strokeOpacity={0.4} />
              )}
            />
            {today ? (
              <ReferenceLine
                x={THIS_WEEK}
                stroke="var(--color-foreground)"
                strokeOpacity={0.3}
              />
            ) : null}
            {showsLine ? (
              <ChartLine
                dataKey="line"
                type="linear"
                stroke="var(--color-foreground)"
                strokeWidth={1.5}
                strokeDasharray="5 5"
                // One week alone draws no segment, so it shows as a dot.
                dot={
                  linePoints === 1
                    ? { r: 3, fill: "var(--color-foreground)", strokeWidth: 0 }
                    : false
                }
                activeDot={{
                  r: 4,
                  fill: "var(--color-foreground)",
                  stroke: "var(--color-background)",
                  strokeWidth: 2,
                }}
                isAnimationActive={false}
              />
            ) : null}
          </ComposedChart>
        </ChartContainer>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          {billed ? (
            <Key mark={<span className="size-2.5 rounded-full bg-info" />}>
              实际
            </Key>
          ) : null}
          {ahead ? (
            <Key mark={<span className="size-2.5 rounded-full bg-info/40" />}>
              预测
            </Key>
          ) : null}
          {showsLine ? (
            <Key
              mark={
                <span className="w-4 border-t-[1.5px] border-dashed border-foreground" />
              }
            >
              本明细
            </Key>
          ) : null}
          {today ? (
            <Key mark={<span className="h-3 w-px bg-foreground/30" />}>
              本周
            </Key>
          ) : null}
        </div>
      </FramePanel>
    </Frame>
  )
}
