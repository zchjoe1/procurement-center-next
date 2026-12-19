import { type OrderRecord } from "../data"
import { MARGIN_TARGET, type MarginLine } from "./data"

export function linesOfChannel(lines: MarginLine[], channel: string) {
  return lines.filter((line) => line.channel === channel)
}

export type Summary = {
  cost: number
  revenue: number
  /** (revenue - cost) / revenue, or null before anything is booked. */
  margin: number | null
}

export function summarize(lines: MarginLine[]): Summary {
  const cost = lines.reduce((sum, line) => sum + line.cost, 0)
  const revenue = lines.reduce((sum, line) => sum + line.revenue, 0)
  return {
    cost,
    revenue,
    margin: revenue > 0 ? (revenue - cost) / revenue : null,
  }
}

/** One line's margin, or null when it carries no revenue. */
function lineMargin(line: MarginLine): number | null {
  return line.revenue > 0 ? (line.revenue - line.cost) / line.revenue : null
}

/** The line with the thinnest margin, when it sits under the target. */
export function lowestMargin(lines: MarginLine[]) {
  let lowest: { line: MarginLine; margin: number } | null = null
  for (const line of lines) {
    const margin = lineMargin(line)
    if (margin !== null && (!lowest || margin < lowest.margin))
      lowest = { line, margin }
  }
  return lowest && lowest.margin < MARGIN_TARGET ? lowest : null
}

/** A paid invoice is collected; every other status still has money out. */
export const isPaid = (invoice: OrderRecord) => invoice.status === "Paid"

/** A disputed invoice is in Review, and holds the summary back. */
export const isDisputed = (invoice: OrderRecord) => invoice.status === "Review"

type CustomerProgress = {
  customer: string
  paid: number
  total: number
}

/** Every customer invoiced in the month, least paid first. */
export function customerProgress(invoices: OrderRecord[]): CustomerProgress[] {
  const rows = new Map<string, CustomerProgress>()
  for (const invoice of invoices) {
    const row = rows.get(invoice.customer) ?? {
      customer: invoice.customer,
      paid: 0,
      total: 0,
    }
    row.total += 1
    if (isPaid(invoice)) row.paid += 1
    rows.set(invoice.customer, row)
  }
  return [...rows.values()].sort((a, b) => a.paid / a.total - b.paid / b.total)
}

/** The customers with money out who have not been reminded yet. */
export function customersToChase(invoices: OrderRecord[], chased: string[]) {
  return customerProgress(invoices)
    .filter((row) => row.paid < row.total)
    .map((row) => row.customer)
    .filter((customer) => !chased.includes(customer))
}

/** The costing sheet: one row a line, as the summary totals them. */
export function marginRows(lines: MarginLine[]) {
  return [
    ["Channel", "Plan", "Revenue", "Cost", "Profit", "Margin %"],
    ...lines.map((line) => [
      line.channel,
      line.plan,
      line.revenue,
      line.cost,
      line.revenue - line.cost,
      ((lineMargin(line) ?? 0) * 100).toFixed(1),
    ]),
  ]
}
