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
import { IconTile } from "@/components/reui/icon-tile"
import { ChartLine } from "lucide-react"
import { toast } from "sonner"

import { ChartStyle } from "@/components/ui/chart"

import {
  breakdownOf,
  bridgeOf,
  periodsOf,
  rangeOf,
  statsOf,
  summaryOf,
  tableOf,
  windowCaption,
} from "./cashflow"
import { CashflowPlot } from "./cashflow-plot"
import { Breakdown, StatStrip } from "./cashflow-stats"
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
  GRANULARITIES.find(
    (option) => option.value === granularity
  )?.label.toLowerCase()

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
    toast.error("Copy failed", {
      icon: TOAST_ERROR_ICON,
      description: "The browser blocked clipboard access.",
    })
  }
}

export function Chart() {
  const chartId = `chart-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const [rangeKey, setRangeKey] = useState<RangeKey>(DEFAULT_RANGE)
  const [granularity, setGranularity] =
    useState<Granularity>(DEFAULT_GRANULARITY)
  const [layers, setLayers] = useState<Layers>(DEFAULT_LAYERS)
  const [view, setView] = useState<ViewKey>(DEFAULT_VIEW)
  const range = rangeOf(rangeKey)
  // One identity per range and granularity, so toggling a layer or opening
  // a menu never hands the plot new rows.
  const periods = useMemo(
    () => periodsOf(rangeKey, granularity),
    [rangeKey, granularity]
  )
  const bridge = useMemo(
    () => bridgeOf(rangeKey, granularity),
    [rangeKey, granularity]
  )
  const stats = statsOf(rangeKey)
  const breakdown = breakdownOf(rangeKey)

  const canReset =
    view !== DEFAULT_VIEW ||
    rangeKey !== DEFAULT_RANGE ||
    granularity !== DEFAULT_GRANULARITY ||
    LAYERS.some((layer) => layers[layer.key] !== DEFAULT_LAYERS[layer.key])

  const actions: CashflowActions = {
    downloadCsv: () => {
      const name = `cashflow-${range.value}-${stepWordOf(granularity)}.csv`
      download(name, tableOf(periods, ","), "text/csv")
      toast.success("CSV downloaded", {
        icon: TOAST_SUCCESS_ICON,
        description: `${name}, ${periods.length} ${granularity}s with line items.`,
      })
    },
    copyTable: () =>
      void copyText(
        tableOf(periods, "\t"),
        "Table copied",
        `${periods.length} ${granularity}s, ready to paste into a sheet.`
      ),
    copySummary: () => {
      const summary = summaryOf(rangeKey)
      void copyText(summary, "Summary copied", summary)
    },
    resetView: () => {
      const before = { view, rangeKey, granularity, layers }
      setView(DEFAULT_VIEW)
      setRangeKey(DEFAULT_RANGE)
      setGranularity(DEFAULT_GRANULARITY)
      setLayers(DEFAULT_LAYERS)
      toast.success("View reset", {
        icon: TOAST_SUCCESS_ICON,
        description: `${DEFAULT_VIEW_LABEL}, ${rangeOf(DEFAULT_RANGE).label.toLowerCase()}, ${stepWordOf(DEFAULT_GRANULARITY)}.`,
        duration: UNDO_TOAST_MS,
        action: {
          label: "Undo",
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

  return (
    // Dense, as the line grid's frame under it (the developer's request,
    // 2026-11-13): no inset around the panels, which sit flush in the frame.
    <Frame
      data-chart={chartId}
      dense
      stacked
      spacing="default"
      className="@container w-full min-w-0"
    >
      <ChartStyle id={chartId} config={chartConfig} />
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile size="sm" aria-hidden="true">
            <ChartLine />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>Cash Flow</FrameTitle>
            <FrameDescription className="truncate tabular-nums">
              {windowCaption(rangeKey)}
            </FrameDescription>
          </div>
        </div>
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
      </FrameHeader>

      {/* The frame fills the page's height; the plot's panel takes what is
          left over, the strip and the breakdown keep their own heights. */}
      <FramePanel fit className="p-0">
        <StatStrip stats={stats} range={range} />
      </FramePanel>

      <FramePanel className="flex flex-col">
        <CashflowPlot
          view={view}
          periods={periods}
          bridge={bridge}
          lowBalance={stats.low.balance}
          layers={layers}
          slotKey={`${view}|${rangeKey}|${granularity}`}
        />
      </FramePanel>

      <FramePanel fit>
        <Breakdown inflows={breakdown.inflows} outflows={breakdown.outflows} />
      </FramePanel>
    </Frame>
  )
}
