"use client"

/**
 * Inbound Leads: monthly or quarterly leads over a soft area fill against
 * last year in grey, with a trend line, a widget toolbar (grain, display,
 * accent, refresh, expand, export) and a legend footer. Customize: data.tsx.
 */
import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "cn"
import { toast } from "sonner"

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

import { ChartToolbar, type ChartActions } from "./chart-controls"
import { SeriesLegend, TrendLegend } from "./chart-legend"
import {
  defaultView,
  syncedAt,
  years as demoYears,
  type MonthLeads,
  type ViewState,
  type Years,
} from "./data"
import { ExpandedView } from "./expanded-view"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON, UI_ICONS } from "./icons"
import { LeadsPlot } from "./leads-plot"
import {
  buildSeriesViews,
  changeOf,
  download,
  seriesViews,
  summaryOf,
  tableOf,
  totals as demoTotals,
  totalsOf,
  yearChange,
} from "./series-views"
import { ACCENT_SCOPE, accentStyle } from "./value-faces"

const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

// A refresh holds its pending state this long before the redraw lands.
const REFRESH_MS = 900

const isDefaultView = (view: ViewState) =>
  view.granularity === defaultView.granularity &&
  view.compare === defaultView.compare &&
  view.curve === defaultView.curve &&
  view.trend === defaultView.trend &&
  Object.values(view.layers).every(Boolean)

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

export function Chart({
  data,
  years: activeYears = demoYears,
}: {
  /** 真数据：月度当期/上年同月金额（万元）；不传则保留原 demo。 */
  data?: MonthLeads[]
  years?: Years
} = {}) {
  const [view, setView] = useState<ViewState>(defaultView)
  const [accent, setAccent] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  // Closing the expanded view returns focus here, wherever it opened from.
  const expandRef = useRef<HTMLButtonElement>(null)
  const [refreshing, setRefreshing] = useState(false)
  // A new revision remounts the plot, so a refresh redraws it from scratch.
  const [revision, setRevision] = useState(0)
  const [synced, setSynced] = useState(syncedAt)
  // 无 prop 时原样走 demo；有 prop 时只换数据源，版式/动画/配色不变。
  const views = useMemo(
    () => (data ? buildSeriesViews(data) : seriesViews),
    [data]
  )
  const seriesView = views[view.granularity]
  const activeTotals = useMemo(
    () => (data ? totalsOf(data) : demoTotals),
    [data]
  )
  const activeChange = data ? changeOf(activeTotals) : yearChange
  const periods = `${seriesView.rows.length} 个${seriesView.unit === "month" ? "月" : "季度"}`
  const rising = activeChange >= 0

  // The refresh lands after a short pending beat.
  useEffect(() => {
    if (!refreshing) return
    // Frozen demo guard: ?demo=frozen pins the demo, so no timer starts.
    if (document.documentElement.dataset.demo === "frozen") return
    const timer = window.setTimeout(() => {
      setRefreshing(false)
      setRevision((current) => current + 1)
      setSynced("刚刚")
    }, REFRESH_MS)
    return () => window.clearTimeout(timer)
  }, [refreshing])

  const patchView = (patch: Partial<ViewState>) =>
    setView((current) => ({ ...current, ...patch }))

  const actions: ChartActions = {
    refresh: () => {
      // A frozen demo lands the refresh at once, with no pending timer.
      if (document.documentElement.dataset.demo === "frozen") {
        setRevision((current) => current + 1)
        setSynced("刚刚")
        return
      }
      setRefreshing(true)
    },
    expand: () => setExpanded(true),
    downloadCsv: () => {
      const name = `采购额-${activeYears.current}-${view.granularity}.csv`
      download(
        name,
        tableOf(seriesView, view.trend, ",", activeYears),
        "text/csv"
      )
      toast.success("CSV 已下载", {
        icon: TOAST_SUCCESS_ICON,
        description: `${name}，${periods}。`,
      })
    },
    copyData: () =>
      void copyText(
        tableOf(seriesView, view.trend, "\t", activeYears),
        "数据已复制",
        `${periods}，已整理成表格，可直接粘贴。`
      ),
    copySummary: () => {
      const summary = summaryOf(seriesView, {
        years: activeYears,
        totals: activeTotals,
        change: activeChange,
      })
      void copyText(summary, "摘要已复制", summary)
    },
    resetView: () => {
      setView(defaultView)
      setAccent(null)
    },
  }

  return (
    <Card
      style={accentStyle(accent)}
      className={cn("@container/leads w-full max-w-4xl min-w-0", ACCENT_SCOPE)}
    >
      <CardHeader>
        <CardTitle>月度采购额</CardTitle>
        <CardDescription className="col-start-1">
          <span className="flex items-center gap-1.5">
            <span
              className={cn(
                "inline-flex items-center gap-1 font-medium tabular-nums",
                rising ? "text-success" : "text-destructive"
              )}
            >
              {rising ? UI_ICONS.up : UI_ICONS.down}
              <span className="sr-only">{rising ? "上升" : "下降"}</span>
              {percent.format(Math.abs(activeChange))}
            </span>
            较 {activeYears.prior} · 发票日期口径 · 价税合计（万元）
          </span>
        </CardDescription>
        {/* A header too narrow for one toolbar row drops it onto its own. */}
        <CardAction className="col-start-1 row-span-1 row-start-3 mt-2 justify-self-start @2xl/card-header:col-start-2 @2xl/card-header:row-span-2 @2xl/card-header:row-start-1 @2xl/card-header:mt-0 @2xl/card-header:justify-self-end">
          <ChartToolbar
            view={view}
            onViewChange={patchView}
            accent={accent}
            onAccentChange={setAccent}
            refreshing={refreshing}
            expanded={expanded}
            expandRef={expandRef}
            canReset={accent !== null || !isDefaultView(view)}
            actions={actions}
          />
        </CardAction>
      </CardHeader>
      <CardContent>
        {/* Air above and below the plot, apart from the header and footer. */}
        <div className="mt-3 mb-2">
          <LeadsPlot
            key={`${view.granularity}-${revision}`}
            rows={seriesView.rows}
            curve={view.curve}
            compare={view.compare}
            trend={view.trend}
            layers={view.layers}
            years={activeYears}
          />
        </div>
        {/* A table ignores the 1px box sr-only sets, so a div clips it. */}
        <div className="sr-only">
          <table>
            <caption>
              按{seriesView.unit === "month" ? "月" : "季度"}采购额，发票日期口径 · 价税合计（万元），
              {activeYears.current} 年与 {activeYears.prior} 年
            </caption>
            <thead>
              <tr>
                <th scope="col">期间</th>
                <th scope="col">{activeYears.current}</th>
                <th scope="col">{activeYears.prior}</th>
              </tr>
            </thead>
            <tbody>
              {seriesView.rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.name}</th>
                  <td>{row.current}</td>
                  <td>{row.prior}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
      <CardFooter className="border-t">
        <div className="flex w-full flex-col items-start gap-3 @md/leads:flex-row @md/leads:items-center @md/leads:justify-between">
          <SeriesLegend
            compare={view.compare}
            years={activeYears}
            totals={activeTotals}
          />
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
            <TrendLegend
              trend={view.trend}
              view={seriesView}
              valueUnit={data ? "万元" : undefined}
            />
            {view.trend === "none" ? null : (
              <span
                aria-hidden="true"
                className="bg-muted-foreground/40 size-1 rounded-full"
              />
            )}
            <span>
              {data
                ? `数据截至 ${data[data.length - 1]?.name ?? ""}`
                : `更新于 ${synced}`}
            </span>
          </div>
        </div>
      </CardFooter>
      <ExpandedView
        open={expanded}
        onOpenChange={setExpanded}
        view={view}
        seriesView={seriesView}
        accent={accent}
        revision={revision}
        returnFocus={expandRef}
        years={activeYears}
      />
    </Card>
  )
}