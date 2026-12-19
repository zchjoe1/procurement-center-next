import { cn } from "cn"

import { type SeriesKey } from "./data"
import {
  formatCount,
  formatDayMonth,
  formatMoney,
  formatMonthShort,
  formatShare,
  formatUsdCompact,
} from "./format"
import { type Summary } from "./revenue-view"
import { CAP_BOX, CAP_TRUNCATE, ChangeBadge, SeriesMark } from "./value-faces"

function Stat({
  label,
  value,
  change,
  note,
  series,
  shown,
  focal = false,
}: {
  label: string
  value: string
  change: number | null
  note: string
  /** The line this figure totals: its key trails the label, greyed while
   *  the line is off. */
  series?: SeriesKey
  shown: SeriesKey[]
  /** The one figure the strip leads with: a size up, on the same baseline. */
  focal?: boolean
}) {
  return (
    // Each cell pads itself, so the dividers run the panel's full height.
    <div className="flex min-w-0 flex-col gap-1 px-(--frame-panel-px) py-(--frame-panel-py) even:border-s nth-[n+3]:border-t @3xl:not-first:border-s @3xl:nth-[n+3]:border-t-0">
      <dt className="text-muted-foreground flex h-5 min-w-0 items-center gap-2 text-sm">
        <span className={cn("min-w-0", CAP_TRUNCATE)}>{label}</span>
        {series ? (
          <SeriesMark series={series} off={!shown.includes(series)} />
        ) : null}
      </dt>
      <dd className="flex min-w-0 flex-col gap-3">
        {/* Values sit on the row's floor, so every tile shares a baseline */}
        <span className="flex h-8 items-end">
          <span
            className={cn(
              "font-semibold tracking-tight tabular-nums",
              focal ? "text-3xl @3xl:text-4xl" : "text-2xl",
              CAP_BOX
            )}
          >
            {value}
          </span>
        </span>
        {/* A narrow tile stacks its note under the change, so neither cuts */}
        <span className="text-muted-foreground flex min-w-0 flex-col items-start gap-1 text-xs tabular-nums @md:h-5 @md:flex-row @md:items-center @md:gap-1.5">
          <ChangeBadge change={change} />
          <span className="flex h-4 max-w-full min-w-0 items-center">
            <span className={CAP_TRUNCATE}>{note}</span>
          </span>
        </span>
      </dd>
    </div>
  )
}

export function StatStrip({
  summary,
  shown,
}: {
  summary: Summary
  shown: SeriesKey[]
}) {
  const { totals, baseline, change, peak } = summary
  const peakWhen =
    peak.unit === "day"
      ? `on ${formatDayMonth(peak.start)}`
      : `in ${formatMonthShort(peak.start)}`

  return (
    <dl className="grid grid-cols-2 @3xl:grid-cols-4">
      <Stat
        focal
        label="Net Revenue"
        series="net"
        shown={shown}
        value={formatUsdCompact(totals.net)}
        change={change.net}
        note={`from ${formatUsdCompact(baseline.net)}`}
      />
      <Stat
        label="Subscriptions"
        series="subscriptions"
        shown={shown}
        value={formatUsdCompact(totals.subscriptions)}
        change={change.subscriptions}
        note={`${formatShare(totals.subscriptions, totals.net)} of net`}
      />
      <Stat
        label="One-Time"
        series="oneTime"
        shown={shown}
        value={formatUsdCompact(totals.oneTime)}
        change={change.oneTime}
        note={`Peak ${formatUsdCompact(peak.period.oneTime)} ${peakWhen}`}
      />
      <Stat
        label="Orders"
        shown={shown}
        value={formatCount(totals.orders)}
        change={change.orders}
        note={`${formatMoney(totals.net / Math.max(1, totals.orders))} per order`}
      />
    </dl>
  )
}