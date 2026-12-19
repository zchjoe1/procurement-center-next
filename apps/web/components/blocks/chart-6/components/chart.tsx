"use client"

/**
 * 采购概览：四张指标卡切换同一张趋势图，每一项都对着上期看。
 * 顶部选期间与显示图层，右端可导出。无 data prop 时保留原 demo。
 *
 * ⛔ 接真数据时只有发票条数与采购额有值；活跃用户 / p95 延迟在本库没有口径，
 *    这两格显示「—」，绝不填 0 或造数。
 */
import { useMemo, useState } from "react"
import {
  Frame,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"
import { toast } from "sonner"

import { ChartToolbar, type ChartActions } from "./chart-toolbar"
import {
  DEFAULT_VIEW,
  metricOf,
  rangeOf,
  REFERENCE_DAY,
  type Annotation,
  type MetricKey,
  type MetricSpec,
  type PurchaseChartData,
  type ViewState,
} from "./data"
import {
  formatChange,
  formatFullDay,
  formatHeadline,
  formatMonth,
  formatSpan,
  formatValue,
  type ValueUnit,
} from "./format"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON, UI_ICONS } from "./icons"
import { MetricPlot } from "./metric-plot"
import { MetricTiles } from "./metric-tiles"
import {
  averageOf,
  plotRows,
  previousDay,
  summariesOf,
  toneOf,
  type PlotRow,
  type Summary,
} from "./series"
import {
  AverageKey,
  CAP_BOX,
  DotSeparator,
  Fact,
  MetricDot,
  PreviousKey,
} from "./value-faces"

async function copyText(text: string, title: string, description: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(title, { icon: TOAST_SUCCESS_ICON, description })
  } catch {
    toast.error("复制失败", {
      icon: TOAST_ERROR_ICON,
      description: "浏览器阻止了剪贴板访问。",
    })
  }
}

const sameView = (a: ViewState, b: ViewState) =>
  a.metric === b.metric &&
  a.range === b.range &&
  a.previous === b.previous &&
  a.annotations === b.annotations &&
  a.average === b.average &&
  a.grid === b.grid

/** 真数据没有 demo 的发布 / 促销事件：传空，防止把示例事件画到真图上。 */
const NO_ANNOTATIONS: readonly Annotation[] = []

/** 真数据卡片：条数与金额有同源的去年同月合计；其余两格留空。 */
function realSummariesOf(
  data: PurchaseChartData
): Record<MetricKey, Summary | null> {
  const make = (key: MetricKey, value: number, previous: number): Summary => {
    const comparable = previous > 0
    const change = comparable ? value / previous - 1 : 0
    return {
      value,
      previous,
      change,
      tone: comparable ? toneOf(metricOf(key), change) : "good",
      comparable,
    }
  }
  return {
    orders: make("orders", data.orderCount, data.orderCountPrevious),
    revenue: make("revenue", data.totalAmount, data.totalAmountPrevious),
    users: null,
    latency: null,
  }
}

/** 按期间切月份；发票条数与采购额各自取当期 / 去年同月真值。 */
function realRowsOf(
  data: PurchaseChartData,
  periodKey: string,
  metric: MetricKey
): PlotRow[] {
  const months =
    data.periods.find((period) => period.value === periodKey)?.months ??
    data.periods[0]?.months ??
    12
  return data.rows.slice(-months).map((row) => ({
    day: row.day,
    current: metric === "orders" ? row.orders : row.revenue,
    previous: metric === "orders" ? row.ordersPrevious : row.revenuePrevious,
  }))
}

/** 图左侧写量的口径，右侧列两段时期。 */
function PlotLegend({
  metric,
  rows,
  view,
  unit = "$",
  noun = "每日",
  spanLabel,
  previousLabel,
}: {
  metric: MetricSpec
  rows: PlotRow[]
  view: ViewState
  unit?: ValueUnit
  noun?: string
  spanLabel?: string
  previousLabel?: string
}) {
  const first = rows[0]?.day ?? REFERENCE_DAY
  const last = rows.at(-1)?.day ?? REFERENCE_DAY
  const average = averageOf(rows)
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs">
      <Fact className="text-muted-foreground">
        {metric.label}
        {noun}
        {metric.key === "latency" ? "，单位毫秒" : ""}
      </Fact>
      <ul
        aria-label="图例"
        className="flex flex-wrap items-center gap-x-4 gap-y-2"
      >
        <li className="flex h-4 items-center gap-1.5">
          <MetricDot swatch={metric.swatch} />
          <span className={cn(CAP_BOX, "tabular-nums")}>
            {spanLabel ?? formatSpan(first, last)}
          </span>
        </li>
        {/* 被隐藏的上期仍留在图例里、淡显，让「显示」菜单成为找回它的入口。 */}
        <li
          className={cn(
            "text-muted-foreground flex h-4 items-center gap-1.5 transition-opacity duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
            !view.previous && "opacity-50"
          )}
        >
          <PreviousKey />
          <span className={cn(CAP_BOX, "tabular-nums")}>
            {previousLabel ??
              formatSpan(
                previousDay(first, view.range),
                previousDay(last, view.range)
              )}
            {view.previous ? null : <span className="sr-only">，已隐藏</span>}
          </span>
        </li>
        {view.average ? (
          <li className="text-muted-foreground flex h-4 items-center gap-1.5">
            <AverageKey />
            <span className={cn(CAP_BOX, "tabular-nums")}>
              均值 {formatValue(metric.key, average, unit)}
            </span>
          </li>
        ) : null}
      </ul>
    </div>
  )
}

export function Chart({
  data,
  hideEmptyMetrics = false,
}: {
  data?: PurchaseChartData
  /** 隐藏无真值口径的指标格（如采购分析的活跃用户/p95）。 */
  hideEmptyMetrics?: boolean
} = {}) {
  // 真数据默认落在采购额（发票条数也可点）；demo 仍从发票条数开始。
  const initialView = useMemo<ViewState>(
    () =>
      data
        ? { ...DEFAULT_VIEW, metric: "revenue", annotations: false }
        : DEFAULT_VIEW,
    [data]
  )
  const [view, setView] = useState<ViewState>(initialView)
  const [periodKey, setPeriodKey] = useState(
    data?.periods[0]?.value ?? "30d"
  )
  const metric = metricOf(view.metric)
  const range = rangeOf(view.range)
  const realSummaries = useMemo(
    () => (data ? realSummariesOf(data) : null),
    [data]
  )
  const demoSummaries = summariesOf(view.range)
  const summaries = realSummaries ?? demoSummaries
  const summary = summaries[view.metric]
  const labelByDay = useMemo(
    () => new Map((data?.rows ?? []).map((row) => [row.day, row.label])),
    [data]
  )
  // X 轴只写月份，完整「2026年1月」留给图例/tooltip/页脚，避免 12 个刻度挤在一起。
  const xFormat = useMemo(
    () => (data ? (day: number) => formatMonth(day) : undefined),
    [data]
  )
  const labelForDay = useMemo(
    () =>
      data
        ? (day: number) => labelByDay.get(day) ?? formatMonth(day)
        : undefined,
    [data, labelByDay]
  )
  const realRows = useMemo(
    () => (data ? realRowsOf(data, periodKey, view.metric) : null),
    [data, periodKey, view.metric]
  )
  // 真数据换期间/指标才换序列；demo 仍按指标与范围缓存。
  const rows = realRows ?? plotRows(view.metric, view.range)
  const unit: ValueUnit = data ? "万元" : "$"
  const noun = data ? "每月" : "每日"
  const previousLabel = data ? "去年同月" : undefined
  const period = data?.periods.find((item) => item.value === periodKey)
  const periodLabel = data
    ? (period?.label ?? "")
    : `近 ${range.days} 天`
  const firstDay = rows[0]?.day ?? REFERENCE_DAY
  const lastDay = rows.at(-1)?.day ?? REFERENCE_DAY
  const spanLabel = data
    ? `${labelByDay.get(firstDay) ?? formatMonth(firstDay)} 至 ${labelByDay.get(lastDay) ?? formatMonth(lastDay)}`
    : formatSpan(firstDay, lastDay)
  const lastLabel = data
    ? (labelByDay.get(lastDay) ?? "")
    : formatFullDay(REFERENCE_DAY)

  const patchView = (patch: Partial<ViewState>) =>
    setView((current) => ({ ...current, ...patch }))

  const table = (delimiter: "," | "\t") => {
    const header = data
      ? ["月份", `${metric.label}（当期）`, "去年同月", `${metric.label}（去年同月）`]
      : ["日期", `${metric.label}（当期）`, "上期日期", `${metric.label}（上期）`]
    const lines = rows.map((row) =>
      data
        ? [
            labelByDay.get(row.day) ?? formatMonth(row.day),
            `${row.current}`,
            "去年同月",
            `${row.previous}`,
          ]
        : [
            new Date(row.day).toISOString().slice(0, 10),
            `${row.current}`,
            new Date(previousDay(row.day, view.range)).toISOString().slice(0, 10),
            `${row.previous}`,
          ]
    )
    return [header, ...lines]
      .map((line) =>
        line
          .map((cell) => (delimiter === "," ? `"${cell}"` : cell))
          .join(delimiter)
      )
      .join("\n")
  }

  const summaryText = data
    ? `${periodLabel}：发票条数 ${formatHeadline("orders", realSummaries?.orders?.value ?? 0, unit)}，采购额 ${formatHeadline("revenue", realSummaries?.revenue?.value ?? 0, unit)}；活跃用户与 p95 延迟暂无数据。`
    : `${metric.label}，近 ${range.days} 天：${formatHeadline(metric.key, summary?.value ?? 0, unit)}，较前 ${range.days} 天 ${summary ? formatChange(summary.change) : "—"}（${formatHeadline(metric.key, summary?.previous ?? 0, unit)}）。最近一天 ${formatValue(metric.key, rows.at(-1)?.current ?? 0, unit)}。`

  const periodUnit = data ? "个月" : "天"
  const actions: ChartActions = {
    downloadCsv: () => {
      const name = data
        ? `采购概览-${periodKey}.csv`
        : `采购概览-${metric.key}-${view.range}.csv`
      const url = URL.createObjectURL(
        new Blob([table(",")], { type: "text/csv" })
      )
      const link = document.createElement("a")
      link.href = url
      link.download = name
      link.click()
      URL.revokeObjectURL(url)
      toast.success("CSV 已下载", {
        icon: TOAST_SUCCESS_ICON,
        description: `${name}，${rows.length} ${periodUnit}。`,
      })
    },
    copyData: () =>
      void copyText(
        table("\t"),
        "数据已复制",
        `${rows.length} ${periodUnit}的数据，已整理成表格，可直接粘贴。`
      ),
    copySummary: () =>
      void copyText(summaryText, "摘要已复制", summaryText),
    resetView: () => {
      setView(initialView)
      if (data) setPeriodKey(data.periods[0].value)
    },
  }

  const chartLabel = data
    ? `${periodLabel}${metric.label}月度趋势，灰色虚线为去年同月；活跃用户与 p95 延迟暂无数据。`
    : `${metric.label}每日走势，近 ${range.days} 天，前 ${range.days} 天为灰色虚线。方向键可在日期间移动。`

  return (
    <Frame spacing="default" className="h-full w-full max-w-none min-w-0">
      <FrameHeader className="@container/hd flex-row flex-wrap items-center justify-between gap-x-2 gap-y-2">
        {/* 标题换行前先让工具条落到下一行；basis-auto 以标题实际宽度参与换行判断，
            卡片窄到放不下时才 truncate，不会平白截掉几个字。 */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <IconTile variant="frame" size="sm" aria-hidden="true">
            {UI_ICONS.chart}
          </IconTile>
          <div className="flex min-w-0 flex-col gap-px">
            <FrameTitle role="heading" aria-level={3} className="truncate">
              采购概览指标
            </FrameTitle>
          </div>
        </div>
        <ChartToolbar
          view={view}
          onViewChange={patchView}
          periods={data?.periods}
          period={data ? periodKey : undefined}
          onPeriodChange={data ? setPeriodKey : undefined}
          hideAnnotations={Boolean(data)}
          canReset={
            !sameView(view, initialView) ||
            (data ? periodKey !== data.periods[0].value : false)
          }
          actions={actions}
        />
      </FrameHeader>

      <FramePanel className="@container" fit>
        <MetricTiles
          active={view.metric}
          summaries={summaries}
          onSelect={(next) => patchView({ metric: next })}
          unit={unit}
          hideEmpty={hideEmptyMetrics}
        />
      </FramePanel>

      {/* 图表面板吃掉卡片多出来的高度，底部与左侧品类卡齐平。 */}
      <FramePanel className="flex flex-1 flex-col gap-4">
        <PlotLegend
          metric={metric}
          rows={rows}
          view={view}
          unit={unit}
          noun={noun}
          spanLabel={spanLabel}
          previousLabel={previousLabel}
        />
        <MetricPlot
          rows={rows}
          metric={metric}
          view={view}
          label={chartLabel}
          unit={unit}
          xFormat={xFormat}
          labelForDay={labelForDay}
          previousLabel={previousLabel}
          annotationsOverride={data ? NO_ANNOTATIONS : undefined}
        />
      </FramePanel>

      <FrameFooter className="text-muted-foreground flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        <span className="flex min-w-0 items-center gap-1.5">
          <Fact>正式环境</Fact>
          <DotSeparator />
          <Fact>UTC</Fact>
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          <Fact className="tabular-nums">截至 {lastLabel}</Fact>
          <DotSeparator />
          <Fact>{data ? "数据源：NC 发票明细" : "2 分钟前同步"}</Fact>
        </span>
      </FrameFooter>
    </Frame>
  )
}
