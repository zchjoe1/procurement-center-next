"use client"

/**
 * Revenue Trend: net revenue and its subscription and one-time streams as
 * lines over a dashed baseline, under a strip of range totals, with range,
 * baseline, series and running-total controls. Customize: buildDays in data.
 */
import { useDeferredValue, useEffect, useState } from "react"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { cn } from "cn"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"

import { ChartToolbar, type ChartActions } from "./chart-toolbar"
import {
  AS_OF,
  compareMeta,
  DEFAULT_VIEW,
  rangeOf,
  SERIES_ORDER,
  type ViewState,
} from "./data"
import {
  formatClock,
  formatCount,
  formatDay,
  formatDayMonth,
  formatMoney,
  formatMonthYear,
  formatUsdCompact,
} from "./format"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON, UI_ICONS } from "./icons"
import { PlotToolbar } from "./plot-toolbar"
import { RevenuePlot } from "./revenue-plot"
import { compareOf, pointsOf, summaryOf, type Point } from "./revenue-view"
import { StatStrip } from "./stat-strip"
import { CAP_BOX } from "./value-faces"

// A refresh holds its pending state this long before the redraw lands.
const REFRESH_MS = 900

function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

/** One row per bucket in whole dollars, beside the baseline it is read
 *  against; the open bucket is flagged as still running. */
function csvOf(points: Point[]) {
  const header = [
    "period_start",
    "net_usd",
    "subscriptions_usd",
    "one_time_usd",
    "orders",
    "baseline_start",
    "baseline_net_usd",
    "in_progress",
  ]
  const lines = points.map((point) =>
    [
      point.key,
      Math.round(point.period.net),
      Math.round(point.period.subscriptions),
      Math.round(point.period.oneTime),
      Math.round(point.period.orders),
      new Date(point.compareStart)
        .toISOString()
        .slice(0, point.unit === "day" ? 10 : 7),
      Math.round(point.compare.net),
      point.open,
    ].join(",")
  )
  return [header.join(","), ...lines].join("\n")
}

function summaryText(view: ViewState, points: Point[]) {
  const { totals, baseline, change } = summaryOf(points)
  const { phrase } = compareMeta(compareOf(view))
  const delta =
    change.net === null
      ? "with no baseline"
      : `${change.net >= 0 ? "up" : "down"} ${Math.abs(change.net * 100).toFixed(1)}% on ${phrase} (${formatUsdCompact(baseline.net)})`
  return [
    `Revenue, ${rangeOf(view.range).caption} to ${formatDayMonth(AS_OF)} ${formatClock(AS_OF)} UTC: ${formatUsdCompact(totals.net)} net, ${delta}.`,
    `Subscriptions ${formatUsdCompact(totals.subscriptions)}, one-time ${formatUsdCompact(totals.oneTime)}, ${formatCount(totals.orders)} orders.`,
  ].join(" ")
}

async function copySummary(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success("Summary copied", {
      icon: TOAST_SUCCESS_ICON,
      description: text,
    })
  } catch {
    toast.error("Copy failed", {
      icon: TOAST_ERROR_ICON,
      description: "The browser blocked clipboard access.",
    })
  }
}

export function Chart() {
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW)
  // The controls paint at once; the plot redraws right behind them.
  const plotView = useDeferredValue(view)
  const [refreshing, setRefreshing] = useState(false)
  const [revision, setRevision] = useState(0)
  // Every refresh lands fresh data, so the stamp follows the revision.
  const updated = revision === 0 ? "2 min ago" : "just now"
  const range = rangeOf(view.range)
  const compare = compareOf(view)
  const points = pointsOf(view.range, compare)
  const patch = (next: Partial<ViewState>) =>
    setView((current) => ({ ...current, ...next }))

  // The refresh lands after a short pending beat.
  useEffect(() => {
    // Frozen demo guard: ?demo=frozen pins the demo, so no timer starts.
    if (document.documentElement.dataset.demo === "frozen") return
    if (!refreshing) return
    const timer = window.setTimeout(() => {
      setRefreshing(false)
      setRevision((current) => current + 1)
    }, REFRESH_MS)
    return () => window.clearTimeout(timer)
  }, [refreshing])

  const canReset =
    view.range !== DEFAULT_VIEW.range ||
    view.compare !== DEFAULT_VIEW.compare ||
    view.mode !== DEFAULT_VIEW.mode ||
    view.shown.length !== SERIES_ORDER.length

  const actions: ChartActions = {
    refresh: () => {
      // A frozen demo lands the refresh at once, with no pending timer.
      if (document.documentElement.dataset.demo === "frozen") {
        setRevision((current) => current + 1)
        return
      }
      setRefreshing(true)
    },
    exportCsv: () => {
      download(
        `revenue-${view.range}-${new Date(AS_OF).toISOString().slice(0, 10)}.csv`,
        csvOf(points),
        "text/csv"
      )
      toast.success("Revenue exported", {
        icon: TOAST_SUCCESS_ICON,
        description: `${points.length} ${range.unit === "day" ? "days" : "months"} as CSV, ${range.caption}.`,
      })
    },
    copySummary: () => void copySummary(summaryText(view, points)),
    resetView: () => setView(DEFAULT_VIEW),
  }

  // The baseline alone plots nothing: it is net revenue's.
  const plotted = plotView.shown.some((key) => key !== "compare")
  // From the deferred view only, so the urgent render leaves the plot alone.
  const plotRange = rangeOf(plotView.range)
  const plotLabel = `Revenue ${plotView.mode === "cumulative" ? "running total" : plotRange.unit === "day" ? "per day" : "per month"}, ${plotRange.caption}`

  return (
    <Frame
      stacked
      spacing="default"
      className="@container w-full max-w-5xl min-w-0"
    >
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-px">
          <FrameTitle>Revenue Trend</FrameTitle>
          <FrameDescription>All plans, {range.caption}</FrameDescription>
        </div>
        <ChartToolbar
          range={view.range}
          onRangeChange={(next) => patch({ range: next })}
          compare={compare}
          onCompareChange={(next) => patch({ compare: next })}
          refreshing={refreshing}
          canReset={canReset}
          actions={actions}
        />
      </FrameHeader>

      <FramePanel className="p-0">
        <StatStrip summary={summaryOf(points)} shown={view.shown} />
      </FramePanel>

      <FramePanel className="flex flex-col gap-6">
        <PlotToolbar
          range={view.range}
          compare={compare}
          shown={view.shown}
          onShownChange={(next) => patch({ shown: next })}
          mode={view.mode}
          onModeChange={(next) => patch({ mode: next })}
        />
        {plotted ? (
          <RevenuePlot view={plotView} revision={revision} label={plotLabel} />
        ) : (
          // Held at the plot's height, so nothing below moves; flex-none, or
          // the column's zero basis outranks the height.
          <Empty className="h-72 flex-none">
            <EmptyHeader>
              <EmptyMedia variant="icon">{UI_ICONS.empty}</EmptyMedia>
              <EmptyTitle>No Series Shown</EmptyTitle>
              <EmptyDescription>
                Switch a series on to plot revenue.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => patch({ shown: SERIES_ORDER })}
              >
                Show all
              </Button>
            </EmptyContent>
          </Empty>
        )}
        <ul className="sr-only">
          {points.map((point) => (
            <li key={point.key}>
              {point.unit === "day"
                ? formatDay(point.start)
                : formatMonthYear(point.start)}
              : {formatMoney(point.period.net)} net,{" "}
              {formatMoney(point.period.subscriptions)} subscriptions,{" "}
              {formatMoney(point.period.oneTime)} one-time
              {point.open ? ", in progress" : ""}
            </li>
          ))}
        </ul>
      </FramePanel>

      <FrameFooter className="text-muted-foreground flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        <span className="flex h-4 items-center gap-2">
          <span
            aria-hidden="true"
            className="bg-success size-1.5 shrink-0 rounded-full"
          />
          <span className={CAP_BOX}>Updated {updated}</span>
          <span
            aria-hidden="true"
            className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"
          />
          {/* Why each line ends in a dashed segment and a ring */}
          <span className={cn("tabular-nums", CAP_BOX)}>
            {range.unit === "day" ? "Today" : "This month"} counts to{" "}
            {formatClock(AS_OF)} UTC
          </span>
        </span>
        <span className="flex h-4 items-center">
          <span className={CAP_BOX}>USD, net of refunds</span>
        </span>
      </FrameFooter>
    </Frame>
  )
}