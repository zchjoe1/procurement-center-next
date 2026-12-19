import { describe, expect, it } from "vitest"

import { cellSchema, createColumns } from "./columns"
import { DEFAULT_HORIZON } from "./data"
import { refusalOf } from "./form-schemas"
import type { GridRow } from "./rows"

describe("createColumns", () => {
  // pro-forma-view.tsx draws the grid's first paint with CSS (PREFILL) that
  // widens the label column, the way the grid's autoSize widens it once it
  // has measured. Moving the autoSize flag has to move that CSS too.
  it("makes the label the one autoSize column", () => {
    const columns = createColumns(DEFAULT_HORIZON, null)

    expect(
      columns.filter((column) => column.meta?.autoSize).map(({ id }) => id)
    ).toEqual(["label"])
  })
})

describe("cellSchema", () => {
  const row = (input: GridRow["input"], unit: GridRow["unit"] = "amount") =>
    ({ input, monthlyUnit: unit }) as GridRow
  const income = row({ kind: "income", id: "advisory-retainer" })
  const cash = row({ kind: "cash", id: "earn-out" })
  const growth = row({ kind: "growth", key: "revenue" }, "percent")
  const churn = row({ kind: "vacancy" }, "percent")
  const check = (columnId: string, line: GridRow, text: string) =>
    refusalOf(cellSchema(columnId, line)!, text)
  const read = (columnId: string, line: GridRow, text: string) =>
    cellSchema(columnId, line)!.parse(text)

  // The cells take the line form's rules, so a value reads the same typed
  // in either.
  it("names a line as the line form does", () => {
    expect(check("label", income, "  ")).toBe("Name the line.")
    expect(check("label", income, "x".repeat(61))).toBe(
      "Keep the name under 60 characters."
    )
    expect(read("label", income, "  Royalties ")).toBe("Royalties")
  })

  it("reads a monthly amount, a blank as zero and a rate as a fraction", () => {
    expect(read("monthly", income, "")).toBe(0)
    expect(read("monthly", income, "$4,680")).toBe(4680)
    expect(check("monthly", income, "-5")).toBe("Enter a positive number.")
    expect(check("monthly", income, "1e5")).toBe("Enter a positive number.")
    expect(read("monthly", cash, "(320)")).toBe(-320)
    expect(check("monthly", cash, "abc")).toBe("Enter a number.")
    expect(read("monthly", growth, "3.5")).toBeCloseTo(0.035)
    expect(check("monthly", growth, "30")).toBe("Keep growth at 25% or less.")
    expect(check("monthly", churn, "101")).toBe("Keep it at 100% or less.")
  })

  it("takes no typing in a calculated column", () => {
    expect(cellSchema("year-0", income)).toBeNull()
  })
})
