import { describe, expect, it } from "vitest"

import { monthFigures } from "@/features/dashboard/components/kpi/data"
import {
  CHART_MONTHS,
  OPEN_FORECAST,
  OPEN_MONTH,
  REVENUE,
  REVENUE_PLANS,
} from "@/features/dashboard/components/revenue/data"

import {
  DEFAULT_INPUTS,
  isForecastMonth,
  LINES,
  MONTHS,
  OWNER_BY_ID,
  OWNERS,
  REPORT_YEAR,
  SECTION_BY_ID,
} from "./data"
import { computeStatement } from "./model"

// The statement reads $ thousands, the Dashboard dollars.
const thousands = (dollars: number) => Math.round(dollars / 1000)
const sum = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0)

const statement = computeStatement(DEFAULT_INPUTS)
const revenue = statement.sectionById.get("revenue")!
const gross = statement.marginById.get("gross")!

const kpi = (year: number) =>
  MONTHS.map((_, month) => monthFigures(new Date(year, month, 1)))
const KPI = kpi(REPORT_YEAR)

/** November, the Dashboard's open month: the statement holds its forecast. */
const OPEN = Number(OPEN_MONTH.slice(5)) - 1
const OPEN_FORECAST_TOTAL = sum(Object.values(OPEN_FORECAST))

describe("the P&L's figures against the Dashboard's", () => {
  it("takes each month's net revenue from the KPI row", () => {
    const expected = KPI.map((figures, month) =>
      thousands(month === OPEN ? OPEN_FORECAST_TOTAL : figures.netRevenue)
    )

    expect(revenue.values).toEqual(expected)
  })

  it("budgets each month at the KPI row's plan", () => {
    expect(revenue.budget).toEqual(KPI.map(({ plan }) => thousands(plan)))
  })

  it("lands each closed month's gross margin on the KPI row's gross profit", () => {
    for (const [month, figures] of KPI.entries()) {
      if (month === OPEN) continue
      expect(gross.values[month], MONTHS[month]).toBe(
        thousands(figures.grossProfit)
      )
    }
  })

  it("holds the year before where the KPI row has it", () => {
    for (const month of [10, 11]) {
      const { netRevenue } = monthFigures(new Date(REPORT_YEAR - 1, month, 1))
      expect(revenue.prior[month], MONTHS[month]).toBe(thousands(netRevenue))
    }
  })

  it("lists the revenue chart's plans, in its order, as the revenue lines", () => {
    expect(revenue.lines.map(({ line }) => line.label)).toEqual(
      REVENUE_PLANS.map((plan) => plan.name)
    )
  })

  it("reads each plan's month off the revenue chart, to the thousand", () => {
    for (const [index, plan] of REVENUE_PLANS.entries()) {
      const { values } = revenue.lines[index]!
      for (const [column, iso] of CHART_MONTHS.entries()) {
        const month = Number(iso.slice(5)) - 1
        const dollars =
          iso === OPEN_MONTH
            ? OPEN_FORECAST[plan.id]
            : REVENUE[plan.id][column]!
        // Whole thousands that add up to the month can sit one off a plan's
        // own rounding.
        expect(
          Math.abs(values[month]! - dollars / 1000),
          `${plan.name}, ${MONTHS[month]}`
        ).toBeLessThan(1)
      }
    }
  })
})

describe("the P&L's seed lines", () => {
  it("gives every line twelve months, actuals while closed and a forecast after", () => {
    for (const line of LINES) {
      expect(line.budget, line.label).toHaveLength(12)
      expect(line.prior, line.label).toHaveLength(12)
      for (const [month] of MONTHS.entries()) {
        const open = isForecastMonth(month)
        expect(line.actual[month] === null, line.label).toBe(open)
        expect(line.forecast[month] === null, line.label).toBe(!open)
      }
    }
  })

  it("names a known section, owner and note author on every line", () => {
    for (const line of LINES) {
      expect(SECTION_BY_ID.has(line.section), line.label).toBe(true)
      expect(OWNER_BY_ID.has(line.ownerId), line.label).toBe(true)
      for (const note of line.notes) {
        expect(OWNER_BY_ID.has(note.authorId), note.id).toBe(true)
      }
    }
  })

  it("gives every owner a line and every section an owner", () => {
    const lineOwners = new Set(LINES.map((line) => line.ownerId))
    for (const owner of OWNERS) {
      expect(lineOwners.has(owner.id), owner.name).toBe(true)
    }
    for (const section of SECTION_BY_ID.values()) {
      expect(OWNER_BY_ID.has(section.ownerId), section.label).toBe(true)
    }
  })
})
