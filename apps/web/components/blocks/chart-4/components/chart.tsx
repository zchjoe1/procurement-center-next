"use client"

/**
 * Balance Tracker: an account's daily closing balance over a picked range,
 * with its high and low marked, a benchmark and an average to compare, and
 * a header toolbar for range, refresh, layers and export.
 */
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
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
import { toast } from "sonner"

import { BalancePlot } from "./balance-plot"
import { ChartToolbar, type ChartActions } from "./chart-toolbar"
import {
  AS_OF,
  CHART_CONFIG,
  DEFAULT_VIEW,
  LIVE_QUOTES,
  type RangeKey,
  type ViewState,
} from "./data"
import {
  formatDay,
  formatFullDay,
  formatPoints,
  formatSignedPercent,
  formatSignedUsd,
  formatUsd,
} from "./format"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON, UI_ICONS } from "./icons"
import { rangeOf, rangeRows, rangeStats, type BalanceRow } from "./range-view"
import {
  ACCENT_SCOPE,
  accentStyle,
  AverageKey,
  CAP_BOX,
  ChangeBadge,
  DotSeparator,
  Fact,
  SeriesKeyMark,
} from "./value-faces"

/** A refresh holds its pending state this long before the quote lands. */
const REFRESH_MS = 700

const sameView = (a: ViewState, b: ViewState) =>
  a.range === b.range &&
  a.benchmark === b.benchmark &&
  a.markers === b.markers &&
  a.average === b.average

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

/** The range's closes as a table, the benchmark only while it is shown. */
function tableOf(rows: BalanceRow[], benchmark: boolean, delimiter: string) {
  const header = ["月份", "采购额 (万元)", "环比 (万元)"]
  if (benchmark) header.push("对比上期 (万元)")
  const lines = rows.map((row) => {
    const cells = [
      row.key,
      row.balance.toFixed(2),
      row.dayChange === null ? "" : row.dayChange.toFixed(2),
    ]
    if (benchmark) cells.push(row.benchmark.toFixed(2))
    return cells.join(delimiter)
  })
  return [header.join(delimiter), ...lines].join("\n")
}

function Stat({
  label,
  value,
  meta,
}: {
  label: string
  value: string
  meta: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 @2xl:px-(--frame-panel-px) @2xl:py-(--frame-panel-py) @2xl:not-first:border-s">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="flex min-w-0 flex-col gap-1.5">
        <span className="text-xl leading-none font-semibold tracking-tight tabular-nums">
          {value}
        </span>
        <Fact className="text-muted-foreground text-xs tabular-nums">
          {meta}
        </Fact>
      </dd>
    </div>
  )
}

function LegendItem({
  glyph,
  children,
}: {
  glyph: ReactNode
  children: string
}) {
  return (
    <li className="text-muted-foreground flex h-4 items-center gap-1.5">
      {glyph}
      <span className={CAP_BOX}>{children}</span>
    </li>
  )
}

export function Chart({
  series,
  title,
  description,
  metricLabel,
}: {
  /** 外部序列（如月度采购额）。不传则用模块自带的 demo 余额。 */
  series?: BalanceRow[]
  title?: string
  description?: string
  metricLabel?: string
} = {}) {
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW)
  const [quote, setQuote] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [synced, setSynced] = useState("数据已更新")
  // The picked line colour; null keeps each theme's violet.
  const [accent, setAccent] = useState<string | null>(null)

  // The toggle shows the new range at once; the closes follow in a
  // deferred render, so a year of points never holds the click.
  const shownRange = useDeferredValue(view.range)
  const range = rangeOf(shownRange)
  const rows = useMemo(() => {
    if (!series) return rangeRows(shownRange, LIVE_QUOTES[quote])
    // 外部序列是月度的：范围页签按「最后 N 个月」切，而不是按模块原来的天数。
    const limit =
      shownRange === "1m" ? 2 : shownRange === "3m" ? 3 : series.length
    return series.slice(-limit)
  }, [series, shownRange, quote])
  const stats = useMemo(() => rangeStats(rows), [rows])

  // The refresh lands after a short pending beat, with the next quote.
  useEffect(() => {
    if (!refreshing) return
    // Frozen demo guard: ?demo=frozen pins the demo, so no timer starts.
    if (document.documentElement.dataset.demo === "frozen") return
    const timer = window.setTimeout(() => {
      const next = (quote + 1) % LIVE_QUOTES.length
      setRefreshing(false)
      setQuote(next)
      setSynced("数据已更新")
      toast.success("Balance refreshed", {
        icon: TOAST_SUCCESS_ICON,
        description: `Latest quote ${formatUsd(LIVE_QUOTES[next])}.`,
      })
    }, REFRESH_MS)
    return () => window.clearTimeout(timer)
  }, [refreshing, quote])

  const patchView = (patch: Partial<ViewState>) =>
    setView((current) => ({ ...current, ...patch }))
  const changeRange = (next: RangeKey) => patchView({ range: next })

  const summary = `Portfolio balance ${formatUsd(stats.close)} on ${formatFullDay(AS_OF)}, ${formatSignedUsd(stats.change)} (${formatSignedPercent(stats.changeRatio)}) ${range.name} against ${formatSignedPercent(stats.benchmarkRatio)} for the benchmark. High ${formatUsd(stats.high.value)} on ${formatDay(stats.high.time)}, low ${formatUsd(stats.low.value)} on ${formatDay(stats.low.time)}.`

  const actions: ChartActions = {
    refresh: () => {
      // A frozen demo lands the refresh at once, with no pending timer.
      if (document.documentElement.dataset.demo === "frozen") {
        setQuote((current) => (current + 1) % LIVE_QUOTES.length)
        setSynced("数据已更新")
        return
      }
      setRefreshing(true)
    },
    downloadCsv: () => {
      const name = `portfolio-balance-${view.range}.csv`
      const url = URL.createObjectURL(
        new Blob([tableOf(rows, view.benchmark, ",")], { type: "text/csv" })
      )
      const link = document.createElement("a")
      link.href = url
      link.download = name
      link.click()
      URL.revokeObjectURL(url)
      toast.success("CSV downloaded", {
        icon: TOAST_SUCCESS_ICON,
        description: `${name}, ${rows.length} daily closes.`,
      })
    },
    copyData: () =>
      void copyText(
        tableOf(rows, view.benchmark, "\t"),
        "Data copied",
        `${rows.length} daily closes as a table, ready to paste.`
      ),
    copySummary: () =>
      void copyText(summary, "Summary copied", "Ready to paste."),
    resetView: () => setView(DEFAULT_VIEW),
  }

  const keyed = view.benchmark || view.average
  const chartLabel = `Daily closing balance ${range.name}, from ${formatUsd(stats.open)} to ${formatUsd(stats.close)}${
    view.benchmark ? ", with the benchmark as a dashed line" : ""
  }. Arrow keys move between days.`

  return (
    <Frame
      spacing="default"
      style={accentStyle(accent)}
      className={cn("w-full max-w-4xl min-w-0", ACCENT_SCOPE)}
    >
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {/* The basis wraps the toolbar below the title before the subtitle
            would truncate. */}
        <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
          <IconTile variant="frame" size="sm" aria-hidden="true">
            {UI_ICONS.wallet}
          </IconTile>
          <div className="flex min-w-0 flex-col gap-px">
            <FrameTitle role="heading" aria-level={3} className="truncate">
              {title ?? "Portfolio Balance"}
            </FrameTitle>
            <FrameDescription className="truncate">
              {description ?? "Individual brokerage account"}
            </FrameDescription>
          </div>
        </div>
        <ChartToolbar
          view={view}
          onRangeChange={changeRange}
          onViewChange={patchView}
          accent={accent}
          onAccentChange={setAccent}
          refreshing={refreshing}
          canReset={!sameView(view, DEFAULT_VIEW)}
          actions={actions}
        />
      </FrameHeader>

      <FramePanel className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="flex min-w-0 flex-col gap-2.5">
            <span className="text-muted-foreground text-sm">{metricLabel ?? "Market Value"}</span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-3xl leading-none font-semibold tracking-tight tabular-nums">
                {formatUsd(stats.close)}
              </span>
              <div className="flex items-center gap-2">
                <ChangeBadge ratio={stats.changeRatio} />
                <Fact className="text-muted-foreground text-xs tabular-nums">
                  {`${formatSignedUsd(stats.change)} ${range.name}`}
                </Fact>
              </div>
            </div>
          </div>
          {/* Keyed only once a second line joins the portfolio; from sm up
              the slot stays, so a layer toggle never moves the plot. */}
          <ul
            aria-label="Legend"
            aria-hidden={!keyed}
            className={cn(
              "flex flex-wrap items-center gap-x-4 gap-y-2 text-xs",
              !keyed && "invisible max-sm:hidden"
            )}
          >
            <LegendItem glyph={<SeriesKeyMark series="balance" />}>
              {CHART_CONFIG.balance.label}
            </LegendItem>
            {view.benchmark ? (
              <LegendItem glyph={<SeriesKeyMark series="benchmark" />}>
                {`${CHART_CONFIG.benchmark.label} ${formatSignedPercent(stats.benchmarkRatio)}`}
              </LegendItem>
            ) : null}
            {view.average ? (
              <LegendItem glyph={<AverageKey />}>均值</LegendItem>
            ) : null}
          </ul>
        </div>
        <BalancePlot
          rows={rows}
          range={shownRange}
          benchmark={view.benchmark}
          markers={view.markers}
          average={view.average}
          label={chartLabel}
        />
      </FramePanel>

      <FramePanel className="@container">
        <dl className="grid grid-cols-2 gap-5 @2xl:-mx-(--frame-panel-px) @2xl:-my-(--frame-panel-py) @2xl:grid-cols-4 @2xl:gap-0">
          <Stat
            label="最大回撤"
            value={formatSignedPercent(stats.drawdown.ratio)}
            meta={
              stats.drawdown.ratio < 0
                ? `${formatDay(stats.drawdown.peakTime)} 至 ${formatDay(stats.drawdown.troughTime)}`
                : "无回撤"
            }
          />
          <Stat
            label="对比上期"
            value={formatPoints(stats.changeRatio - stats.benchmarkRatio)}
            meta={`上期 ${formatSignedPercent(stats.benchmarkRatio)}`}
          />
          <Stat
            label="均值"
            value={formatUsd(stats.average)}
            meta={`${stats.days} 个月`}
          />
          <Stat
            label="最大月增"
            value={
              stats.bestDay ? formatSignedUsd(stats.bestDay.value) : "—"
            }
            meta={
              stats.bestDay ? formatFullDay(stats.bestDay.time) : "无增长"
            }
          />
        </dl>
      </FramePanel>

      <FrameFooter className="text-muted-foreground flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        <span className="flex min-w-0 items-center gap-1.5">
          <Fact>月度采购额</Fact>
          <DotSeparator />
          <Fact>万元</Fact>
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          <Fact className="tabular-nums">{`As of ${formatFullDay(AS_OF)}`}</Fact>
          <DotSeparator />
          <Fact>{refreshing ? "同步中" : "数据已更新"}</Fact>
        </span>
      </FrameFooter>
    </Frame>
  )
}