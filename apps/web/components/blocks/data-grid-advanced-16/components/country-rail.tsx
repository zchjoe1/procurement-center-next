import { memo } from "react"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { type Row } from "@tanstack/react-table"
import { cn } from "cn"

import { COUNTRY_NAME } from "./data"
import { formatChange, formatKpi, formatPace } from "./format"
import { useGridView, useRailView } from "./grid-context"
import { UI_ICONS } from "./icons"
import type { GridRow, PaceBand } from "./model"
import { CAP_TRUNCATE, CountryFlag, PACE_LABEL } from "./value-faces"

/** The pace figure in its band's hue, 700 on white so it reads at 4.5:1. */
const PACE_TEXT: Record<PaceBand, string> = {
  ahead: "text-emerald-700 dark:text-emerald-400",
  close: "text-amber-700 dark:text-amber-400",
  behind: "text-red-700 dark:text-red-400",
}

/** Room the fixed parts take: the insets, the title, the pace line and the
 *  two dashed rules with their gaps. */
const FIXED = { inset: 16, head: 20, pace: 24, rules: 2 * (8 + 1) + 8 }
/** One stat line and the gap above it. */
const STAT_LINE = 22

/** The stat lines an open panel shows. */
const STATS = 4

/** Body rows an open country needs, so its panel shows every part. */
export const railRowsFor = (rowHeight: number) =>
  Math.ceil(
    (FIXED.inset + FIXED.head + FIXED.rules + FIXED.pace + STATS * STAT_LINE) /
      rowHeight
  )

/** A dashed rule between the panel's parts. */
function Rule() {
  return (
    <span
      aria-hidden="true"
      className="border-foreground/15 block shrink-0 border-t border-dashed"
    />
  )
}

export const RailCell = memo(function RailCell({
  row,
}: {
  row: Row<DataGridFeatures, GridRow>
}) {
  const view = useGridView()
  const rail = useRailView()
  const code = row.original.group
  const span = code ? rail.spans.get(code) : undefined
  const country = code ? view.countries.get(code) : undefined
  if (!code || !span || !country || span.firstRowId !== row.id) return null

  // With every format folded the rail is its title and toggle only.
  const open = rail.isCountryOpen(code)
  const reading = country.reading
  const sales = reading.kpis.netSales
  const goal = reading.goal
  const total = view.total.kpis.netSales.value
  const share =
    sales.value !== null && total
      ? Math.round((sales.value / total) * 100)
      : null
  const height = span.rows * view.rowHeight
  const name = COUNTRY_NAME[code]
  const gap = goal ? goal.pace - 100 : null
  const stats: {
    label: string
    value: string
    change: string
  }[] = [
    {
      label: "Sales Share",
      value: share === null ? "" : `${share}%`,
      change: "",
    },
    {
      label: "Goal",
      value: goal ? formatKpi("netSales", goal.goal) : "",
      change:
        gap === null
          ? ""
          : `${gap > 0.05 ? "+" : gap < -0.05 ? "-" : ""}${Math.abs(gap).toFixed(1)}%`,
    },
    {
      label: "Net Sales",
      value: formatKpi("netSales", sales.value),
      change: formatChange("netSales", sales.change),
    },
    {
      label: "Orders",
      value: formatKpi("orders", reading.kpis.orders.value),
      change: formatChange("orders", reading.kpis.orders.change),
    },
  ]
  const lines = Math.max(
    0,
    Math.floor(
      (height - FIXED.inset - FIXED.head - FIXED.rules - FIXED.pace) / STAT_LINE
    )
  )
  const toggle = () => view.onToggleCountry(code)
  return (
    <div
      data-rail-start=""
      role="button"
      tabIndex={0}
      aria-expanded={open}
      aria-label={`${name}, ${open ? "fold" : "open"} its formats`}
      // Opaque, so the empty cells it lies over never show through. A press
      // anywhere on the panel opens or closes every format of the country.
      className={cn(
        "focus-visible:outline-ring absolute inset-x-0 top-0 cursor-pointer overflow-clip border-b bg-[color:var(--data-grid-surface,var(--data-grid-card-surface,var(--background)))] outline-offset-[-2px] focus-visible:outline-2",
        span.last && "border-b-0"
      )}
      style={{ height }}
      onClick={(event) => {
        event.stopPropagation()
        toggle()
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return
        event.preventDefault()
        toggle()
      }}
    >
      {/* The content rides under the sticky header while the rows scroll past. */}
      <div className="sticky top-(--dga16-head) flex min-w-0 flex-col gap-2 py-2 ps-(--frame-panel-header-px) pe-(--frame-panel-header-px)">
        <div className="flex h-5 min-w-0 shrink-0 items-center gap-1.5">
          <CountryFlag code={code} small />
          <span
            className={cn(
              CAP_TRUNCATE,
              "min-w-0 flex-1 text-[13px] font-semibold"
            )}
          >
            {name}
          </span>
          <span
            aria-hidden="true"
            className="text-muted-foreground flex shrink-0 [&_svg]:size-3.5"
          >
            {open ? UI_ICONS.collapse : UI_ICONS.expand}
          </span>
        </div>
        {open && span.rows >= 2 ? (
          <>
            <Rule />
            <div className="flex h-6 min-w-0 shrink-0 items-baseline gap-1.5">
              <span
                className={cn(
                  "text-lg font-semibold tabular-nums",
                  goal ? PACE_TEXT[goal.band] : "text-muted-foreground"
                )}
              >
                {goal ? formatPace(goal.pace) : "-"}
                {goal ? (
                  <span className="sr-only">, {PACE_LABEL[goal.band]}</span>
                ) : null}
              </span>
              <span className="text-muted-foreground truncate text-xs">
                goal pace
              </span>
            </div>
          </>
        ) : null}
        {open && lines > 0 ? <Rule /> : null}
        {open && lines > 0 ? (
          <dl className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 text-xs">
            {stats.slice(0, lines).map((stat) => (
              <div key={stat.label} className="contents">
                <dt
                  className={cn(
                    CAP_TRUNCATE,
                    "text-muted-foreground h-4 leading-4"
                  )}
                >
                  {stat.label}
                </dt>
                <dd className="dark:text-foreground/85 h-4 text-end leading-4 font-medium tabular-nums">
                  {stat.value || "None"}
                  {stat.change ? (
                    <span className="sr-only">, {stat.change}</span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </div>
  )
})

/** The rail's header: its name and one toggle that folds or opens them all. */
export const RailHeader = memo(function RailHeader() {
  const view = useGridView()
  const rail = useRailView()
  return (
    <div className="flex min-w-0 items-center justify-between gap-1">
      <span className={CAP_TRUNCATE}>Country</span>
      <button
        type="button"
        className="text-muted-foreground hover:text-foreground focus-visible:outline-ring flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:outline-2 [&_svg]:size-3.5"
        aria-label={
          rail.allFolded ? "Open every country" : "Fold every country"
        }
        onClick={view.onToggleAllCountries}
      >
        {rail.allFolded ? UI_ICONS.expand : UI_ICONS.collapse}
      </button>
    </div>
  )
})