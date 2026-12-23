import type { ReactNode } from "react"
import { cn } from "cn"

import { Badge } from "@/components/reui/badge"

import {
  formatBatches,
  formatPP,
  formatPercent,
  formatRate,
  reserveGap,
  type BreakdownLine,
  type CashflowStats,
} from "./cashflow"
import type { Range } from "./data"
import { CAP_BOX, CAP_TRUNCATE, TrendBadge } from "./value-faces"

// Hairlines: 2×2 on a phone（2026-12-22 手机适配）, closing cash over the other
// three from @xl, one row from @4xl. Static literals so Tailwind sees every edge.
const EDGES = [
  "border-b border-e @xl:border-e-0 @xl:col-span-3 @3xl:col-span-1 @3xl:border-e @3xl:border-b-0",
  "border-b @xl:border-e @xl:border-b-0",
  "border-e",
  "",
]

function Stat({
  label,
  value,
  badge,
  meta,
  focal = false,
  edge,
}: {
  label: string
  value: ReactNode
  badge?: ReactNode
  meta: string
  focal?: boolean
  edge: string
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-3 px-(--frame-panel-px) py-(--frame-panel-py)",
        edge
      )}
    >
      <span className="text-muted-foreground flex h-5 items-center text-sm">
        <span className={CAP_BOX}>{label}</span>
      </span>
      <span
        className={cn(
          "flex flex-wrap items-center gap-x-2.5 gap-y-0.5",
          focal ? "min-h-8" : "min-h-7"
        )}
      >
        <span
          className={cn(
            "font-semibold tracking-tight whitespace-nowrap tabular-nums",
            focal ? "text-2xl @xl:text-3xl" : "text-xl",
            CAP_BOX
          )}
        >
          {value}
        </span>
        {badge}
      </span>
      <span className="text-muted-foreground flex min-h-4 min-w-0 items-start text-xs leading-snug tabular-nums">
        <span className="min-w-0 break-words">{meta}</span>
      </span>
    </div>
  )
}

export function StatStrip({
  stats,
  range,
}: {
  stats: CashflowStats
  range: Range
}) {
  return (
    <div className="grid grid-cols-2 @xl:grid-cols-3 @3xl:grid-cols-4 @4xl:grid-cols-[minmax(0,1.35fr)_repeat(3,minmax(0,1fr))]">
      <Stat
        focal
        edge={EDGES[0]}
        label={`${range.label}合格率`}
        value={formatRate(stats.closing)}
        badge={
          <TrendBadge
            label={formatPP(stats.closingChange)}
            rising={stats.closingChange >= 0}
            good={stats.closingChange >= 0}
          />
        }
        meta={`基准 ${formatRate(stats.opening)} · ${stats.openedOn}`}
      />
      <Stat
        edge={EDGES[1]}
        label="批次净变化"
        value={formatBatches(stats.net)}
        badge={
          stats.priorNet === 0 ? (
            <Badge variant="outline">—</Badge>
          ) : (
            <TrendBadge
              label={formatBatches(stats.netDelta)}
              rising={stats.netDelta >= 0}
              good={stats.netDelta >= 0}
            />
          )
        }
        meta={`${formatBatches(stats.priorNet)} ${range.prior}`}
      />
      <Stat
        edge={EDGES[2]}
        label="月均不合格"
        value={formatBatches(stats.burn)}
        badge={
          stats.burnChange === 0 ? (
            <Badge variant="outline">持平 0.0%</Badge>
          ) : (
            <TrendBadge
              label={formatPercent(stats.burnChange)}
              rising={stats.burnChange > 0}
              good={stats.burnChange < 0}
            />
          )
        }
        meta={`${stats.coverage.toFixed(0)}% 的月份达标`}
      />
      <Stat
        edge={EDGES[3]}
        label="最低点"
        value={formatRate(stats.low.balance)}
        meta={`${stats.low.when}，${reserveGap(stats.headroom)}`}
      />
    </div>
  )
}

/** Whole percents that always add to 100: the largest remainders round up. */
function sharesOf(fractions: number[]) {
  if (!fractions.some((fraction) => Number.isFinite(fraction) && fraction > 0)) {
    return fractions.map(() => 0)
  }
  const raw = fractions.map((fraction) => fraction * 100)
  const shares = raw.map(Math.floor)
  const order = raw
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest)
  let left = 100 - shares.reduce((sum, share) => sum + share, 0)
  for (const { index } of order) {
    if (left <= 0) break
    shares[index] += 1
    left -= 1
  }
  return shares
}

// Line items step down in tone inside each side, largest first.
const SHADES = {
  inflow: [
    "bg-(--color-inflow)",
    "bg-(--color-inflow)/60",
    "bg-(--color-inflow)/35",
  ],
  outflow: [
    "bg-(--color-outflow)",
    "bg-(--color-outflow)/60",
    "bg-(--color-outflow)/35",
  ],
}

/** 批次数用「批」，不合格原因按失败项逐条计数，必须用「项」。 */
const formatAmount = (value: number, unit: "批" | "项") =>
  unit === "项"
    ? `${Math.round(value).toLocaleString("zh-CN")} 项`
    : formatBatches(value)

function Side({
  title,
  lines,
  shades,
  byRate = false,
  unit = "批",
}: {
  title: string
  lines: BreakdownLine[]
  shades: string[]
  /** 材料类别栏按合格率展示（行值=类别合格率，尾部=该类别批次数）。 */
  byRate?: boolean
  /** 批次数 = 批；不合格原因按失败项计数 = 项。 */
  unit?: "批" | "项"
}) {
  // 合格率栏行尾展示的是各类别总批数（batches），合计与色带按同一口径，
  // 否则顶部合计是合格批之和、行尾之和是总批数，两者对不上。
  const metricOf = (line: BreakdownLine) =>
    byRate ? (line.batches ?? line.amount) : line.amount
  const total = lines.reduce((sum, line) => sum + metricOf(line), 0)
  const shares = sharesOf(lines.map((line) => metricOf(line) / total))
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3">
      <span className="flex h-5 items-center justify-between gap-3 text-sm">
        <span className={cn("text-muted-foreground", CAP_BOX)}>{title}</span>
        <span className={cn("font-medium tabular-nums", CAP_BOX)}>
          {formatAmount(total, unit)}
        </span>
      </span>
      {/* The share bar: one segment per line item, sized by its amount. */}
      <span aria-hidden="true" className="flex h-1.5 gap-1">
        {lines.map((line, index) => (
          <span
            key={line.key}
            className={cn("basis-0 rounded-full", shades[index])}
            style={{ flexGrow: metricOf(line) }}
          />
        ))}
      </span>
      <ul className="flex flex-col gap-2">
        {lines.map((line, index) => (
          <li key={line.key} className="flex h-5 items-center gap-2 text-sm">
            <span
              aria-hidden="true"
              className={cn("size-2 shrink-0 rounded-full", shades[index])}
            />
            <span className={cn("flex-1", CAP_TRUNCATE)}>{line.label}</span>
            <span className={cn("font-medium tabular-nums", CAP_BOX)}>
              {byRate
                ? line.rate == null
                  ? "—"
                  : formatRate(line.rate)
                : formatAmount(line.amount, unit)}
            </span>
            <span
              className={cn(
                "text-muted-foreground text-end text-xs tabular-nums",
                byRate ? "w-14" : "w-9",
                CAP_BOX
              )}
            >
              {byRate
                ? line.batches
                  ? formatBatches(line.batches)
                  : "—"
                : `${shares[index]}%`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Breakdown({
  inflows,
  outflows,
}: {
  inflows: BreakdownLine[]
  outflows: BreakdownLine[]
}) {
  return (
    <div className="grid gap-x-10 gap-y-6 @3xl:grid-cols-2">
      <Side
        title="材料类别合格率"
        lines={inflows}
        shades={SHADES.inflow}
        byRate
      />
      <Side
        title="不合格原因"
        lines={outflows}
        shades={SHADES.outflow}
        unit="项"
      />
    </div>
  )
}