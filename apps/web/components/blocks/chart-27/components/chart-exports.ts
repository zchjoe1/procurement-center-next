// The breakdown in view as a CSV or pasteable table, and as one sentence
// for a support review.
import { breakdownOf, lineOf, rangeOf, type Breakdown } from "./breakdown"
import type { BrowserKey, ViewState } from "./data"
import { formatCount, formatPoints, formatShare, formatSpan } from "./format"

/** One row per slice: visitors, both shares and the change in points. */
export function tableOf(
  breakdown: Breakdown,
  noun: string,
  separator: string,
  unitLabel = "访问量",
  changeLabel = "较上期(百分点)",
  showTons = false
) {
  const header = [
    noun,
    unitLabel,
    ...(showTons ? ["数量(吨)"] : []),
    "占比(%)",
    "占总计(%)",
    changeLabel,
  ]
  const rows = breakdown.slices.map((slice) => [
    slice.name,
    slice.visitors,
    ...(showTons ? [slice.tons ?? ""] : []),
    (slice.share * 100).toFixed(1),
    (slice.ofAll * 100).toFixed(2),
    slice.change === null ? "" : (slice.change * 100).toFixed(1),
  ])
  return [header, ...rows].map((cells) => cells.join(separator)).join("\n")
}

const DRILLABLE: BrowserKey[] = [
  "chrome",
  "safari",
  "edge",
  "firefox",
  "samsung",
]

/** Every version, across every browser, under the support line. */
export function versionsUnderLine(view: ViewState) {
  const line = lineOf(view.line).share
  return DRILLABLE.flatMap((browser) =>
    breakdownOf({ ...view, drill: browser }).slices.filter(
      (slice) => slice.ofAll < line
    )
  )
}

/** One sentence a platform lead can paste into a support review. */
export function summaryOf(view: ViewState) {
  const top = breakdownOf({ ...view, view: "browser", drill: null })
  const lead = top.slices.reduce((best, slice) =>
    slice.visitors > best.visitors ? slice : best
  )
  const range = rangeOf(view.range)
  const under = versionsUnderLine(view)
  const line = lineOf(view.line).label
  const moved =
    lead.change === null
      ? ""
      : `，较${range.previous}${formatPoints(lead.change)}`
  const tail =
    under.length === 0
      ? `所有版本均高于 ${line} 支持线`
      : `${under.length} 个版本低于 ${line} 支持线：${under.map((slice) => slice.name).join("、")}`
  return `${range.name}，${lead.name} 以 ${formatShare(lead.share)} 领先，${formatCount(top.total)} 人次（${formatSpan(view.range)}）${moved}；${tail}。`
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