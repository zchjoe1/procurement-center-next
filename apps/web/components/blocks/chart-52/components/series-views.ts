/**
 * The plotted views of the monthly data, one per granularity, each with its
 * trend fits; plus the exports built from a view: CSV, a pasteable table and
 * a one-line summary.
 */
import {
  monthlyLeads,
  years,
  type Granularity,
  type MonthLeads,
  type TrendKey,
  type Years,
} from "./data"
import { centeredAverage, linearFit } from "./plot-math"

/** A plotted period with both trend fits, so either trend line can show. */
export interface PlotRow {
  label: string
  name: string
  current: number
  prior: number
  linear: number
  average: number
}

export interface SeriesView {
  rows: PlotRow[]
  unit: "month" | "quarter"
  /** The linear trend's change per period. */
  slope: number
}

const QUARTERS = [
  { label: "Q1", name: "1至3月" },
  { label: "Q2", name: "4至6月" },
  { label: "Q3", name: "7至9月" },
  { label: "Q4", name: "10至12月" },
]

const sumOf = (periods: MonthLeads[], key: "current" | "prior") =>
  periods.reduce((sum, period) => sum + period[key], 0)

function viewOf(
  periods: Omit<PlotRow, "linear" | "average">[],
  unit: SeriesView["unit"]
): SeriesView {
  const values = periods.map((period) => period.current)
  const fit = linearFit(values)
  const average = centeredAverage(values)
  return {
    unit,
    slope: fit.slope,
    rows: periods.map((period, index) => ({
      ...period,
      linear: fit.values[index],
      average: average[index],
    })),
  }
}

/** Build both plotted granularities from any month series (demo or real). */
export function buildSeriesViews(
  leads: MonthLeads[]
): Record<Granularity, SeriesView> {
  return {
    month: viewOf(
      leads.map(({ month, ...period }) => ({ label: month, ...period })),
      "month"
    ),
    quarter: viewOf(
      QUARTERS.map((quarter, index) => {
        const months = leads.slice(index * 3, index * 3 + 3)
        return {
          ...quarter,
          current: sumOf(months, "current"),
          prior: sumOf(months, "prior"),
        }
      }),
      "quarter"
    ),
  }
}

/** Year totals and the change on the prior year, from any month series. */
export const totalsOf = (leads: MonthLeads[]) => ({
  current: sumOf(leads, "current"),
  prior: sumOf(leads, "prior"),
})
export const changeOf = (value: { current: number; prior: number }) =>
  value.prior > 0 ? value.current / value.prior - 1 : 0

// Demo defaults: callers without a data prop keep the original dataset.
export const seriesViews = buildSeriesViews(monthlyLeads)
export const totals = totalsOf(monthlyLeads)
export const yearChange = changeOf(totals)

const count = new Intl.NumberFormat("en-US")
const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/** The view as rows of cells, with the trend in view as a last column. */
export function tableOf(
  view: SeriesView,
  trend: TrendKey,
  separator: string,
  activeYears: Years = years
) {
  const header = [
    "期间",
    `${activeYears.current}年采购额(万元)`,
    `${activeYears.prior}年采购额(万元)`,
    "同比(%)",
    ...(trend === "none" ? [] : [`${trend}_趋势`]),
  ]
  const rows = view.rows.map((row) => [
    row.name,
    row.current,
    row.prior,
    ((row.current / row.prior - 1) * 100).toFixed(1),
    ...(trend === "none" ? [] : [Math.round(row[trend])]),
  ])
  return [header, ...rows].map((cells) => cells.join(separator)).join("\n")
}

/** One sentence a reader can paste into a report. */
export interface SummaryContext {
  years: Years
  totals: { current: number; prior: number }
  change: number
}

export function summaryOf(
  view: SeriesView,
  ctx: SummaryContext = { years, totals, change: yearChange }
) {
  const peak = view.rows.reduce((best, row) =>
    row.current > best.current ? row : best
  )
  const direction = ctx.change >= 0 ? "增长" : "下降"
  return `${ctx.years.current} 年采购额合计 ${count.format(ctx.totals.current)} 万元，较 ${ctx.years.prior} 年${direction} ${percent.format(Math.abs(ctx.change))}（${count.format(ctx.totals.prior)} 万元）。峰值${view.unit === "month" ? "月份" : "季度"}：${peak.name}，${count.format(peak.current)} 万元。`
}

/** Saves text as a file through a temporary link. */
export function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}