import type { ReactNode } from "react"
import { cn } from "cn"

import { Separator } from "@/components/ui/separator"

import {
  AS_OF,
  compareMeta,
  type CompareKey,
  type Mode,
  type SeriesKey,
} from "./data"
import {
  changeOf,
  formatClock,
  formatCount,
  formatDay,
  formatDayMonth,
  formatMoney,
  formatMonthYear,
  formatShare,
  moneyFormatFor,
} from "./format"
import { type Point } from "./revenue-view"
import {
  CAP_BOX,
  CAP_TRUNCATE,
  ChangeBadge,
  chartConfig,
  SeriesMark,
} from "./value-faces"

function ReadoutRow({
  label,
  value,
  note,
}: {
  label: ReactNode
  value: string
  note?: string
}) {
  return (
    <span className="text-muted-foreground flex h-4 items-center gap-2">
      <span className="flex min-w-0 flex-1 items-center gap-1.5">{label}</span>
      <span
        className={cn(
          "text-foreground font-mono font-medium tabular-nums",
          CAP_BOX
        )}
      >
        {value}
      </span>
      {note !== undefined ? (
        <span className={cn("w-14 text-end tabular-nums", CAP_BOX)}>
          {note}
        </span>
      ) : null}
    </span>
  )
}

function SeriesLabel({
  series,
  shown,
  children,
}: {
  series: SeriesKey
  shown: boolean
  children: ReactNode
}) {
  return (
    <>
      <SeriesMark series={series} off={!shown} />
      <span className={CAP_TRUNCATE}>{children}</span>
    </>
  )
}

const whenOf = (start: number, unit: Point["unit"]) =>
  unit === "day" ? formatDay(start) : formatMonthYear(start)

// The hover readout: net against the baseline, its streams, the baseline and
// orders; every row stays while a series is off, so the card keeps its shape.
export function RevenueReadout({
  point,
  mode,
  compare,
  shown,
}: {
  point: Point
  mode: Mode
  compare: CompareKey
  shown: SeriesKey[]
}) {
  const running = mode === "cumulative"
  const value = running ? point.running : point.period
  const baseline = running ? point.compareRunning : point.compare
  const money = moneyFormatFor(Math.max(value.net, baseline.net))

  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="flex flex-col gap-1">
        <span className="flex h-4 items-center justify-between gap-3">
          <span className={cn("font-medium tabular-nums", CAP_BOX)}>
            {running ? "Through " : ""}
            {whenOf(point.start, point.unit)}
          </span>
          {point.open ? (
            <span className={cn("text-muted-foreground tabular-nums", CAP_BOX)}>
              To {formatClock(AS_OF)} UTC
            </span>
          ) : null}
        </span>
        <span className="flex h-5 items-center gap-1.5">
          <span className={cn("text-sm font-semibold tabular-nums", CAP_BOX)}>
            {money(value.net)}
          </span>
          <span className={cn("text-muted-foreground", CAP_BOX)}>
            {running ? "net to date" : "net revenue"}
          </span>
          <span className="ms-auto">
            <ChangeBadge change={changeOf(value.net, baseline.net)} />
          </span>
        </span>
      </div>
      <Separator />
      <div className="flex flex-col gap-1">
        <ReadoutRow
          label={
            <SeriesLabel
              series="subscriptions"
              shown={shown.includes("subscriptions")}
            >
              {chartConfig.subscriptions.label}
            </SeriesLabel>
          }
          value={money(value.subscriptions)}
          note={formatShare(value.subscriptions, value.net)}
        />
        <ReadoutRow
          label={
            <SeriesLabel series="oneTime" shown={shown.includes("oneTime")}>
              {chartConfig.oneTime.label}
            </SeriesLabel>
          }
          value={money(value.oneTime)}
          note={formatShare(value.oneTime, value.net)}
        />
      </div>
      <Separator />
      <div className="flex flex-col gap-1">
        <ReadoutRow
          label={
            <SeriesLabel series="compare" shown={shown.includes("compare")}>
              {compareMeta(compare).label}
            </SeriesLabel>
          }
          value={money(baseline.net)}
          note={
            point.unit === "day"
              ? formatDayMonth(point.compareStart)
              : String(new Date(point.compareStart).getUTCFullYear())
          }
        />
        <ReadoutRow
          label={
            <span className={CAP_TRUNCATE}>
              {running ? "Orders to date" : "Orders"}
            </span>
          }
          value={formatCount(value.orders)}
          note={`${formatMoney(value.net / Math.max(1, value.orders))} avg`}
        />
      </div>
    </div>
  )
}