import { describe, expect, it } from "vitest"

import type { YearValues } from "./rebuild-plan"
import {
  applySalesPlanNeeds,
  SALES_PLAN_2027,
  yearWeight,
  type SalesPlanAllocationRow,
} from "./sales-plan-2027-needs"

type TestRow = SalesPlanAllocationRow & {
  years: YearValues
  source: string
}

function row(
  name: string,
  category: string,
  options: Partial<TestRow> = {}
): TestRow {
  return {
    name,
    category,
    need: 10,
    reserve: 2,
    stock: 3,
    total: 12,
    qty: 9,
    amount: 900,
    price: 100,
    years: {},
    source: "",
    ...options,
  }
}

describe("2027 销售计划映射与三年出库分摊", () => {
  it("7 个成品组的组目标与销量×消耗量一致", () => {
    const targets = Object.fromEntries(
      SALES_PLAN_2027.map((group) => [group.key, group.target])
    )
    expect(targets).toEqual({
      盘条H08A: 20186.6,
      "盘条H08A(Y)": 32900,
      不锈钢丝: 4480,
      碳钢钢带: 7192,
      不锈钢钢带: 1031.2,
      有色金属: 228.96,
      焊带: 288,
    })
  })

  it("单牌号组直接取组目标并重算 total/qty/amount，其它字段不动", () => {
    const h08a = row("盘条H08A", "碳钢盘条", {
      years: { 2024: 300, 2025: 400, 2026: 500 },
      reserve: 1300,
      stock: 2594.67,
      price: 3422.58,
      source: "自动",
    })
    const h08ay = row("盘条H08A(Y)", "碳钢盘条", {
      years: {}, // 单牌号组不受权重影响，即使没有历史出库也直接取目标
      reserve: 100,
      stock: 50,
      price: 3400,
    })
    const other = row("盘条H08GX（宝钢）", "碳钢盘条", { need: 1432 })

    applySalesPlanNeeds([h08a, h08ay, other])

    expect(h08a.need).toBe(20186.6)
    expect(h08a.total).toBe(21486.6)
    expect(h08a.qty).toBe(21486.6 - 2594.67)
    expect(h08a.amount).toBe(
      Math.round((h08a.qty * 3422.58) * 100) / 100
    )
    expect(h08a.reserve).toBe(1300)
    expect(h08a.stock).toBe(2594.67)
    expect(h08a.price).toBe(3422.58)
    expect(h08a.years).toEqual({ 2024: 300, 2025: 400, 2026: 500 })
    expect(h08a.source).toBe("自动")
    expect(h08ay.need).toBe(32900)
    // 不属于这两组的行不动
    expect(other.need).toBe(1432)
  })

  it("多牌号组按三年出库占比分摊，尾差补到权重最大的行，组内合计精确等于组目标", () => {
    const rows = [
      row("不锈钢丝A", "不锈钢丝", { years: { 2024: 1 } }),
      row("不锈钢丝B", "不锈钢丝", { years: { 2025: 1 } }),
      row("不锈钢丝C", "不锈钢丝", { years: { 2026: 1 } }),
    ]

    applySalesPlanNeeds(rows)

    // 4480 / 3 = 1493.333…，先各 1493.33（合计 4479.99），0.01 尾差补到并列权重最大的第一行
    expect(rows.map((r) => r.need)).toEqual([1493.34, 1493.33, 1493.33])
    expect(rows.reduce((sum, r) => sum + r.need, 0)).toBeCloseTo(4480, 2)
  })

  it("多牌号组权重为 0 的行分摊 0，尾差给非零权重中最大的行", () => {
    const rows = [
      row("标准阴极铜", "有色金属", { years: { 2024: 100, 2025: 50, 2026: 50 } }),
      row("锡锭", "有色金属", { years: {} }),
      row("锌锭", "有色金属", { years: { 2025: 100 } }),
    ]

    applySalesPlanNeeds(rows)

    expect(rows[1].need).toBe(0)
    expect(rows[0].need).toBeGreaterThan(rows[2].need)
    expect(rows.reduce((sum, r) => sum + r.need, 0)).toBeCloseTo(228.96, 2)
    expect(rows.reduce((sum, r) => sum + r.qty, 0)).toBeGreaterThan(0)
  })

  it("按分类/名称精确分组：不误抓钢带里的其它行、加工原材料里的反包焊丝", () => {
    const rows = [
      row("碳钢钢带A", "钢带", { years: { 2025: 489.02, 2026: 3239.7 } }),
      row("碳钢钢带E", "钢带", { years: { 2024: 57.02, 2025: 102.81, 2026: 37.5 } }),
      row("不锈钢带410S", "钢带", { years: { 2026: 8.28 } }),
      row("不锈钢钢带304L", "钢带", {
        years: { 2024: 52.4, 2025: 465.57, 2026: 714.77 },
      }),
      row("不锈钢丝H0Cr21Ni10C", "不锈钢丝", {
        years: { 2024: 787.88, 2025: 773.14, 2026: 714.81 },
      }),
      row("不锈钢焊带TH308L(H)", "加工原材料", { years: { 2026: 28.15 } }),
      row("焊带EQ309L(B)", "加工原材料", {
        years: { 2024: 52.78, 2025: 39.27, 2026: 18.34 },
      }),
      row("焊丝T492T1-1C1A（反包，按发票金额）", "加工原材料", { need: 0 }),
      row("普通行", "其他", { need: 10 }),
    ]

    const result = applySalesPlanNeeds(rows)

    expect(result.applied.map((g) => g.key)).toEqual([
      "不锈钢丝",
      "碳钢钢带",
      "不锈钢钢带",
      "焊带",
    ])
    for (const group of result.applied) {
      expect(group.need).toBe(group.target)
    }
    const sums = Object.fromEntries(
      result.applied.map((g) => [g.key, g.need])
    )
    expect(sums).toEqual({
      不锈钢丝: 4480,
      碳钢钢带: 7192,
      不锈钢钢带: 1031.2,
      焊带: 288,
    })
    // 反包焊丝和普通行不被抓进焊带组/未被改动
    const t492 = rows.find((r) => r.name.startsWith("焊丝T492"))!
    expect(t492.need).toBe(0)
    expect(rows.find((r) => r.name === "普通行")!.need).toBe(10)
  })

  it("yearWeight 只累加 2024/2025/2026，缺失年按 0", () => {
    expect(yearWeight({})).toBe(0)
    expect(yearWeight({ 2025: 0.34, 2026: 1.16 })).toBe(1.5)
    expect(yearWeight({ 2024: 1, 2025: 2, 2026: 3 })).toBe(6)
  })
})
