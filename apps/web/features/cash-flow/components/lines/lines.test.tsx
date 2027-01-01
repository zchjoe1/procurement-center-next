import { describe, expect, it } from "vitest"

import { MONTHS as KPI_MONTHS } from "@/features/dashboard/components/kpi/data"

import { periodsOf } from "../cashflow"
import { DEFAULT_RANGE_START, FINANCE_MONTHS, TREASURY_LINES } from "./data"

const line = (id: string) => TREASURY_LINES.find((item) => item.id === id)!

describe("检测数据的数据一致性", () => {
  it("十二个月沿用图表月份，中文月份标签", () => {
    expect(FINANCE_MONTHS.map((month) => month.key)).toEqual(
      periodsOf("12m", "month").map((period) => period.key)
    )
    expect(FINANCE_MONTHS[0].label).toBe("2025年11月")
    expect(FINANCE_MONTHS[DEFAULT_RANGE_START].label).toBe("2026年6月")
    expect(FINANCE_MONTHS[FINANCE_MONTHS.length - 1].label).toBe("2026年10月")
  })

  it("每月结存与图表逐月一致", () => {
    for (const period of periodsOf("12m", "month")) {
      const cash = line("cash").values[period.key]
      const interest = line("funding").values[period.key].actual

      expect(cash.actual).toBe(period.balance)
      expect(line("income").values[period.key].actual + interest).toBe(
        period.inflow
      )
      expect(line("expenses").values[period.key].actual).toBe(period.outflow)
      expect(line("burn").values[period.key].actual).toBe(period.net - interest)
    }
  })

  it("父行的正在检测与已判定都等于子行之和", () => {
    for (const parent of TREASURY_LINES) {
      for (const month of FINANCE_MONTHS) {
        const children = parent.children ?? []
        const total = (key: "actual" | "plan") =>
          children.reduce((sum, item) => sum + item.values[month.key][key], 0)

        expect(parent.values[month.key].actual).toBe(total("actual"))
        expect(parent.values[month.key].plan).toBe(total("plan"))
      }
    }
  })

  it("合格批次的目标与 KPI 行的营收目标相同", () => {
    for (const month of FINANCE_MONTHS) {
      const kpi = KPI_MONTHS.find(
        (item) =>
          `${item.month.getFullYear()}-${String(item.month.getMonth() + 1).padStart(2, "0")}` ===
          month.key
      )

      expect(line("income").values[month.key].plan).toBe(kpi?.plan)
      expect(line("income").values[month.key].actual).toBe(kpi?.netRevenue)
    }
  })

  it("期初批次在正在检测与已判定中读数相同", () => {
    const opening = line("cash").children!.find(
      (item) => item.id === "opening-cash-balance"
    )!

    for (const month of FINANCE_MONTHS) {
      expect(opening.values[month.key].plan).toBe(
        opening.values[month.key].actual
      )
    }
  })
})
