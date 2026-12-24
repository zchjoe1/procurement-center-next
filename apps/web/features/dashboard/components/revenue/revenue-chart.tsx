"use client"

/**
 * Revenue by Plan, from ReUI chart-9: a stat strip over a full-width 3D
 * prism chart, in one dense Frame with a widget toolbar (range, display,
 * plan, refresh, export). Start customization in data.tsx.
 */
import { useEffect, useMemo, useState } from "react"
import { ChartLine } from "lucide-react"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { toast } from "sonner"

import { ChartToolbar, type ChartActions } from "./chart-toolbar"
import {
  BOOKED_THROUGH,
  DEFAULT_VIEW,
  SYNCED_AT,
  chartSourceOf,
  type ChartDataPayload,
  type PlanFilter,
  type ViewState,
  type ChartMonth,
} from "./data"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON } from "../icons"
import {
  DEMO_SOURCE,
  formatDate,
  formatMonth,
  priorOf,
  scaleOf,
  seriesOf,
  summaryOf,
  tableOf,
} from "./model"
import { PrismChart } from "./prism-chart"
import { StatStrip } from "./stat-strip"

// A refresh holds its pending state this long before the redraw lands.
const REFRESH_MS = 900

const isDefaultView = (view: ViewState, filter: PlanFilter) =>
  filter === "all" &&
  (Object.keys(DEFAULT_VIEW) as (keyof ViewState)[]).every(
    (key) => view[key] === DEFAULT_VIEW[key]
  )

async function copyText(text: string, title: string, description: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(title, { icon: TOAST_SUCCESS_ICON, description })
  } catch {
    toast.error("Copy failed", {
      icon: TOAST_ERROR_ICON,
      description: "The browser blocked clipboard access.",
    })
  }
}

export function RevenueChart({ data }: { data?: ChartDataPayload | null }) {
  // 真数据只换数据源：有 data 就用服务端首屏取到的品类序列，
  // 否则完全走原 demo 的 REVENUE / REVENUE_PLANS。
  const source = useMemo(
    () => (data ? chartSourceOf(data) : DEMO_SOURCE),
    [data]
  )
  const zh = source.locale === "zh"
  const yearMode = source.granularity === "year"
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW)
  const [filter, setFilter] = useState<PlanFilter>("all")
  const [selected, setSelected] = useState<ChartMonth>(source.defaultMonth)
  const [hovered, setHovered] = useState<ChartMonth | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  // A new revision remounts the plot, so a refresh redraws it from scratch.
  const [revision, setRevision] = useState(0)
  const [, setSynced] = useState(SYNCED_AT)

  const plans = source.plans
  const plan = plans.find((item) => item.id === filter)
  const range = source.ranges.find((option) => option.value === view.range)
  const allSeries = seriesOf(filter, source)
  const series = allSeries.slice(-(range?.months ?? allSeries.length))
  const months = series.map((point) => point.month)
  // A range that drops the picked month falls back to the default one.
  const pick = months.includes(selected) ? selected : source.defaultMonth
  const focus = hovered !== null && months.includes(hovered) ? hovered : pick
  const point = allSeries.find((item) => item.month === focus) ?? series[0]
  const prior = allSeries.find(
    (item) => item.month === priorOf(focus, source)
  )

  // The refresh lands after a short pending beat.
  useEffect(() => {
    if (!refreshing) return
    // Frozen demo guard: ?demo=frozen pins the demo, so no timer starts.
    if (document.documentElement.dataset.demo === "frozen") return
    const timer = window.setTimeout(() => {
      setRefreshing(false)
      setRevision((current) => current + 1)
      setSynced(zh ? "刚刚" : "just now")
      toast.success(zh ? "采购数据已刷新" : "Revenue refreshed", {
        icon: TOAST_SUCCESS_ICON,
        description: zh
          ? `数据截至 ${source.bookedThrough}`
          : `Booked through ${formatDate(BOOKED_THROUGH)}.`,
      })
    }, REFRESH_MS)
    return () => window.clearTimeout(timer)
  }, [refreshing, zh, source.bookedThrough])

  const patchView = (patch: Partial<ViewState>) => {
    setView((current) => ({ ...current, ...patch }))
    // Total folds every plan into one prism, so an isolated plan lets go.
    if (patch.mode === "total") setFilter("all")
  }

  const subject = plan?.name ?? (zh ? "全部品类" : "All plans")
  const first = months[0]
  const last = months[months.length - 1]
  const span =
    first && last
      ? zh
        ? `${formatMonth(first, source)} 至 ${formatMonth(last, source)}`
        : `${formatMonth(first)} to ${formatMonth(last)}`
      : ""

  const actions: ChartActions = {
    refresh: () => {
      // A frozen demo lands the refresh at once, with no pending timer.
      if (document.documentElement.dataset.demo === "frozen") {
        setRevision((current) => current + 1)
        setSynced(zh ? "刚刚" : "just now")
        return
      }
      setRefreshing(true)
    },
    downloadCsv: () => {
      const url = URL.createObjectURL(
        new Blob([tableOf(months, ",", source)], { type: "text/csv" })
      )
      const link = document.createElement("a")
      link.href = url
      link.download = zh
        ? `procurement-trend-${first}-to-${last}.csv`
        : `revenue-by-plan-${first}-to-${last}.csv`
      link.click()
      URL.revokeObjectURL(url)
      toast.success(zh ? "CSV 已下载" : "CSV downloaded", {
        icon: TOAST_SUCCESS_ICON,
        description: zh
          ? `${months.length} 个${yearMode ? "年份" : "月"}，共 ${plans.length} 个品类`
          : `${months.length} months across ${plans.length} plans.`,
      })
    },
    copyData: () =>
      void copyText(
        tableOf(months, "\t", source),
        zh ? "数据已复制" : "Data copied",
        zh ? `${span}已整理成表格，可直接粘贴` : `${span} as a table, ready to paste.`
      ),
    copySummary: () => {
      const summary = summaryOf(series, subject, source)
      void copyText(summary, zh ? "摘要已复制" : "Summary copied", summary)
    },
    resetView: () => {
      setView(DEFAULT_VIEW)
      setFilter("all")
      setSelected(source.defaultMonth)
    },
  }

  return (
    <Frame
      dense
      stacked
      spacing="default"
      // The block's standalone 64rem cap is gone: the chart fills its grid
      // column, as the dashboard's other frames do.
      className="@container w-full min-w-0"
    >
      <FrameHeader className="min-w-0 flex-row flex-wrap items-center justify-between gap-3 max-sm:gap-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile variant="frame" size="sm" aria-hidden="true">
            <ChartLine />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>{zh ? "采购趋势" : "Revenue by Plan"}</FrameTitle>
            <FrameDescription className="truncate">
              {plan
                ? zh
                  ? yearMode
                    ? `${plan.name}年度采购额，含上年同期`
                    : `${plan.name}月度采购额，含去年同期`
                  : `Net revenue from ${plan.name} by month`
                : zh
                  ? yearMode
                    ? "按品类划分的年度采购额，含上年对比"
                    : "按品类划分的月度采购额，含去年同期"
                  : `Net revenue by month across ${plans.length} plans`}
            </FrameDescription>
          </div>
        </div>
        <ChartToolbar
          view={view}
          onViewChange={patchView}
          filter={filter}
          onFilterChange={setFilter}
          refreshing={refreshing}
          canReset={
            !isDefaultView(view, filter) || selected !== source.defaultMonth
          }
          actions={actions}
          source={source}
        />
      </FrameHeader>

      {/* fit: beside a taller neighbour the row stretches the frame, and the
          slack goes to the plot panel, not under the strip's dividers. */}
      <FramePanel fit>
        <StatStrip
          series={series}
          point={point}
          prior={prior}
          filter={filter}
          source={source}
        />
      </FramePanel>

      <FramePanel>
        <PrismChart
          key={revision}
          series={series}
          scale={scaleOf(series)}
          view={view}
          filter={filter}
          selected={pick}
          hovered={hovered}
          onSelect={setSelected}
          onHover={setHovered}
          onFilter={setFilter}
          source={source}
        />
      </FramePanel>

      <FrameFooter className="flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          {zh ? "万元" : "USD"}
        </span>
      </FrameFooter>
    </Frame>
  )
}
