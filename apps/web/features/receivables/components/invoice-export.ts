import { OWNERS, TODAY, type Invoice } from "./data"
import { daysBetween } from "./format"
import { closedDayOf } from "./invoice-groups"
import {
  balanceOf,
  balanceUsdOf,
  contactOf,
  customerOf,
  dueOf,
  expectedDayOf,
  isOpen,
  labelOf,
  nextStepOf,
  paidOf,
  statusLabel,
  statusOf,
  totalOf,
} from "./invoice-math"

const HEADER = [
  "Invoice",
  "Customer",
  "Contact",
  "Description",
  "Status",
  "Currency",
  "Total",
  "Paid",
  "Balance",
  "Balance USD",
  "Issued",
  "Due",
  "Days Late",
  "Expected",
  "Next Step",
  "Owner",
]

/** Days past due: up to today while open, up to the day it settled once
 *  closed; drafts and voids were never owed. */
function daysLateOf(invoice: Invoice) {
  const status = statusOf(invoice)
  if (status === "draft" || status === "void") return ""
  const end = isOpen(invoice) ? TODAY : closedDayOf(invoice)
  return Math.max(0, daysBetween(dueOf(invoice), end))
}

const cell = (value: string | number) => {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function invoicesCsv(invoices: Invoice[], all: Invoice[]) {
  const rows = invoices.map((invoice) => {
    const customer = customerOf(invoice)
    const expected = expectedDayOf(invoice)
    return [
      labelOf(invoice),
      customer.name,
      contactOf(invoice).name,
      invoice.description,
      statusLabel(invoice),
      invoice.currency,
      totalOf(invoice),
      paidOf(invoice),
      balanceOf(invoice),
      balanceUsdOf(invoice),
      invoice.issued,
      dueOf(invoice),
      daysLateOf(invoice),
      expected ?? "",
      nextStepOf(invoice, all).label,
      OWNERS[invoice.ownerId].name,
    ]
  })
  return [HEADER, ...rows].map((row) => row.map(cell).join(",")).join("\n")
}

/** Downloads the rows; the name carries the demo day. */
export function downloadInvoicesCsv(invoices: Invoice[], all: Invoice[]) {
  const blob = new Blob([invoicesCsv(invoices, all)], {
    type: "text/csv;charset=utf-8",
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download =
    invoices.length === 1
      ? `${labelOf(invoices[0]).toLowerCase()}.csv`
      : `invoices-${TODAY}.csv`
  link.click()
  URL.revokeObjectURL(url)
}
