// The spend in view as a CSV or pasteable table, and as one sentence for a
// month end review.
import type { CategoryKey } from "./data"
import { formatChange, formatSpan, formatUsd, formatUse } from "./format"
import { rangeOf, servicesOf, statusOf, type Row, type Spend } from "./spend"

/** Quotes a cell that holds the separator, a quote or a line break. */
function cellOf(value: string | number, separator: string) {
  const text = String(value)
  return text.includes(separator) || /["\n]/.test(text)
    ? `"${text.replaceAll('"', '""')}"`
    : text
}

/** One row per service, under its category, with the category's budget. */
export function tableOf(
  spend: Spend,
  open: CategoryKey | null,
  separator: string
) {
  const header = [
    "category",
    "service",
    "cost_usd",
    "previous_usd",
    "change_pct",
    "category_budget_usd",
  ]
  const rows = spend.categories
    .filter((category) => open === null || category.key === open)
    .flatMap((category) =>
      servicesOf(spend, category.category).map((service) => [
        category.label,
        service.label,
        service.cost,
        service.previous,
        (service.change * 100).toFixed(1),
        category.budget ?? "",
      ])
    )
  return [header, ...rows]
    .map((cells) =>
      cells.map((cell) => cellOf(cell, separator)).join(separator)
    )
    .join("\n")
}

/** "AI and ML at 121%, Networking at 109%" */
const listOf = (rows: Row[]) =>
  rows.map((row) => `${row.label} at ${formatUse(row.use ?? 0)}`).join(", ")

/** One sentence a FinOps lead can paste into a month end review: the spend,
 *  then every category over budget or at risk of it. */
export function summaryOf(spend: Spend) {
  const range = rangeOf(spend.range)
  const over = spend.categories.filter((row) => statusOf(row.use) === "over")
  const risk = spend.categories.filter((row) => statusOf(row.use) === "risk")
  const flags = [
    over.length > 0 ? `over budget: ${listOf(over)}` : null,
    risk.length > 0 ? `at risk: ${listOf(risk)}` : null,
  ].filter(Boolean)
  const tail =
    flags.length > 0 ? flags.join("; ") : "every category is within budget"
  return `Cloud spend was ${formatUsd(spend.total)} over the ${range.name} (${formatSpan(spend.range)}), ${formatUse(spend.total / spend.budget)} of budget and ${formatChange(spend.total / spend.previous - 1)} on the period before; ${tail}.`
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