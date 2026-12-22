"use client"

/**
 * Cashflow: operating cash for a range by month or quarter. A KPI strip led
 * by closing cash, a Flows plot of cash in, out, net and the balance over its
 * reserve floor or a Waterfall bridge, then where the cash came from and went.
 * Customize: MONTHLY, OPENING_BALANCE and RESERVE_FLOOR in data.ts.
 */
import { useId, useMemo, useState } from "react"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { toast } from "sonner"

import { ChartStyle } from "@/components/ui/chart"
import { ArrowUpRight, Gauge, TrendingUp, TriangleAlert } from "lucide-react"
import { KpiCard } from "@/features/suppliers/kpi-card"

import type { QualityPayload } from "@/lib/quality-contract"

// 同步水位展示已移到「检测数据」卡，和「上传同步」放在一起。

import {
  breakdownFrom,
  breakdownOf,
  bridgeFrom,
  bridgeOf,
  formatBatches,
  formatRate,
  periodsFrom,
  periodsOf,
  rangeOf,
  statsFrom,
  statsOf,
  summaryFrom,
  summaryOf,
  tableFrom,
  tableOf,
  windowCaption,
  windowCaptionFrom,
} from "./cashflow"
import { CashflowPlot } from "./cashflow-plot"
import { Breakdown } from "./cashflow-stats"
import { CashflowToolbar, type CashflowActions } from "./cashflow-toolbar"
import {
  chartConfig,
  DEFAULT_GRANULARITY,
  DEFAULT_LAYERS,
  DEFAULT_RANGE,
  DEFAULT_VIEW,
  GRANULARITIES,
  LAYERS,
  VIEWS,
  type Granularity,
  type Layers,
  type RangeKey,
  type ViewKey,
} from "./data"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON } from "./icons"

const UNDO_TOAST_MS = 6000

const DEFAULT_VIEW_LABEL =
  VIEWS.find((option) => option.value === DEFAULT_VIEW)?.label ?? ""

const stepWordOf = (granularity: Granularity) =>
  GRANULARITIES.find((option) => option.value === granularity)?.label ?? ""

function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

async function copyText(text: string, title: string, description: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(title, { icon: TOAST_SUCCESS_ICON, description })
  } catch {
    toast.error("复制失败", {
      icon: TOAST_ERROR_ICON,
      description: "浏览器拒绝了剪贴板访问。",
    })
  }
}

export function Chart({ data }: { data?: QualityPayload } = {}) {
  const chartId = `chart-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const [rangeKey, setRangeKey] = useState<RangeKey>(DEFAULT_RANGE)
  const [granularity, setGranularity] =
    useState<Granularity>(DEFAULT_GRANULARITY)
  const [layers, setLayers] = useState<Layers>(DEFAULT_LAYERS)
  const [view, setView] = useState<ViewKey>(DEFAULT_VIEW)
  const range = rangeOf(rangeKey)
  const live = Boolean(data)
  // One identity per range and granularity, so toggling a layer or opening
  // a menu never hands the plot new rows.
  const periods = useMemo(
    () =>
      data
        ? periodsFrom(data.months, rangeKey, granularity)
        : periodsOf(rangeKey, granularity),
    [data, rangeKey, granularity]
  )
  const bridge = useMemo(
    () =>
      data
        ? bridgeFrom(data.months, rangeKey, granularity, data.openingRate)
        : bridgeOf(rangeKey, granularity),
    [data, rangeKey, granularity]
  )
  const stats = data
    ? statsFrom(data.months, rangeKey, data.openingRate)
    : statsOf(rangeKey)
  const breakdown = data ? breakdownFrom(data.breakdown) : breakdownOf(rangeKey)
  const caption = data
    ? windowCaptionFrom(data.months, rangeKey)
    : windowCaption(rangeKey)

  const canReset =
    view !== DEFAULT_VIEW ||
    rangeKey !== DEFAULT_RANGE ||
    granularity !== DEFAULT_GRANULARITY ||
    LAYERS.some((layer) => layers[layer.key] !== DEFAULT_LAYERS[layer.key])

  const actions: CashflowActions = {
    downloadCsv: () => {
      const name = `质量分析-${range.value}-${stepWordOf(granularity)}.csv`
      download(name, live ? tableFrom(periods, ",") : tableOf(periods, ","), "text/csv")
      toast.success("CSV 已下载", {
        icon: TOAST_SUCCESS_ICON,
        description: `${name}，共 ${periods.length} 期${live ? "" : "，含分项"}。`,
      })
    },
    copyTable: () =>
      void copyText(
        live ? tableFrom(periods, "\t") : tableOf(periods, "\t"),
        "表格已复制",
        `共 ${periods.length} 期，可直接粘贴到表格。`
      ),
    copySummary: () => {
      const summary = live
        ? summaryFrom(stats, range, caption)
        : summaryOf(rangeKey)
      void copyText(summary, "摘要已复制", summary)
    },
    resetView: () => {
      const before = { view, rangeKey, granularity, layers }
      setView(DEFAULT_VIEW)
      setRangeKey(DEFAULT_RANGE)
      setGranularity(DEFAULT_GRANULARITY)
      setLayers(DEFAULT_LAYERS)
      toast.success("视图已重置", {
        icon: TOAST_SUCCESS_ICON,
        description: `${DEFAULT_VIEW_LABEL}，${rangeOf(DEFAULT_RANGE).label}，${stepWordOf(DEFAULT_GRANULARITY)}。`,
        duration: UNDO_TOAST_MS,
        action: {
          label: "撤销",
          onClick: () => {
            setView(before.view)
            setRangeKey(before.rangeKey)
            setGranularity(before.granularity)
            setLayers(before.layers)
          },
        },
      })
    },
  }

  // 取数失败只显示「—」，不回落演示数据；版式与成功时同款 Frame。
  if (data && !data.available) {
    return (
      <Frame
        data-chart={chartId}
        stacked
        spacing="default"
        className="@container w-full min-w-0"
      >
        <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3 max-sm:gap-1">
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>质量分析</FrameTitle>
            <FrameDescription className="truncate tabular-nums">—</FrameDescription>
          </div>
        </FrameHeader>
        <FramePanel className="p-0">
          <div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground">
            数据加载失败
          </div>
        </FramePanel>
      </Frame>
    )
  }

  return (
    <Frame
      data-chart={chartId}
      stacked
      spacing="default"
      className="@container w-full min-w-0"
    >
      <ChartStyle id={chartId} config={chartConfig} />
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3 max-sm:gap-1">
        <div className="flex min-w-0 flex-col gap-0.5">
          <FrameTitle>质量分析</FrameTitle>
          <FrameDescription className="truncate tabular-nums">
            {caption}
          </FrameDescription>
        </div>
        <div className="flex min-w-0 items-center gap-3 max-sm:gap-0">
          <CashflowToolbar
            range={rangeKey}
            onRangeChange={setRangeKey}
            granularity={granularity}
            onGranularityChange={setGranularity}
            view={view}
            onViewChange={setView}
            layers={layers}
            onLayersChange={setLayers}
            canReset={canReset}
            actions={actions}
          />
        </div>
      </FrameHeader>

      <FramePanel className="p-0">
        <div className="no-scrollbar flex items-stretch gap-3 overflow-x-auto sm:grid sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            className="w-[150px] shrink-0 sm:w-full"
            label={`${range.label}合格率`}
            icon={<TrendingUp />}
            tone="success"
            value={formatRate(stats.closing)}
          >
            <span>基准 {formatRate(stats.opening)} · {stats.openedOn}</span>
          </KpiCard>
          <KpiCard
            className="w-[150px] shrink-0 sm:w-full"
            label="批次净变化"
            icon={<ArrowUpRight />}
            tone="info"
            value={formatBatches(stats.net)}
          >
            <span>{formatBatches(stats.priorNet)} {range.prior}</span>
          </KpiCard>
          <KpiCard
            className="w-[150px] shrink-0 sm:w-full"
            label="月均不合格"
            icon={<TriangleAlert />}
            tone="warning"
            value={formatBatches(stats.burn)}
          >
            <span>{stats.coverage.toFixed(0)}% 的月份达标</span>
          </KpiCard>
          <KpiCard
            className="w-[150px] shrink-0 sm:w-full"
            label="最低点"
            icon={<Gauge />}
            tone="destructive"
            value={formatRate(stats.low.balance)}
          >
            <span>{stats.low.when}</span>
          </KpiCard>
        </div>
      </FramePanel>

      <FramePanel>
        <CashflowPlot
          view={view}
          periods={periods}
          bridge={bridge}
          lowBalance={stats.low.balance}
          layers={layers}
          slotKey={`${view}|${rangeKey}|${granularity}`}
        />
      </FramePanel>

      <FramePanel>
        <Breakdown inflows={breakdown.inflows} outflows={breakdown.outflows} />
      </FramePanel>
    </Frame>
  )
}
