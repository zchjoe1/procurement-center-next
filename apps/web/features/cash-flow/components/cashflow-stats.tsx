import type { ReactNode } from "react"
import { Activity, Flame, TriangleAlert, Wallet } from "lucide-react"
import { cn } from "cn"

import { Frame, FrameHeader, FramePanel } from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"

import {
  formatMoney,
  formatPercent,
  formatSigned,
  reserveGap,
  type BreakdownLine,
  type CashflowStats,
} from "./cashflow"
import type { Range } from "./data"
import { CAP_BOX, CAP_TRUNCATE, TrendBadge } from "./value-faces"

function KpiStat({
  label,
  icon,
  tone,
  value,
  badge,
  meta,
}: {
  label: string
  icon: ReactNode
  tone: string
  value: ReactNode
  badge?: ReactNode
  meta: string
}) {
  return (
    <Frame dense className="min-w-0">
      <FrameHeader className="flex-row items-center gap-2">
        <IconTile variant="soft" size="sm" className={tone} aria-hidden="true">
          {icon}
        </IconTile>
        <span className={cn("min-w-0 truncate text-xs text-foreground/70", CAP_BOX)}>
          {label}
        </span>
      </FrameHeader>
      <FramePanel className="flex flex-col gap-2 py-3.5">
        <span className="flex h-7 min-w-0 items-center gap-2.5">
          <span
            className={cn(
              "text-2xl font-semibold tracking-tight tabular-nums",
              CAP_BOX
            )}
          >
            {value}
          </span>
          {badge}
        </span>
        <span className="flex h-4 min-w-0 items-center text-xs text-muted-foreground tabular-nums">
          <span className={CAP_TRUNCATE}>{meta}</span>
        </span>
      </FramePanel>
    </Frame>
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
    <div className="grid gap-2 @2xl:grid-cols-2 @5xl:grid-cols-4">
      <KpiStat
        label="Closing Cash"
        icon={<Wallet />}
        tone="text-success"
        value={formatMoney(stats.closing)}
        badge={
          <TrendBadge
            label={formatPercent(stats.closingChange)}
            rising={stats.closingChange >= 0}
            good={stats.closingChange >= 0}
          />
        }
        meta={`From ${formatMoney(stats.opening)} on ${stats.openedOn}`}
      />
      <KpiStat
        label="Net Cash Flow"
        icon={<Activity />}
        tone="text-info"
        value={formatSigned(stats.net)}
        badge={
          <TrendBadge
            label={formatSigned(stats.netDelta)}
            rising={stats.netDelta >= 0}
            good={stats.netDelta >= 0}
          />
        }
        meta={`${formatSigned(stats.priorNet)} ${range.prior}`}
      />
      <KpiStat
        label="Gross Burn"
        icon={<Flame />}
        tone="text-warning"
        value={
          <>
            {formatMoney(stats.burn)}
            <span className="text-sm font-normal tracking-normal text-muted-foreground">
              /mo
            </span>
          </>
        }
        badge={
          <TrendBadge
            label={formatPercent(stats.burnChange)}
            rising={stats.burnChange >= 0}
            good={stats.burnChange < 0}
          />
        }
        meta={`${stats.cover.toFixed(1)} months of cash cover`}
      />
      <KpiStat
        label="Low Point"
        icon={<TriangleAlert />}
        tone="text-destructive"
        value={formatMoney(stats.low.balance)}
        meta={`${stats.low.when}, ${reserveGap(stats.headroom)} reserve`}
      />
    </div>
  )
}

/** Whole percents that always add to 100: the largest remainders round up. */
function sharesOf(fractions: number[]) {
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

function Side({
  title,
  lines,
  shades,
}: {
  title: string
  lines: BreakdownLine[]
  shades: string[]
}) {
  const total = lines.reduce((sum, line) => sum + line.amount, 0)
  const shares = sharesOf(lines.map((line) => line.amount / total))
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3">
      <span className="flex h-5 items-center justify-between gap-3 text-sm">
        <span className={cn("text-muted-foreground", CAP_BOX)}>{title}</span>
        <span className={cn("font-medium tabular-nums", CAP_BOX)}>
          {formatMoney(total)}
        </span>
      </span>
      {/* The share bar: one segment per line item, sized by its amount. */}
      <span aria-hidden="true" className="flex h-1.5 gap-1">
        {lines.map((line, index) => (
          <span
            key={line.key}
            className={cn("basis-0 rounded-full", shades[index])}
            style={{ flexGrow: line.amount }}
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
              {formatMoney(line.amount)}
            </span>
            <span
              className={cn(
                "w-9 text-end text-xs text-muted-foreground tabular-nums",
                CAP_BOX
              )}
            >
              {shares[index]}%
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
      <Side title="Cash In" lines={inflows} shades={SHADES.inflow} />
      <Side title="Cash Out" lines={outflows} shades={SHADES.outflow} />
    </div>
  )
}
