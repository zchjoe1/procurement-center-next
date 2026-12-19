import { describe, expect, it } from "vitest"

import { applyNeedOverrides, NEED_OVERRIDES } from "./need-overrides"

const EXPECTED_OVERRIDES = {
  "盘条H08GX（宝钢）": 1432,
  "盘条H08GX（武钢）": 2576,
  "钾钠水玻璃(2.6M)": 3000,
  "钾钠水玻璃(3.1M)": 5000,
  "钠水玻璃(2.8M)": 120,
}

type TestRow = {
  name: string
  need: number
  reserve: number
  stock: number
  total: number
  qty: number
  amount: number
  price: number
  years: Record<string, number>
  source: string
}

function row(name: string, overrides: Partial<TestRow> = {}): TestRow {
  return {
    name,
    need: 10,
    reserve: 2,
    stock: 3,
    total: 12,
    qty: 9,
    amount: 900,
    price: 100,
    years: {},
    source: "",
    ...overrides,
  }
}

describe("2027 需要数量人工固定", () => {
  it("只保留用户手调的 5 项（H08GX 两行 + 水玻璃三行），键名与数值逐项固定", () => {
    expect(Object.keys(NEED_OVERRIDES)).toHaveLength(5)
    expect(NEED_OVERRIDES).toEqual(EXPECTED_OVERRIDES)
  })

  it("每项覆盖都在 rows 中唯一命中（模拟行），并只重算 need/total/qty/amount", () => {
    const untouched = row("普通行", {
      years: { 2026: 10 },
      source: "自动",
    })
    const rows = [
      untouched,
      ...Object.keys(EXPECTED_OVERRIDES).map((name) =>
        row(name, { reserve: 5, stock: 4, price: 100, years: { 2026: 10 }, source: "自动" })
      ),
    ]

    const result = applyNeedOverrides(rows)

    expect(result.applied).toHaveLength(5)
    expect(result.missing).toEqual([])
    expect(result.duplicated).toEqual([])
    for (const item of rows.slice(1)) {
      const need = EXPECTED_OVERRIDES[item.name as keyof typeof EXPECTED_OVERRIDES]
      expect(item.need).toBe(need)
      expect(item.total).toBe(need + 5)
      expect(item.qty).toBe(need + 5 - 4)
      expect(item.amount).toBe((need + 5 - 4) * 100)
      // 库存/储备/价格/年份/来源保持系统自动值
      expect(item.reserve).toBe(5)
      expect(item.stock).toBe(4)
      expect(item.price).toBe(100)
      expect(item.years).toEqual({ 2026: 10 })
      expect(item.source).toBe("自动")
    }
    // 不覆盖的行原样不动
    expect(untouched).toMatchObject({ need: 10, total: 12, qty: 9, amount: 900 })
  })

  it("H08GX（宝钢）示例按当前库存/储备重算：1432 + 0 − 0 = 1432", () => {
    const rows = [
      row("盘条H08GX（宝钢）", {
        need: 1000,
        reserve: 0,
        stock: 0,
        price: 5000,
        total: 1000,
        qty: 1000,
        amount: 5000000,
      }),
    ]

    applyNeedOverrides(rows)

    expect(rows[0]).toMatchObject({
      need: 1432,
      reserve: 0,
      stock: 0,
      price: 5000,
      total: 1432,
      qty: 1432,
      amount: 7160000,
    })
  })

  it("重复命中的名字会被报告", () => {
    const result = applyNeedOverrides([row("盘条H08GX（宝钢）"), row("盘条H08GX（宝钢）")])

    expect(result.duplicated).toEqual(["盘条H08GX（宝钢）"])
    expect(result.applied).toEqual(["盘条H08GX（宝钢）"])
    expect(result.missing).toHaveLength(4)
  })
})
