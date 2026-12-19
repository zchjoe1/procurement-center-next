import { format } from "date-fns"

import { type OrderRecord } from "./data"
import { type ReportDateRange } from "./report-range"

/**
 * Export for the Invoice Queue: the rows of its current view (header range,
 * search and Exceptions), as a CSV the browser saves. Nothing leaves the
 * page; the file is built here and handed to the browser as a download.
 */

const COLUMNS: {
  header: string
  value: (order: OrderRecord) => string | number
}[] = [
  { header: "Invoice", value: (order) => order.id },
  { header: "Issued", value: (order) => order.date },
  { header: "Customer", value: (order) => order.customer },
  { header: "Channel", value: (order) => order.channel },
  { header: "Plan", value: (order) => order.product },
  { header: "SKU", value: (order) => order.sku },
  { header: "Quantity", value: (order) => order.quantity },
  { header: "Unit Price", value: (order) => order.amount / order.quantity },
  { header: "Amount", value: (order) => order.amount },
  { header: "Collection", value: (order) => order.stage },
  { header: "Collected %", value: (order) => order.progress },
  { header: "Status", value: (order) => order.status },
]

/**
 * One CSV cell. Text that a spreadsheet would read as a formula gets a
 * leading apostrophe, and a cell with a comma, quote or line break is quoted.
 */
export function csvCell(value: string | number) {
  let text = String(value)
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** Rows of cells as CSV text, every cell through `csvCell`. */
export function rowsToCsv(rows: (string | number)[][]) {
  return `${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`
}

export function invoicesToCsv(orders: OrderRecord[]) {
  return rowsToCsv([
    COLUMNS.map((column) => column.header),
    ...orders.map((order) => COLUMNS.map((column) => column.value(order))),
  ])
}

export function invoicesFileName(range: ReportDateRange) {
  return `invoices-${format(range.from, "yyyy-MM-dd")}-to-${format(range.to, "yyyy-MM-dd")}.csv`
}

/** Saves the CSV through a temporary link; the BOM lets Excel read it as UTF-8. */
export function downloadCsv(fileName: string, csv: string) {
  const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  // The click has handed the file over; the URL is freed on the next task.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
