import { describe, expect, it } from "vitest"

import { ORDERS } from "./data"
import { REPORT_RANGE } from "./report-range"
import { csvCell, invoicesFileName, invoicesToCsv } from "./export-csv"

describe("Invoice CSV", () => {
  it("quotes cells with a comma, quote or line break", () => {
    expect(csvCell("Acme, Inc.")).toBe('"Acme, Inc."')
    expect(csvCell('The "Growth" Plan')).toBe('"The ""Growth"" Plan"')
    expect(csvCell("Line one\nline two")).toBe('"Line one\nline two"')
    expect(csvCell("Growth Plan")).toBe("Growth Plan")
  })

  // A cell a spreadsheet would run as a formula is read as text instead.
  it("defuses text that starts like a formula, not numbers", () => {
    expect(csvCell("=HYPERLINK()")).toBe("'=HYPERLINK()")
    expect(csvCell("+1")).toBe("'+1")
    expect(csvCell("@user")).toBe("'@user")
    expect(csvCell(-5)).toBe("-5")
  })

  it("writes a header and one row per invoice", () => {
    const lines = invoicesToCsv(ORDERS.slice(0, 2)).trimEnd().split("\r\n")

    expect(lines[0]).toBe(
      "Invoice,Issued,Customer,Channel,Plan,SKU,Quantity,Unit Price,Amount,Collection,Collected %,Status"
    )
    expect(lines[1]).toBe(
      "INV-8140,2026-11-04,Priya Nair,Direct,Growth Plan,GROWTH-ANN,12,1630,19560,Collected,100,Paid"
    )
    expect(lines).toHaveLength(3)
  })

  it("names the file after the range", () => {
    expect(invoicesFileName(REPORT_RANGE)).toBe(
      "invoices-2026-11-01-to-2026-11-04.csv"
    )
  })
})
