// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"

const store = vi.hoisted(() => ({
  row: null as null | { year: number; dataJson: string; generatedAt: string; savedAt: Date },
}))
vi.mock("@/lib/db", () => ({
  prisma: {
    planRebuildSnapshot: {
      findUnique: vi.fn(async () => store.row),
      upsert: vi.fn(async (args: { create: typeof store.row }) => {
        store.row = args.create
      }),
    },
  },
}))

import { prisma } from "@/lib/db"
import { isValidPlanData, loadPlanSnapshot, PLAN_ALGO_VERSION, savePlanSnapshot } from "./plan-snapshot"
import type { RebuildPlanData } from "./rebuild-plan-data"

const sample: RebuildPlanData = {
  year: 2027,
  generatedAt: "2026-12-18T08:00:00.000Z",
  rows: [{
    no: 1, category: "碳钢盘条", code: "12010100000001", name: "盘条H08A", spec: "", unit: "吨",
    price: 3500, need: 100, reserve: 10, total: 110, stock: 5, qty: 105, amount: 367500,
    years: { 2026: 100 }, source: "",
  }],
  categories: [{
    name: "碳钢盘条", qty: 105, amount: 367500, rows: 1, color: "sky",
    monthlyQty: 8.75, monthlyAmount: 30625, quarterlyQty: 26.25, quarterlyAmount: 91875,
  }],
  total: 367500,
  detailTotal: 367500,
  bTotal: 0,
  bridgeRows: 1,
  rawmatRows: 1,
  invoiceRows: 1,
}

let warnSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  store.row = null
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
  vi.mocked(prisma.planRebuildSnapshot.findUnique).mockClear()
  vi.mocked(prisma.planRebuildSnapshot.upsert).mockClear()
})

afterEach(() => {
  warnSpy.mockRestore()
})

describe("计划结果快照存储（SQLite plan_rebuild_snapshots）", () => {
  it("upsert 写入 plan_rebuild_snapshots（version/savedAt/data）并能读回", async () => {
    await savePlanSnapshot(sample)
    expect(prisma.planRebuildSnapshot.upsert).toHaveBeenCalledTimes(1)
    expect(store.row?.year).toBe(2027)
    expect(store.row?.generatedAt).toBe(sample.generatedAt)
    const raw = JSON.parse(store.row!.dataJson)
    expect(raw.version).toBe(1)
    expect(raw.algoVersion).toBe(PLAN_ALGO_VERSION)
    expect(typeof raw.savedAt).toBe("string")
    expect(raw.data).toEqual(sample)
    expect(await loadPlanSnapshot()).toEqual(sample)
  })

  it("算法版本变更时旧快照失效，需按新算法重算", async () => {
    await savePlanSnapshot(sample)
    store.row!.dataJson = JSON.stringify({
      version: 1,
      algoVersion: "old-algo",
      savedAt: "2026-12-01T00:00:00.000Z",
      data: sample,
    })
    await expect(loadPlanSnapshot()).resolves.toBeNull()
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("计划算法版本已变更"))
  })

  it("缺失、JSON 损坏、基本形状不合法都按无快照处理（损坏时 warn）", async () => {
    expect(await loadPlanSnapshot()).toBeNull()

    await savePlanSnapshot(sample)
    store.row!.dataJson = "{bad-json"
    await expect(loadPlanSnapshot()).resolves.toBeNull()
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("计划快照数据损坏"))

    store.row!.dataJson = JSON.stringify({
      version: 1, algoVersion: PLAN_ALGO_VERSION, savedAt: "x", data: { ...sample, total: "oops" },
    })
    await expect(loadPlanSnapshot()).resolves.toBeNull()
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("计划快照格式不正确"))

    expect(isValidPlanData({ ...sample, rows: [{ name: "x" }] })).toBe(false)
    expect(isValidPlanData(sample)).toBe(true)
    // 旧快照没有 salesPlanSummary 字段：仍合法（导出回退默认销售计划）
    expect(isValidPlanData({ ...sample })).toBe(true)
    expect(
      isValidPlanData({
        ...sample,
        salesPlanSummary: {
          electrode: 86539.45, wire: 10279, strip: 288, flux: 4500,
          nonferrous: 636, total: 102242.45,
        },
      })
    ).toBe(true)
    // 有该字段但形状不完整：按不合法处理
    expect(
      isValidPlanData({ ...sample, salesPlanSummary: { electrode: 1 } })
    ).toBe(false)
  })

  it("读取数据库异常时按无快照处理并告警", async () => {
    vi.mocked(prisma.planRebuildSnapshot.findUnique).mockRejectedValueOnce(new Error("db busy"))
    await expect(loadPlanSnapshot()).resolves.toBeNull()
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("读取计划快照失败"),
      expect.anything()
    )
  })
})
