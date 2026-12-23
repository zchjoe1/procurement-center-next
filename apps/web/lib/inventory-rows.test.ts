import { beforeEach, describe, expect, it, vi } from "vitest"

import type { InventoryRow } from "@/features/budgets/components/inventory-data"

// 缓存重建会读本地 SQLite；这里只关心「有没有重读」，把 prisma 换成计数桩。
const { findManyItem, findManyDay, bridgeGetMock } = vi.hoisted(() => ({
  findManyItem: vi.fn(),
  findManyDay: vi.fn(),
  bridgeGetMock: vi.fn(),
}))
vi.mock("./db", () => ({
  prisma: {
    inventoryItem: { findMany: findManyItem },
    inventoryDayTotal: { findMany: findManyDay },
  },
}))
vi.mock("./nc-bridge", () => ({
  bridgeGet: bridgeGetMock,
  getChannelValue: vi.fn(),
}))

import {
  filterAndSortRows,
  getInventoryRows,
  invalidateInventory,
} from "./inventory-rows"

const row = (id: number, over: Partial<InventoryRow> = {}): InventoryRow => ({
  id,
  code: `C${id}`,
  name: `物料${id}`,
  spec: "3.2",
  category: id % 2 ? "焊条" : "矿石",
  qty: 10,
  safety: 20,
  gap: id,
  batch: 4,
  lot: "",
  outQty: 0,
  outPrevMonth: 0,
  pending: 0,
  status: id % 3 ? "ok" : "out",
  ...over,
})

const rows = [row(1), row(2), row(3), row(4)]

describe("库存全量筛选与排序", () => {
  it("状态筛选在全量上做，不是当前页", () => {
    const result = filterAndSortRows(rows, { status: "out", sort: "gap" })
    expect(result.map((item) => item.id)).toEqual([3])
  })

  it("分类与搜索同时收窄", () => {
    const result = filterAndSortRows(rows, {
      category: "矿石",
      search: "物料2",
      sort: "gap",
    })
    expect(result.map((item) => item.id)).toEqual([2])
  })

  it("默认按名称升序，缺口可显式倒序", () => {
    expect(filterAndSortRows(rows).map((item) => item.id)).toEqual([1, 2, 3, 4])
    expect(
      filterAndSortRows(rows, { sort: "gap", dir: "desc" }).map((item) => item.id)
    ).toEqual([4, 3, 2, 1])
  })

  it("到货待检按批号合计 pendingTotal 排序，不按首值 pending", () => {
    const pending = [
      row(1, { pending: 84, pendingTotal: 190 }),
      row(2, { pending: 54, pendingTotal: 108 }),
      row(3, { pending: 0, pendingTotal: 0 }),
    ]
    expect(
      filterAndSortRows(pending, { sort: "pending", dir: "desc" }).map((r) => r.id)
    ).toEqual([1, 2, 3])
  })

  it("名称列按中文排序，不按字节序", () => {
    const named = [
      row(1, { name: "铝矾土" }),
      row(2, { name: "电焊条" }),
      row(3, { name: "中碳锰铁" }),
    ]
    const result = filterAndSortRows(named, {
      sort: "name",
      dir: "asc",
    })
    const expected = [...named].sort((a, b) =>
      a.name.localeCompare(b.name, "zh-CN")
    )
    expect(result.map((item) => item.name)).toEqual(
      expected.map((item) => item.name)
    )
  })
})

describe("到货待检：批号级拼接与历史过滤", () => {
  it("多批号用「、」拼接、30 天内过滤、pending 取首值供汇总", async () => {
    const today = new Date()
    const recent = new Date(today)
    recent.setDate(recent.getDate() - 10)
    const old = new Date(today)
    old.setDate(old.getDate() - 365)

    bridgeGetMock.mockResolvedValue({
      columns: ["原材料编码", "批号", "到货待检", "到货日期"],
      zh_columns: ["原材料编码", "批号", "到货待检", "到货日期"],
      rows: [
        ["1401095", "A66210", "35", recent.toISOString().slice(0, 10)],
        ["1401095", "96107", "12", recent.toISOString().slice(0, 10)],
        ["1401095", "OLD2016", "9999", old.toISOString().slice(0, 10)], // 历史，应过滤
        ["OTHER", "B1", "7", recent.toISOString().slice(0, 10)],
      ],
    })
    findManyItem.mockResolvedValue([
      {
        id: "1",
        code: "1401095",
        name: "微碳铬铁(B)",
        spec: "粉",
        model: "",
        unit: "吨",
        category: "铁合金",
        categoryCode: "1401",
        qtyKg: 100,
        qtyTotalKg: 100,
        safetyKg: 50,
        gapKg: 0,
        batchKg: 10,
        outQtyKg: 5,
        outPrevMonthKg: 3,
        status: "ok",
        updatedAt: "2026-12-01",
      },
    ])
    findManyDay.mockResolvedValue([])
    invalidateInventory("raw")

    const result = await getInventoryRows("raw", 1, 50)
    const target = result.rows.find((r) => r.code === "1401095")
    expect(target).toBeTruthy()
    // 批号与数量一一对应，历史批号 OLD2016 被过滤
    expect(target?.lot).toBe("A66210、96107")
    expect(target?.pendingText).toBe("35、12")
    // pending 数值取首值，供汇总行用
    expect(target?.pending).toBe(35)
    // 到货待检单独用短超时、不重试，桥慢时不长时间阻塞库存页
    expect(bridgeGetMock).toHaveBeenCalledWith("/rawmat-arrival", 2500, 1)
  })
})

describe("invalidateInventory（同步后清缓存）", () => {
  beforeEach(() => {
    findManyItem.mockReset().mockResolvedValue([])
    findManyDay.mockReset().mockResolvedValue([])
    invalidateInventory("product")
    invalidateInventory("raw")
  })

  it("清掉指定 kind 后下一次取数重建，未失效的 kind 不受影响", async () => {
    await getInventoryRows("product", 1, 50)
    expect(findManyItem).toHaveBeenCalledTimes(1)
    await getInventoryRows("product", 1, 50)
    expect(findManyItem).toHaveBeenCalledTimes(1) // TTL 内命中缓存

    await getInventoryRows("raw", 1, 50)
    expect(findManyItem).toHaveBeenCalledTimes(2)
    invalidateInventory("product")
    await getInventoryRows("product", 1, 50)
    expect(findManyItem).toHaveBeenCalledTimes(3)
    await getInventoryRows("raw", 1, 50)
    expect(findManyItem).toHaveBeenCalledTimes(3) // raw 缓存仍在
  })
})

describe("现存量口径：显示含留货、状态同源，缺口仍按常规", () => {
  beforeEach(() => {
    findManyItem.mockReset()
    findManyDay.mockReset().mockResolvedValue([])
    bridgeGetMock.mockReset()
    invalidateInventory("raw")
    invalidateInventory("product")
  })

  it("qty 取 qtyTotalKg（含留货），status 读库内分级与预警/首页同源", async () => {
    findManyItem.mockResolvedValue([
      {
        id: "1",
        code: "1801006",
        name: "冰晶粉",
        spec: "粉",
        model: "",
        unit: "吨",
        category: "化工原料",
        categoryCode: "1801",
        qtyKg: 4000,
        qtyTotalKg: 4940,
        safetyKg: 3000,
        gapKg: 0,
        batchKg: 1000,
        outQtyKg: 0,
        outPrevMonthKg: 0,
        status: "watch",
        updatedAt: "2026-12-01",
      },
    ])
    const result = await getInventoryRows("raw", 1, 50)
    const target = result.rows[0]
    expect(target.qty).toBe(4.94) // 含留货
    expect(target.safety).toBe(3)
    expect(target.gap).toBe(0) // 缺口仍按常规入库值，不受显示口径影响
    // 分级必须与库内 status / 预警 / 首页一致（常规 qtyKg=4.0, safety=3 → watch），
    // 不用含留货 qtyTotalKg 重算，否则库存页五档与预警/首页不对账。
    expect(target.status).toBe("watch")
  })
})

describe("四卡汇总随筛选联动", () => {
  beforeEach(() => {
    findManyItem.mockReset().mockResolvedValue([
      {
        id: "1",
        code: "C1",
        name: "甲料",
        spec: "粉",
        model: "",
        unit: "吨",
        category: "铁合金",
        categoryCode: "1401",
        qtyKg: 1000,
        qtyTotalKg: 1000,
        safetyKg: 500,
        gapKg: 0,
        batchKg: 0,
        outQtyKg: 0,
        outPrevMonthKg: 0,
        status: "ok",
        updatedAt: "2026-12-01",
      },
      {
        id: "2",
        code: "C2",
        name: "乙料",
        spec: "粉",
        model: "",
        unit: "吨",
        category: "矿石",
        categoryCode: "1501",
        qtyKg: 2000,
        qtyTotalKg: 2000,
        safetyKg: 400,
        gapKg: 100,
        batchKg: 0,
        outQtyKg: 0,
        outPrevMonthKg: 0,
        status: "low",
        updatedAt: "2026-12-01",
      },
    ])
    findManyDay.mockReset().mockResolvedValue([
      { snapDate: "2026-12-22", qtyTotalKg: 10000 },
    ])
    bridgeGetMock.mockReset().mockResolvedValue({ rows: [] })
    invalidateInventory("raw")
  })

  it("无筛选时保留全量汇总与快照字段", async () => {
    const result = await getInventoryRows("raw", 1, 50)
    expect(result.total).toBe(2)
    expect(result.summary.stockQty).toBe(3)
    expect(result.summary.lowCount).toBe(1)
    expect(result.summary.stockDelta).toBe(-7)
    expect(result.summary.stockTrend).toEqual([10])
  })

  it("按分类/状态筛选时四卡按筛选行重算，快照级字段留空", async () => {
    const byCat = await getInventoryRows("raw", 1, 50, { category: "矿石" })
    expect(byCat.total).toBe(1)
    expect(byCat.summary.stockQty).toBe(2)
    expect(byCat.summary.safetyQty).toBe(0.4)
    expect(byCat.summary.gapTotal).toBe(0.1)
    expect(byCat.summary.lowCount).toBe(1)
    expect(byCat.summary.stockDelta).toBe(0)
    expect(byCat.summary.stockBaseDate).toBeNull()
    expect(byCat.summary.stockTrend).toEqual([])
    expect(byCat.categories).toEqual(["矿石", "铁合金"])

    const byStatus = await getInventoryRows("raw", 1, 50, { status: "low" })
    expect(byStatus.summary.stockQty).toBe(2)
    expect(byStatus.summary.lowCount).toBe(1)
    expect(byStatus.summary.stockTrend).toEqual([])
  })
})
