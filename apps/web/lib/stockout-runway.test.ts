import { describe, expect, it, vi } from "vitest"

vi.mock("./db", () => ({ prisma: { inventoryItem: { findMany: vi.fn() } } }))

import { prisma } from "./db"
import { getStockoutRunway, tierOfDays } from "./stockout-runway"

const findMany = vi.mocked(prisma.inventoryItem.findMany)

const row = (
  name: string,
  category: string,
  status: string,
  qtyKg: number,
  safetyKg: number,
  gapKg: number,
  outPrevMonthKg: number
) => ({
  id: name,
  name,
  spec: "",
  category,
  status,
  qtyKg,
  safetyKg,
  gapKg,
  outPrevMonthKg,
})

describe("分级阈值（沿用原版 7/14 天）", () => {
  it("7 天以下 critical、14 天以下 watch、其余 healthy、无数据 unknown", () => {
    expect(tierOfDays(6.9)).toBe("critical")
    expect(tierOfDays(7)).toBe("watch")
    expect(tierOfDays(13.9)).toBe("watch")
    expect(tierOfDays(14)).toBe("healthy")
    expect(tierOfDays(null)).toBe("unknown")
  })
})

describe("缺货跑道取数", () => {
  it("缺货优先 + 每品类最多 2 个 + 同档按缺口降序", async () => {
    findMany.mockResolvedValueOnce([
      // 铁合金粉：3 个 out，应只取缺口最大的 2 个。
      row("料A", "铁合金粉", "out", 0, 100, 100, 3000),
      row("料B", "铁合金粉", "out", 0, 90, 90, 3000),
      row("料C", "铁合金粉", "out", 0, 80, 80, 3000),
      // 化工粉料 out 档：品类不同，应入选，且排在 low 档之前。
      row("料E", "化工粉料", "out", 0, 500, 500, 3000),
      // 矿石粉 low 档：缺口再小也排在 out 之后。
      row("料D", "矿石粉", "low", 100, 200, 100, 3000),
    ] as never)
    const p = await getStockoutRunway()
    expect(p.items.map((i) => i.fullName)).toEqual([
      "料E",
      "料A",
      "料B",
      "料D",
    ])
  })

  it("混料：5 待补 + 5 充足，统计口径仍只算待补", async () => {
    const rows = []
    // 4 个待补（out/low）
    for (let i = 0; i < 4; i++)
      rows.push(row(`待补${i}`, `待补类${i}`, i === 0 ? "out" : "low", 0, 1000, 1000, 100 + i))
    // 6 个充足，出库各异，只选出库大的 5 个。
    for (let i = 0; i < 6; i++)
      rows.push(row(`充足${i}`, `充足类${i}`, "ok", 3000, 1000, 0, 6000 - i * 1000))
    findMany.mockResolvedValueOnce(rows as never)
    const p = await getStockoutRunway()
    expect(p.items.length).toBe(9) // 4 待补 + 5 充足（配额 5）
    expect(p.items.filter((i) => i.status === "ok").length).toBe(5)
    // 充足组按出库降序：充足5(1000) 被配额排除，取充足0~4。
    expect(p.items.filter((i) => i.status === "ok").map((i) => i.fullName)).toEqual([
      "充足0", "充足1", "充足2", "充足3", "充足4",
    ])
    // 统计只算 4 个待补：total=4、缺口=4 吨、覆盖率 100%。
    expect(p.total).toBe(4)
    expect(p.gapTotalTon).toBe(4)
    expect(p.covered).toBe(4)
  })

  it("天数用上月完整月日均；无出库留 null 不冒充 0；0 现存是真断货", async () => {
    findMany.mockResolvedValueOnce([
      // 上月 3000kg = 100kg/天；现存 710kg → 7.1 天（避开 7 天浮点边界）。
      row("有数据", "品类1", "low", 710, 1420, 710, 3000),
      // 无出库数据：天数 null、unknown。
      row("无出库", "品类2", "out", 0, 50, 50, 0),
    ] as never)
    const p = await getStockoutRunway()
    const withData = p.items.find((i) => i.fullName === "有数据")!
    const noData = p.items.find((i) => i.fullName === "无出库")!
    expect(withData.days).toBeCloseTo(7.1, 5)
    expect(withData.safetyDays).toBeCloseTo(14.2, 5)
    expect(withData.tier).toBe("watch")
    expect(noData.days).toBeNull()
    expect(noData.tier).toBe("unknown")
    expect(p.covered).toBe(1)
    expect(p.total).toBe(2)
    // 全局最快断货按全部待补算（不是图上 Top10），无出库的不参与。
    expect(p.shortest).toEqual({ name: "有数据", days: 7.1 })
  })

  it("gapTotal 用全部待补行，不是只算 Top10", async () => {
    findMany.mockResolvedValueOnce([
      row("料1", "c1", "out", 0, 10000, 10000, 1000),
      row("料2", "c1", "out", 0, 10000, 10000, 1000),
      row("料3", "c2", "out", 0, 10000, 10000, 1000),
    ] as never)
    const p = await getStockoutRunway()
    expect(p.gapTotalTon).toBe(30)
    expect(p.items.length).toBe(3)
  })
})
