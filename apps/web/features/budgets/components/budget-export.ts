import {
  actualOf,
  budgetOf,
  forecastOf,
  overUnderOf,
  vendorNameOf,
} from "./budget-math"
import { forecastEndOf } from "./burn-math"
import { LINE_STATUSES, TODAY, WORKSTREAMS, type Line } from "./data"

const HEADER = [
  "Line ID",
  "Line",
  "Workstream",
  "Vendor",
  "Status",
  "Hours",
  "Rate",
  "Qty",
  "Unit",
  "Price",
  "Fixed",
  "Starts",
  "Ends",
  "Forecast Finish",
  "Budget",
  "Actual",
  "Spent %",
  "Forecast",
  "Over/Under",
]

/** Quotes a cell only when it carries a comma, a quote or a line break. */
const cell = (value: string | number) => {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function linesCsv(lines: Line[]) {
  const rows = lines.map((line) =>
    [
      line.id,
      line.name,
      WORKSTREAMS[line.workstream].label,
      vendorNameOf(line),
      LINE_STATUSES[line.status].label,
      line.plan.hours,
      line.plan.rate,
      line.plan.qty,
      line.plan.qty > 0 ? line.plan.unit : "",
      line.plan.price,
      line.plan.fixed,
      line.start,
      line.end,
      forecastEndOf(line),
      budgetOf(line),
      actualOf(line),
      budgetOf(line) === 0
        ? 0
        : Math.round((actualOf(line) / budgetOf(line)) * 100),
      forecastOf(line),
      overUnderOf(line),
    ]
      .map(cell)
      .join(",")
  )
  return [HEADER.map(cell).join(","), ...rows].join("\n")
}

/** Hands the file to the browser. */
export function downloadLinesCsv(lines: Line[]) {
  const blob = new Blob([linesCsv(lines)], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `project-budget-${TODAY}.csv`
  link.click()
  URL.revokeObjectURL(url)
}
