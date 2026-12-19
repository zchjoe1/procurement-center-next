import { memo } from "react"
import { cn } from "cn"

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"

import {
  FY_START,
  KPI_BY_ID,
  KPIS,
  monthLabel,
  monthShort,
  type KpiId,
} from "./data"
import { DotTrend, TREND_SWATCH, type TrendKey } from "./dot-trend"
import { formatChange, formatKpi, formatPace } from "./format"
import { useGridView } from "./grid-context"
import { baseMonthOf, type Compare, type Move, type SplitBy } from "./model"
import { CAP_BOX, CAP_TRUNCATE, HATCH, PACE_LABEL } from "./value-faces"

export const SPLIT_ITEMS: { value: SplitBy; label: string }[] = [
  { value: "store", label: "Store" },
  { value: "market", label: "Market" },
  { value: "region", label: "Region" },
]

/** Improving reads green and slipping red, at 4.5:1 on the header fill. */
const MOVE_TEXT: Record<Move, string> = {
  up: "text-emerald-700 dark:text-emerald-400",
  down: "text-red-700 dark:text-red-400",
  steady: "text-muted-foreground",
}

/** Dots tall in the band; every trend shares it, so the rule runs level. */
const BAND_ROWS = 10

/** "vs Sep" or "vs Oct 2025", the base the change reads against. */
export const baseLabel = (month: number, compare: Compare) =>
  compare === "mom"
    ? `vs ${monthShort(baseMonthOf(month, compare))}`
    : `vs ${monthLabel(baseMonthOf(month, compare))}`

/** Name, then the figure and its change, centred on their ink in the band. */
function Readout({
  trend,
  label,
  value,
  change,
  move,
  sr,
}: {
  trend: TrendKey | null
  label: string
  value: string
  change?: string
  move?: Move | null
  /** Said after the figure, for what its colour shows. */
  sr?: string
}) {
  const view = useGridView()
  return (
    <span className="flex h-16 min-w-0 flex-col justify-center gap-3 px-2">
      <span className="flex min-w-0 items-center gap-1.5">
        {trend ? (
          <span
            aria-hidden="true"
            className={cn("size-2 shrink-0 rounded-full", TREND_SWATCH[trend])}
          />
        ) : null}
        <span
          className={cn(
            CAP_TRUNCATE,
            "text-muted-foreground min-w-0 text-xs font-medium"
          )}
        >
          {label}
        </span>
      </span>
      {view.pending ? (
        <Skeleton className="h-4 w-16" />
      ) : (
        <span className="flex min-w-0 items-baseline gap-1.5 tabular-nums">
          <span
            className={cn(CAP_BOX, "text-foreground text-sm font-semibold")}
          >
            {value || "No sales"}
          </span>
          {change ? (
            <span
              className={cn(
                CAP_TRUNCATE,
                "min-w-0 text-xs font-medium",
                move ? MOVE_TEXT[move] : "text-muted-foreground"
              )}
            >
              {change}
            </span>
          ) : null}
          {sr ? <span className="sr-only">, {sr}</span> : null}
        </span>
      )}
    </span>
  )
}

/** The rule under the readout and the trend standing on the leaf headers. */
function Band({
  trend,
  label,
  values,
  format,
}: {
  trend: TrendKey
  label: string
  values: (number | null)[]
  format: (value: number) => string
}) {
  const view = useGridView()
  return (
    <div className="border-t">
      <DotTrend
        trend={trend}
        label={label}
        values={view.pending ? values.map(() => null) : values}
        picked={view.month - FY_START}
        format={format}
        onPick={view.onPickMonth}
        rows={BAND_ROWS}
      />
    </div>
  )
}

export const KpiHeader = memo(function KpiHeader({ id }: { id: KpiId }) {
  const view = useGridView()
  const label = KPI_BY_ID.get(id)?.label ?? id
  const reading = view.total.kpis[id]
  return (
    <div className="flex flex-col font-normal">
      <Readout
        trend={id}
        label={label}
        value={formatKpi(id, reading.value)}
        change={formatChange(id, reading.change)}
        move={reading.move}
      />
      <Band
        trend={id}
        label={label}
        values={reading.trend}
        format={(value) => formatKpi(id, value)}
      />
    </div>
  )
})

export const GoalHeader = memo(function GoalHeader() {
  const view = useGridView()
  const goal = view.total.goal
  return (
    <div className="flex flex-col font-normal">
      <Readout
        trend="goal"
        label="Goal"
        value={goal ? formatPace(goal.pace) : "No goal"}
        sr={goal ? PACE_LABEL[goal.band] : undefined}
      />
      <Band
        trend="goal"
        label="Goal pace"
        values={view.series.pace}
        format={formatPace}
      />
    </div>
  )
})

export const MomentumHeader = memo(function MomentumHeader() {
  const view = useGridView()
  const momentum = view.total.momentum
  const scored = momentum.moves.filter((item) => item.move !== null).length
  return (
    <div className="flex flex-col font-normal">
      <Readout
        trend="momentum"
        label="KPIs Up"
        value={scored ? `${momentum.up} of ${scored}` : "None"}
        change={
          momentum.change === null
            ? ""
            : momentum.change > 0
              ? `+${momentum.change}`
              : momentum.change < 0
                ? `-${-momentum.change}`
                : "0"
        }
        move={
          momentum.change === null
            ? null
            : momentum.change > 0
              ? "up"
              : momentum.change < 0
                ? "down"
                : "steady"
        }
      />
      <Band
        trend="momentum"
        label="KPIs up"
        values={view.series.up}
        format={(value) => `${value} of ${scored || KPIS.length} up`}
      />
    </div>
  )
})

/** The leading group: the split picker on one line, over the same rule. */
export const SplitHeader = memo(function SplitHeader() {
  const view = useGridView()
  return (
    <div className="flex flex-col font-normal">
      <div className="flex h-16 items-center justify-between gap-3 px-2">
        <span
          id="dga16-split-label"
          className={cn(
            CAP_BOX,
            "text-muted-foreground text-xs font-medium whitespace-nowrap"
          )}
        >
          Split by
        </span>
        <Select
          value={view.split}
          items={SPLIT_ITEMS}
          onValueChange={(value) => {
            const next = SPLIT_ITEMS.find((item) => item.value === value)
            if (next) view.onSplitChange(next.value)
          }}
        >
          <SelectTrigger
            size="sm"
            aria-labelledby="dga16-split-label"
            className="w-28"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end" alignItemWithTrigger={false}>
            <SelectGroup>
              {SPLIT_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      {/* Content-box, so the rule sits level with the trends' own rule. */}
      <div
        className={cn("box-content border-t", HATCH)}
        style={{ height: BAND_ROWS * 4 }}
      />
    </div>
  )
})

/** The band's rule and its foot, carried across a column with no band. */
export function BandRules() {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-x-0 top-16 box-content border-y"
      style={{ height: BAND_ROWS * 4 }}
    />
  )
}