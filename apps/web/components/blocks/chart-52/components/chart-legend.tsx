import type { ReactNode } from "react"

import { years, type TrendKey, type Years } from "./data"
import { totals as demoTotals, type SeriesView } from "./series-views"
import { SeriesSwatch, TrendSwatch } from "./value-faces"

const count = new Intl.NumberFormat("en-US")
const perPeriod = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
})

/** The series in view, each with its year total. */
export function SeriesLegend({
  compare,
  years: activeYears = years,
  totals: activeTotals = demoTotals,
}: {
  compare: boolean
  years?: Years
  totals?: { current: number; prior: number }
}) {
  return (
    <ul
      aria-label="数据系列"
      className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs"
    >
      <LegendItem
        face={<SeriesSwatch series="current" />}
        label={activeYears.current}
        value={count.format(activeTotals.current)}
      />
      {compare ? (
        <LegendItem
          face={<SeriesSwatch series="prior" />}
          label={activeYears.prior}
          value={count.format(activeTotals.prior)}
        />
      ) : null}
    </ul>
  )
}

/** The trend in view: the fitted change per period, or the window size. */
export function TrendLegend({
  trend,
  view,
  valueUnit = "",
}: {
  trend: TrendKey
  view: SeriesView
  /** 真数据金额单位「万元」，demo 留空。 */
  valueUnit?: string
}) {
  if (trend === "none") return null
  return (
    <ul aria-label="趋势" className="flex items-center text-xs">
      {trend === "linear" ? (
        <LegendItem
          face={<TrendSwatch />}
          label="线性趋势"
          value={`${view.unit === "month" ? "每月" : "每季度"} ${perPeriod.format(view.slope)}${valueUnit ? ` ${valueUnit}` : ""}`}
        />
      ) : (
        <LegendItem
          face={<TrendSwatch />}
          label={`3${view.unit === "month" ? "月" : "季度"}移动平均`}
        />
      )}
    </ul>
  )
}

// An entry fades in when its series or trend is switched on.
function LegendItem({
  face,
  label,
  value,
}: {
  face: ReactNode
  label: ReactNode
  value?: string
}) {
  return (
    <li className="animate-in fade-in-0 flex items-center gap-1.5 duration-300 motion-reduce:animate-none">
      {face}
      <span className="text-muted-foreground">{label}</span>
      {value ? (
        <span className="text-foreground font-medium tabular-nums">
          {value}
        </span>
      ) : null}
    </li>
  )
}