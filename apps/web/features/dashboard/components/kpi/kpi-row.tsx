// The dashboard's four headline figures, from ReUI solution-bookings-4's KPI
// row: each tile a figure with its move, a chart of the months around it, and
// two facts in its footer. The tiles, charts and menus are the block's; the
// figures are Margin's months.
import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts"

import { Button } from "@/components/ui/button"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"

import {
  CHART_WINDOWS,
  monthSeries,
  runwayOf,
  type ChartWindow,
  type MonthFigures,
} from "./data"
import { useFrozenDemo } from "./demo-state"
import type { HomeKpiTrendPayload } from "@/lib/home-kpi-trend"
import type { HomeKpiPayload } from "./home-kpi-types"
import {
  formatCompactMoney,
  formatItems,
  formatKpiLongMonth,
  formatKpiMonth,
  formatMillions,
  formatMoney,
  formatMonths,
  formatPercent,
  formatSigned,
  formatTons,
  formatTons1,
  formatWan,
} from "./format"
import { GLYPH, UI_ICONS } from "./icons"
import { CAP_BOX, CAP_TRUNCATE } from "./value-faces"

type TileState = "ready" | "loading" | "empty" | "unavailable"

type TileKey = "revenue" | "margin" | "runway" | "collections"

/** What the delta reads against: the month before, or the same month a year back. */
type Compare = "month" | "year"

interface TileView {
  compare: Compare
  window: ChartWindow
}

const DEFAULT_VIEW: TileView = { compare: "month", window: 14 }

/** One shared rhythm: every series eases into new data over 400ms. */
const SERIES_MOTION = {
  animationDuration: 400,
  animationEasing: "ease-out",
} as const

interface TileSpec {
  key: TileKey
  label: string
  icon: ReactNode
  chart: "area" | "bar"
  /**
   * Each tile wears the hue its figure would on a report: revenue is green,
   * margin in ink, runway amber, collections blue.
   */
  color: string
  /** The same hue as a class, for the tooltip's key dot. */
  dotClass: string
  /** 迷你图继续读模板示例月序列；主读数走 displayFormat。 */
  read: (month: MonthFigures) => number
  format: (value: number) => string
  /** 四卡主读数的业务格式：吨 / 项 / 万元。 */
  displayFormat: (value: number) => string
  formatDelta: (abs: number) => string
  /** 需补货、接近安全是风险指标，上涨才是坏事。 */
  higherIsBetter: boolean
  /**
   * The plot's scale. The block's figures swing across a scale from zero;
   * Margin's monthly ones move a few points, so each tile's scale is set
   * around its figures to read the same.
   */
  domain: [number | "auto", number | "auto"]
  /** The facts under the figure in the tooltip, read off the same month. */
  details: (month: MonthFigures) => Fact[]
}

const TILE_SPECS: TileSpec[] = [
  {
    key: "revenue",
    label: "原材料现存量 (吨)",
    icon: UI_ICONS.revenue,
    chart: "area",
    color: "var(--color-success)",
    dotClass: "bg-success",
    read: (month) => month.netRevenue,
    format: formatMoney,
    displayFormat: formatTons,
    formatDelta: formatTons,
    higherIsBetter: true,
    domain: [60000, 140000],
    details: (month) => [
      { label: "示例计划", value: formatMoney(month.plan) },
      { label: "示例毛利", value: formatMoney(month.grossProfit) },
    ],
  },
  {
    key: "margin",
    label: "需补货",
    icon: UI_ICONS.margin,
    chart: "area",
    color: "var(--color-primary)",
    dotClass: "bg-primary",
    read: (month) => month.grossMargin,
    format: formatPercent,
    displayFormat: formatItems,
    formatDelta: formatItems,
    higherIsBetter: false,
    domain: [55, 75],
    details: (month) => [
      { label: "示例毛利", value: formatMoney(month.grossProfit) },
      { label: "示例目标", value: formatPercent(month.marginTarget) },
    ],
  },
  {
    key: "runway",
    label: "接近安全",
    icon: UI_ICONS.runway,
    chart: "bar",
    color: "var(--color-warning)",
    dotClass: "bg-warning",
    read: runwayOf,
    format: formatMonths,
    displayFormat: formatItems,
    formatDelta: formatItems,
    higherIsBetter: false,
    // Cash and burn are the Cash Flow page's, so runway holds near 18; the
    // scale keeps the bars at 3 to 21px, May 2027 the shortest, this month
    // the tallest.
    domain: [15.7, 19.2],
    details: (month) => [
      { label: "示例现金", value: formatMillions(month.cash) },
      { label: "示例消耗", value: formatCompactMoney(month.burn) },
    ],
  },
  {
    key: "collections",
    label: "最新月采购额",
    icon: UI_ICONS.collections,
    chart: "bar",
    color: "var(--color-info)",
    dotClass: "bg-info",
    read: (month) => month.onTime,
    format: formatPercent,
    displayFormat: formatWan,
    formatDelta: formatPercent,
    higherIsBetter: true,
    domain: [79, 91],
    details: (month) => [
      { label: "示例逾期", value: formatCompactMoney(month.pastDue) },
      { label: "示例账期", value: `${month.dso} 天` },
    ],
  },
]

interface Fact {
  label: string
  value: string
}

interface TileFacts {
  meta: string
  facts: [Fact, Fact]
}

function DeltaBadge({
  spec,
  delta,
  caption,
}: {
  spec: TileSpec
  delta: number
  caption?: string
}) {
  // 风险指标没有可靠的历史差值时，显示业务摘要而不是伪造一个增减箭头。
  if (caption) return <Badge variant="outline">{caption}</Badge>
  if (delta === 0) return <Badge variant="outline">持平</Badge>

  const up = delta > 0
  const good = up === spec.higherIsBetter
  return (
    <Badge variant={good ? "success-light" : "warning-light"}>
      <span className={cn(GLYPH, "[&_svg]:size-3")}>
        {up ? UI_ICONS.up : UI_ICONS.down}
      </span>
      <span className={cn(CAP_BOX, "tabular-nums")}>
        {formatSigned(delta, spec.formatDelta)}
      </span>
    </Badge>
  )
}

/** The menu on every tile's band: what the delta compares to, how far the chart reaches. */
function TileMenu({
  spec,
  view,
  onViewChange,
}: {
  spec: TileSpec
  view: TileView
  onViewChange: (view: TileView) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={`${spec.label}选项`}
          />
        }
      >
        {UI_ICONS.more}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>对比口径</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={view.compare}
            onValueChange={(value) => {
              if (value === "month" || value === "year")
                onViewChange({ ...view, compare: value })
            }}
          >
            <DropdownMenuRadioItem value="month" closeOnClick>
              {UI_ICONS.history}
              较上月
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="year" closeOnClick>
              {UI_ICONS.calendar}
              较去年同期
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>图表范围</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={String(view.window)}
            onValueChange={(value) => {
              if (value === "7" || value === "14")
                onViewChange({ ...view, window: Number(value) as ChartWindow })
            }}
          >
            <DropdownMenuRadioItem value="7" closeOnClick>
              {UI_ICONS.months}近 7 个月
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="14" closeOnClick>
              {UI_ICONS.months}近 14 个月
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The first and last labels anchor inward, so the edge dates never clip. */
function EdgeTick({
  x,
  y,
  payload,
  index,
  visibleTicksCount,
  currentDay,
}: {
  x?: number
  y?: number
  payload?: { value: string }
  index?: number
  visibleTicksCount?: number
  currentDay?: string
}) {
  const value = payload?.value ?? ""
  const anchor =
    index === 0
      ? "start"
      : index === (visibleTicksCount ?? 0) - 1
        ? "end"
        : "middle"
  return (
    <text
      x={x}
      y={y}
      dy="0.71em"
      textAnchor={anchor}
      className="fill-muted-foreground text-xs"
    >
      {value === currentDay ? "本月" : value}
    </text>
  )
}

type Phase = "actual" | "current" | "ahead"

const PHASE_LABEL: Record<Phase, string> = {
  actual: "实际",
  current: "本月",
  ahead: "计划",
}

interface ChartPoint {
  day: string
  label: string
  phase: Phase
  value: number
  /** Months up to this one: what happened. */
  actual: number | null
  /** This month onward: what the plan holds. */
  ahead: number | null
  /** demo 路径的月份底稿；真数据路径为 null，读数改由下列字段自带。 */
  month: MonthFigures | null
  /** The month before, for the change the tooltip reads out. */
  previous: MonthFigures | null
  /** 真数据路径专用的读数、脚注与来源；demo 路径全部不设，行为不变。 */
  format?: (value: number) => string
  formatDelta?: (value: number) => string
  details?: Fact[]
  change?: number | null
  sourceLabel?: string
}

/** The tooltip's body: the figure, the facts behind it, and its move on the month before. */
function PointReadout({ spec, point }: { spec: TileSpec; point: ChartPoint }) {
  const change =
    point.month && point.previous
      ? Math.round((spec.read(point.month) - spec.read(point.previous)) * 10) / 10
      : (point.change ?? null)
  const format = point.format ?? spec.format
  const formatDelta = point.formatDelta ?? spec.formatDelta
  const details = point.details ?? (point.month ? spec.details(point.month) : [])
  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cn("size-2 shrink-0 rounded-full", spec.dotClass)}
        />
        <span className="me-auto text-muted-foreground">{spec.label}</span>
        <span className="font-medium text-foreground tabular-nums">
          {format(point.value)}
        </span>
      </div>
      {details.map((fact) => (
        <div key={fact.label} className="flex items-center gap-2 ps-4">
          <span className="me-auto text-muted-foreground">{fact.label}</span>
          <span className="text-foreground tabular-nums">{fact.value}</span>
        </div>
      ))}
      {change !== null ? (
        <div className="flex items-center gap-2 ps-4">
          <span className="me-auto text-muted-foreground">较上期</span>
          <span
            className={cn(
              "tabular-nums",
              change === 0
                ? "text-foreground"
                : change > 0 === spec.higherIsBetter
                  ? "text-success-foreground dark:text-success"
                  : "text-warning-foreground dark:text-warning"
            )}
          >
            {change === 0 ? "持平" : formatSigned(change, formatDelta)}
          </span>
        </div>
      ) : null}
      <div className="ps-4 text-xs text-muted-foreground">
        {point.sourceLabel ?? "示例走势"}
      </div>
    </div>
  )
}

/** One chart height for every tile: the axis plus a plot that reads at a glance. */
const CHART_BOX =
  "aspect-auto h-16 w-full @min-[64rem]/board:@max-[71.2rem]/board:h-12"

/** Context months in soft tints, this month in the full hue. */
const PHASE_OPACITY: Record<Phase, number> = {
  actual: 0.28,
  current: 1,
  ahead: 0.5,
}

/* ── 真数据路径 ──────────────────────────────────────────────────────────
 * 只准备趋势图要吃的点，绘图组件与所有视觉样式原样接收。
 * trendData 未传时下面每个函数都不调用，demo 路径逐字不变。
 */

/** 真数据点的序列与它自己的纵轴域（轴隐藏，只为让真趋势看得见）。 */
interface TrendFeed {
  points: ChartPoint[]
  domain: [number | "auto", number | "auto"]
}

/** 真快照升序取最近 N 点；不插值、不补零、不造计划段。 */
function recentOf<T>(
  items: readonly T[],
  key: (item: T) => string,
  count: number
): T[] {
  return [...items].sort((a, b) => key(a).localeCompare(key(b))).slice(-count)
}

/** demo 的 spec.domain 常量不动；真数据按实际点算域，否则吨/万元落不到画面上。 */
function realDomain(
  values: number[],
  fallback: TrendFeed["domain"]
): TrendFeed["domain"] {
  if (!values.length) return fallback
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pad = Math.max((max - min) * 0.15, 1)
  const lo = Math.floor(min - pad)
  const hi = Math.ceil(max + pad)
  return hi > lo ? [lo, hi] : fallback
}

/** 原材料现存量：105 天真实日快照取最近 N 天，单位吨。 */
function stockTrend(
  spec: TileSpec,
  data: HomeKpiTrendPayload,
  count: number
): TrendFeed {
  const items = recentOf(data.stockDaily, (item) => item.date, count)
  return {
    domain: realDomain(
      items.map((item) => item.tons),
      spec.domain
    ),
    points: items.map((item, index) => {
      const previous = items[index - 1]?.tons ?? null
      return {
        day: item.date.slice(5), // 2026-11-25 → 11-25
        label: item.date,
        phase: "actual" as Phase,
        value: item.tons,
        actual: item.tons,
        ahead: null, // 真快照没有计划段，不画假的虚线
        month: null,
        previous: null,
        format: formatTons,
        formatDelta: formatTons,
        details: [{ label: "快照日期", value: item.date }],
        change:
          previous === null
            ? null
            : Math.round((item.tons - previous) * 10) / 10,
        sourceLabel: "真实日快照",
      }
    }),
  }
}

/** 最新月采购额：135 月真发票取最近 N 月，单位万元。 */
function purchaseTrend(
  spec: TileSpec,
  data: HomeKpiTrendPayload,
  count: number
): TrendFeed {
  const items = recentOf(data.purchaseMonthly, (item) => item.ym, count)
  return {
    domain: realDomain(
      items.map((item) => item.wan),
      spec.domain
    ),
    points: items.map((item, index) => {
      const [rawYear, rawMonth] = item.ym.split("-")
      const year = Number(rawYear)
      const month = Number(rawMonth)
      const date =
        Number.isInteger(year) && month >= 1 && month <= 12
          ? new Date(year, month - 1, 1)
          : null
      const previous = items[index - 1]?.wan ?? null
      return {
        day: date ? formatKpiMonth(date) : item.ym,
        label: date ? formatKpiLongMonth(date) : item.ym,
        phase: "actual" as Phase,
        value: item.wan,
        actual: item.wan,
        ahead: null,
        month: null,
        previous: null,
        format: formatWan,
        formatDelta: formatWan,
        details: [{ label: "统计月份", value: item.ym }],
        change:
          previous === null
            ? null
            : Math.round((item.wan - previous) * 10) / 10,
        sourceLabel: "真实发票月合计",
      }
    }),
  }
}

/**
 * 需补货缺口合计 / 接近安全项数：coverage_snapshot scope=item 每日攒的物料级真快照。
 * ⛔ 点数不足 2 时前端不画趋势（调用方回退 currentValueTrend），因为一个点画不成线。
 * 与 stockTrend 同构：不插值、不补零、按最近 N 点，视觉 JSX 一字未动。
 */
function alertTrend(
  spec: TileSpec,
  data: HomeKpiTrendPayload,
  key: "gapDaily" | "warnDaily",
  count: number
): TrendFeed | null {
  // 先把两种契约归一化成 {date, value}，避免 union 数组的泛型推断歧义。
  const source: { date: string; value: number }[] =
    key === "gapDaily"
      ? data.gapDaily.map((row) => ({ date: row.date, value: row.tons }))
      : data.warnDaily.map((row) => ({ date: row.date, value: row.count }))
  const items = recentOf(source, (item) => item.date, count)
  if (items.length < 2) return null // 单点不成线，回退当前值水平线
  const values = items.map((item) => item.value)
  return {
    domain: realDomain(values, spec.domain),
    points: items.map((item, index) => {
      const value = item.value
      const previous = values[index - 1] ?? null
      return {
        day: item.date.slice(5),
        label: item.date,
        phase: "actual" as Phase,
        value,
        actual: value,
        ahead: null,
        month: null,
        previous: null,
        format: key === "gapDaily" ? formatTons1 : spec.displayFormat,
        formatDelta: key === "gapDaily" ? formatTons1 : spec.formatDelta,
        details: [{ label: "快照日期", value: item.date }],
        change:
          previous === null
            ? null
            : Math.round((value - previous) * 10) / 10,
        sourceLabel: "物料级真快照",
      }
    }),
  }
}

/**
 * 无历史的两卡（需补货 / 接近安全）：画一条「当前真值」水平线补齐视觉，
 * ⛔ 值是真的当前值、不是编造的历史；day 留空，不标假日期。
 * 域围绕当前值取 ±10%，否则单点会让 realDomain 落回 demo 域而贴边。
 */
function currentValueTrend(
  spec: TileSpec,
  count: number,
  current: number,
  sourceLabel: string
): TrendFeed {
  const safe = Number.isFinite(current) ? current : 0
  const pad = Math.max(Math.abs(safe) * 0.1, 1)
  return {
    domain: [Math.floor(safe - pad), Math.ceil(safe + pad)],
    points: Array.from({ length: count }, () => ({
      day: "",
      label: "",
      phase: "actual" as Phase,
      value: safe,
      actual: safe,
      ahead: null,
      month: null,
      previous: null,
      format: spec.displayFormat,
      details: [{ label: "当前值", value: sourceLabel }],
      change: null,
      sourceLabel,
    })),
  }
}

// 手机横滑时手指碰到走势图会弹出固定在图表下方的大 tooltip，盖住/顶动下面的内容。
// 窄屏不渲染 tooltip；桌面保持原样。用外部 store，SSR 快照为 false 避免水合不一致。
const PHONE_QUERY = "(max-width: 767px)"
function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE_QUERY)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}
function useIsPhone() {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false
  )
}

function TileChart({
  spec,
  series,
  currentIndex,
  points: realPoints,
  domain,
}: {
  spec: TileSpec
  series: MonthFigures[]
  currentIndex: number
  /** 真数据点；不传时走原 demo 的 monthSeries 映射。 */
  points?: ChartPoint[] | null
  /** 真数据的纵轴域；不传时沿用 TILE_SPECS 的域。 */
  domain?: TrendFeed["domain"] | null
}) {
  const frozen = useFrozenDemo()
  const isPhone = useIsPhone()
  // "auto" drops the sweep under reduced motion; the frozen demo pins the last frame.
  const motion = {
    ...SERIES_MOTION,
    isAnimationActive: frozen ? false : "auto",
  } as const
  const gradientId = `kpi-${spec.key}-${useId().replace(/[^a-zA-Z0-9]/g, "")}`

  const data = useMemo<ChartPoint[]>(
    () =>
      realPoints ??
      series.map((month, index) => {
        const value = spec.read(month)
        const phase: Phase =
          index < currentIndex
            ? "actual"
            : index === currentIndex
              ? "current"
              : "ahead"
        return {
          day: formatKpiMonth(month.month),
          label: formatKpiLongMonth(month.month),
          phase,
          value,
          actual: index <= currentIndex ? value : null,
          ahead: index >= currentIndex ? value : null,
          month,
          previous: series[index - 1] ?? null,
        }
      }),
    [realPoints, series, spec, currentIndex]
  )

  const currentDay = data[currentIndex]?.day
  // One array per data change. A new one on every render reset the X axis,
  // which handed Recharts new points and replayed the 400ms sweep on each
  // render: a keystroke in the invoice search redrew three sparklines.
  const ticks = useMemo(
    () =>
      [data[0]?.day, currentDay, data[data.length - 1]?.day].filter(
        (tick): tick is string => Boolean(tick)
      ),
    [data, currentDay]
  )

  const config = {
    actual: { label: spec.label, color: spec.color },
    ahead: { label: "Plan", color: spec.color },
    value: { label: spec.label, color: spec.color },
  } satisfies ChartConfig

  const axis = (
    <XAxis
      dataKey="day"
      ticks={ticks}
      interval={0}
      tickLine={false}
      axisLine={false}
      tickMargin={6}
      tick={<EdgeTick currentDay={currentDay} />}
    />
  )

  const tooltip = (
    <ChartTooltip
      isAnimationActive={false}
      // Pinned under the plot, clear of the bars and the headline figure, and
      // lifted over the footer and the page; Recharts still flips it at the edges.
      position={{ y: 0 }}
      wrapperStyle={{
        zIndex: 30,
        ...(isPhone
          ? { top: "auto", bottom: "calc(100% + 8px)" }
          : { top: "calc(100% + 8px)" }),
      }}
      // This month sits in both series; one readout per month.
      payloadUniqBy={() => "month"}
      content={
        <ChartTooltipContent
          // The stock tooltip's tight rows, so five lines stay one compact card.
          className="min-w-48 leading-none"
          labelFormatter={(_, payload) => {
            const point = payload[0]?.payload as ChartPoint | undefined
            return point ? (
              <span className="flex items-center justify-between gap-4">
                <span>{point.label}</span>
                <span className="font-normal text-muted-foreground">
                  {PHASE_LABEL[point.phase]}
                </span>
              </span>
            ) : null
          }}
          formatter={(_value, _name, item) => (
            <PointReadout spec={spec} point={item.payload as ChartPoint} />
          )}
        />
      }
    />
  )

  if (spec.chart === "bar") {
    return (
      <ChartContainer config={config} className={CHART_BOX}>
        <BarChart
          accessibilityLayer
          data={data}
          margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
          barCategoryGap="10%"
        >
          {axis}
          <YAxis
            hide
            domain={domain ?? spec.domain}
            allowDecimals={false}
          />
          {tooltip}
          <Bar dataKey="value" radius={2} {...motion}>
            {data.map((point, index) => (
              <Cell
                // 真数据空柱的 day 全为空串，索引保证 React key 唯一。
                key={`${point.day}-${index}`}
                fill={spec.color}
                // This month is the figure above; the other months are its context.
                fillOpacity={PHASE_OPACITY[point.phase]}
              />
            ))}
          </Bar>
        </BarChart>
      </ChartContainer>
    )
  }

  return (
    <ChartContainer config={config} className={CHART_BOX}>
      <AreaChart
        accessibilityLayer
        data={data}
        margin={{ top: 6, right: 4, bottom: 0, left: 4 }}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={spec.color} stopOpacity={0.22} />
            <stop offset="100%" stopColor={spec.color} stopOpacity={0} />
          </linearGradient>
        </defs>
        {axis}
        <YAxis hide domain={domain ?? spec.domain} />
        {currentDay ? (
          <ReferenceLine
            x={currentDay}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
        ) : null}
        {tooltip}
        <Area
          dataKey="actual"
          type="monotone"
          stroke="var(--color-actual)"
          strokeWidth={2}
          fill={`url(#${gradientId})`}
          dot={false}
          activeDot={{ r: 3, strokeWidth: 2 }}
          {...motion}
        />
        <Area
          dataKey="ahead"
          type="monotone"
          stroke="var(--color-ahead)"
          strokeWidth={2}
          strokeDasharray="4 3"
          strokeOpacity={0.55}
          fill="transparent"
          dot={false}
          activeDot={{ r: 3, strokeWidth: 2 }}
          {...motion}
        />
      </AreaChart>
    </ChartContainer>
  )
}

function KpiTile({
  spec,
  state,
  view,
  onViewChange,
  value,
  delta,
  caption,
  facts,
  series,
  trend,
}: {
  spec: TileSpec
  state: TileState
  view: TileView
  onViewChange: (view: TileView) => void
  value: number
  delta: number
  caption?: string
  facts: TileFacts
  series: MonthFigures[]
  /** 真数据趋势；不传时走原 demo 的月序列。 */
  trend?: TrendFeed | null
}) {
  const ready = state === "ready"
  let body: ReactNode
  if (state === "loading") {
    body = (
      <>
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-16 w-full" />
      </>
    )
  } else if (!ready) {
    body = (
      <>
        <span
          className={cn(
            CAP_BOX,
            "flex h-8 items-center text-sm text-muted-foreground"
          )}
        >
          {state === "empty" ? "No figures yet" : "Not loaded"}
        </span>
        <span className="h-3 text-xs text-muted-foreground">
          {state === "empty"
            ? "Figures appear with the first closed month"
            : "Reload to fetch this month"}
        </span>
        <span aria-hidden="true" className="h-16" />
      </>
    )
  } else {
    body = (
      <>
        <div className="flex h-8 min-w-0 items-center gap-2.5 @min-[64rem]/board:@max-[71.2rem]/board:h-auto @min-[64rem]/board:@max-[71.2rem]/board:min-h-8 @min-[64rem]/board:@max-[71.2rem]/board:flex-wrap @min-[64rem]/board:@max-[71.2rem]/board:gap-1 @min-[64rem]/board:@max-[71.2rem]/board:gap-y-1">
          <span
            className={cn(
              CAP_TRUNCATE,
              "min-w-0 text-2xl font-semibold tracking-tight text-foreground tabular-nums"
            )}
          >
            {spec.displayFormat(value)}
          </span>
          <DeltaBadge spec={spec} delta={delta} caption={caption} />
        </div>
        <p
          className={cn(
            CAP_TRUNCATE,
            "text-xs text-muted-foreground tabular-nums"
          )}
        >
          {facts.meta}
        </p>
        <TileChart
          spec={spec}
          series={series}
          // 真快照全是已发生的事实，没有「本月/计划」分段；-1 也去掉参考线。
          currentIndex={trend ? -1 : CHART_WINDOWS[view.window].back}
          points={trend?.points}
          domain={trend?.domain}
        />
      </>
    )
  }

  return (
    <Frame
      dense
      spacing="default"
      className="min-w-0 @min-[64rem]/board:@max-[71.2rem]/board:[--frame-panel-px-base:--spacing(1.5)] @min-[64rem]/board:@max-[71.2rem]/board:[--frame-panel-header-px-base:--spacing(2)] @min-[64rem]/board:@max-[71.2rem]/board:[--frame-panel-header-py-base:--spacing(1)] @min-[64rem]/board:@max-[71.2rem]/board:[--frame-panel-footer-px-base:--spacing(2)] @min-[64rem]/board:@max-[71.2rem]/board:[--frame-panel-footer-py-base:--spacing(1)]"
    >
      <FrameHeader className="flex-row items-center justify-between gap-3 @min-[64rem]/board:@max-[71.2rem]/board:gap-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile variant="elevated" size="sm">
            {spec.icon}
          </IconTile>
          <div className="flex min-w-0 flex-col gap-1.5">
            <FrameTitle
              className={cn(
                CAP_TRUNCATE,
                "@min-[64rem]/board:@max-[71.2rem]/board:text-xs"
              )}
            >
              {spec.label}
            </FrameTitle>
            <FrameDescription
              className={cn(
                CAP_TRUNCATE,
                "text-xs @min-[64rem]/board:@max-[71.2rem]/board:hidden"
              )}
            >
              {facts.meta}
            </FrameDescription>
          </div>
        </div>
        <TileMenu spec={spec} view={view} onViewChange={onViewChange} />
      </FrameHeader>
      {/* Visible overflow lets the chart tooltip float past the panel edge. */}
      <FramePanel className="flex flex-col gap-2 overflow-visible">
        {body}
      </FramePanel>
      {/* One line per fact, label then figure, so the band stays one row tall. */}
      <FrameFooter className="grid grid-cols-2 gap-2">
        {facts.facts.map((fact) => (
          <div
            key={fact.label}
            className="flex min-w-0 items-baseline gap-1"
          >
            <span
              className={cn(
                CAP_BOX,
                "shrink-0 text-xs text-muted-foreground"
              )}
            >
              {fact.label}
            </span>
            {ready ? (
              <span
                className={cn(
                  CAP_TRUNCATE,
                  "min-w-0 text-sm font-medium tabular-nums @min-[64rem]/board:@max-[71.2rem]/board:text-xs"
                )}
                title={fact.value}
              >
                {fact.value}
              </span>
            ) : state === "loading" ? (
              <Skeleton className="h-3.5 w-12" />
            ) : (
              <span className="h-3.5 text-sm text-muted-foreground">0</span>
            )}
          </div>
        ))}
      </FrameFooter>
    </Frame>
  )
}

// Memoized: the dashboard re-renders on every keystroke in the invoice search,
// every page and every sheet, none of which the tiles read.
export const KpiRow = memo(function KpiRow({
  month,
  state,
  initialData,
  trendData,
}: {
  /** The month the demo sparklines read as this month. */
  month: Date
  state: TileState
  /** 服务端预取的四卡数据：有值首帧即真卡（不闪骨架），无值沿用客户端 fetch。 */
  initialData?: HomeKpiPayload | null
  /** 服务端预取的迷你趋势真数据；不传或为 null 时四卡逐字走原 demo。 */
  trendData?: HomeKpiTrendPayload | null
}) {
  const [views, setViews] = useState<Record<TileKey, TileView>>({
    revenue: DEFAULT_VIEW,
    margin: DEFAULT_VIEW,
    runway: DEFAULT_VIEW,
    collections: DEFAULT_VIEW,
  })
  const [metrics, setMetrics] = useState<HomeKpiPayload | null>(
    initialData ?? null
  )
  const [error, setError] = useState(false)
  // SSR 已带数据时跳过首次 fetch，避免同值二次灌入造成骨架→内容二次切换。
  // 用 ref 而非「首次后置 false」：StrictMode 的二次挂载也保持跳过。
  const hasInitialData = useRef(Boolean(initialData))

  useEffect(() => {
    if (hasInitialData.current) return
    let alive = true
    const load = async () => {
      try {
        const res = await fetch("/api/home-kpi", { cache: "no-store" })
        if (!res.ok) throw new Error(`取数失败 HTTP ${res.status}`)
        const json = (await res.json()) as HomeKpiPayload
        if (!alive) return
        setMetrics(json)
        setError(false)
      } catch {
        if (alive) setError(true)
      }
    }
    void load()
    return () => {
      alive = false
    }
  }, [])

  /** Both windows once per data change, so a range switch only swaps arrays. */
  const seriesByWindow = useMemo(
    () => ({
      7: monthSeries(month, 7),
      14: monthSeries(month, 14),
    }),
    [month]
  )

  /**
   * 真趋势只按 trendData 算一次：数组身份稳定，Recharts 才不会在每次击键时
   * 重播 400ms 扫线。两套窗口都备好，切换只换数组。
   */
  const trends = useMemo<
    Record<TileKey, Record<ChartWindow, TrendFeed>> | null
  >(() => {
    if (!trendData) return null
    const build = (key: TileKey, window: ChartWindow): TrendFeed => {
      const spec = TILE_SPECS.find((item) => item.key === key)!
      if (key === "revenue") return stockTrend(spec, trendData, window)
      if (key === "collections") return purchaseTrend(spec, trendData, window)
      // 需补货 / 接近安全：有 ≥2 个物料级真快照就画真曲线，否则画当前值水平线。
      if (key === "margin")
        return (
          alertTrend(spec, trendData, "gapDaily", window) ??
          currentValueTrend(
            spec,
            window,
            metrics?.replenish ?? 0,
            "当前值 · 暂无历史"
          )
        )
      return (
        alertTrend(spec, trendData, "warnDaily", window) ??
        currentValueTrend(
          spec,
          window,
          metrics?.nearSafety ?? 0,
          "当前值 · 暂无历史"
        )
      )
    }
    return {
      revenue: { 7: build("revenue", 7), 14: build("revenue", 14) },
      margin: { 7: build("margin", 7), 14: build("margin", 14) },
      runway: { 7: build("runway", 7), 14: build("runway", 14) },
      collections: {
        7: build("collections", 7),
        14: build("collections", 14),
      },
    }
  }, [trendData, metrics])

  const tileData = useMemo<
    Record<
      TileKey,
      { value: number; delta: number; caption?: string; facts: TileFacts }
    >
  >(() => {
    const empty: TileFacts = {
      meta: "",
      facts: [
        { label: "物料种类", value: "" },
        { label: "零库存", value: "" },
      ],
    }
    const blank = { value: 0, delta: 0, facts: empty }
    const allBlank = {
      revenue: blank,
      margin: blank,
      runway: blank,
      collections: blank,
    }
    if (!metrics) return allBlank

    const stockChange = formatSigned(metrics.stockDelta, formatTons)
    const momText = formatSigned(metrics.mom, formatPercent)

    return {
      revenue: {
        value: metrics.stockQty,
        delta: metrics.stockDelta,
        facts: {
          meta: metrics.stockBaseDate
            ? `较昨日 ${stockChange} · ${metrics.stockBaseDate} 基准`
            : `较昨日 ${stockChange}`,
          facts: [
            { label: "物料种类", value: formatItems(metrics.sku) },
            { label: "零库存", value: formatItems(metrics.zeroStock) },
          ],
        },
      },
      margin: {
        value: metrics.replenish,
        delta: 0,
        caption: `缺口 ${formatTons1(metrics.gapTotal)}`,
        facts: {
          meta: `缺口合计 ${formatTons1(metrics.gapTotal)}`,
          facts: [
            { label: "缺货", value: formatItems(metrics.outCount) },
            { label: "不足", value: formatItems(metrics.lowCount) },
          ],
        },
      },
      runway: {
        value: metrics.nearSafety,
        delta: 0,
        caption: `关注 ${formatItems(metrics.lowConcern)}`,
        facts: {
          meta: "即将触及安全线",
          facts: [
            { label: "偏低关注", value: formatItems(metrics.lowConcern) },
            { label: "在库量", value: formatTons1(metrics.watchQty) },
          ],
        },
      },
      collections: {
        value: metrics.monthPurchase,
        delta: metrics.mom,
        facts: {
          meta: metrics.momPartial
            ? `未完月环比 ${momText}`
            : `环比 ${momText}`,
          facts: [
            // 标签缩短为「今年」：脚注两列里「今年累计 ¥63,513.0 万」会被截断，
            // 数字本身保持完整原值，title 悬浮再看全文。
            { label: "今年", value: formatWan(metrics.yearTotal) },
            { label: "月均", value: formatWan(metrics.monthAvg) },
          ],
        },
      },
    }
  }, [metrics])

  const tileState = error ? "unavailable" : !metrics ? "loading" : state

  return (
    <div className="flex min-w-0 flex-col gap-2">
    <div
      aria-busy={tileState === "loading"}
      className="no-scrollbar flex shrink-0 snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth @min-[64rem]/board:grid @min-[64rem]/board:grid-cols-4 @min-[64rem]/board:overflow-visible"
    >
      {TILE_SPECS.map((spec) => {
        const view = views[spec.key]
        const data = tileData[spec.key]
        const trend = trends?.[spec.key][view.window]
        return (
          <div
            key={spec.key}
            className="w-72 shrink-0 snap-start @min-[64rem]/board:w-auto"
          >
          <KpiTile
            spec={spec}
            state={tileState}
            view={view}
            onViewChange={(next) =>
              setViews((currentViews) => ({
                ...currentViews,
                [spec.key]: next,
              }))
            }
            value={data.value}
            delta={data.delta}
            caption={data.caption}
            facts={data.facts}
            series={seriesByWindow[view.window]}
            trend={trend}
          />
          </div>
        )
      })}
    </div>
    </div>
  )
})
