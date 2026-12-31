// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const snapshotStore = vi.hoisted(() => ({
  row: null as null | { year: number; dataJson: string; generatedAt: string; savedAt: Date },
}))
vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRawUnsafe: vi.fn(),
    planRebuildSnapshot: {
      findUnique: vi.fn(async () => snapshotStore.row),
      upsert: vi.fn(async (args: { create: typeof snapshotStore.row }) => {
        snapshotStore.row = args.create
      }),
    },
  },
}))

import { prisma } from "@/lib/db"
import {
  buildRebuildPlanData,
  getLastPlanRefreshError,
  invalidatePlanCache,
  type RebuildPlanData,
} from "./rebuild-plan-data"
import { loadPlanSnapshot, savePlanSnapshot } from "./plan-snapshot"
import { DEFAULT_SALES_PLAN_CATEGORIES } from "./sales-plan-2027"

const queryMock = prisma.$queryRawUnsafe as unknown as ReturnType<typeof vi.fn>

const oldSnapshot: RebuildPlanData = {
  year: 2027,
  generatedAt: "2026-12-18T00:00:00.000Z",
  rows: [{
    no: 1, category: "碳钢盘条", code: "12010100000001", name: "盘条H08A", spec: "", unit: "吨",
    price: 3500, need: 100, reserve: 0, total: 100, stock: 0, qty: 100, amount: 350000,
    years: { 2026: 100 }, source: "",
  }],
  categories: [{
    name: "碳钢盘条", qty: 100, amount: 350000, rows: 1, color: "sky",
    monthlyQty: 8.33, monthlyAmount: 29166.67, quarterlyQty: 25, quarterlyAmount: 87500,
  }],
  total: 350000,
  detailTotal: 350000,
  bTotal: 0,
  bridgeRows: 1,
  rawmatRows: 1,
  invoiceRows: 1,
}

const invoiceFixture = [{
  y: "2026",
  mc: "12010100000001",
  nm: "盘条H08A",
  unit: "吨",
  q: "1000",
  amt: 350000000,
}]

let root = ""
let warnSpy: ReturnType<typeof vi.spyOn>
let fetchMock: ReturnType<typeof vi.fn>

function bridgeResponse(input: unknown) {
  const url = String(input)
  const rows = url.includes("/rawmat")
    ? []
    : [["1201", "12010100000001", "盘条H08A", "", 100, 1, "4I-02", "001"]]
  return { ok: true, json: async () => ({ rows }) }
}

async function waitUntil(check: () => boolean | Promise<boolean>, timeout = 3000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (await check()) return
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error("waitUntil timeout")
}

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "pcn-plan-rebuild-"))
  process.env.PLAN_SALES_DATA_DIR = path.join(root, "sales-empty")
})

afterAll(async () => {
  delete process.env.PLAN_SALES_DATA_DIR
  await rm(root, { recursive: true, force: true })
})

beforeEach(async () => {
  snapshotStore.row = null
  invalidatePlanCache()
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
  queryMock.mockReset().mockResolvedValue(invoiceFixture)
  fetchMock = vi.fn(async (input: unknown) => bridgeResponse(input))
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  warnSpy.mockRestore()
  vi.unstubAllGlobals()
})

describe("buildRebuildPlanData 数据库快照", () => {
  it("不再生成 3602 反包焊丝汇总行（加工原材料不计那 3000 多万）", async () => {
    // 对照：只有正常发票时的总额
    const baseline = await buildRebuildPlanData(true)

    queryMock.mockResolvedValue([
      ...invoiceFixture,
      {
        y: "2026",
        mc: "36020000000001",
        nm: "焊丝T492T1-1C1A",
        unit: "吨",
        q: "0",
        amt: "3079874034",
      },
    ])
    const data = await buildRebuildPlanData(true)

    expect(data.rows.some((r) => r.code.startsWith("3602") || r.name.includes("反包"))).toBe(false)
    const processing = data.categories.find((c) => c.name === "加工原材料")
    expect(processing?.amount ?? 0).toBe(0)
    expect(processing?.rows ?? 0).toBe(0)
    // 3602 的 2026 发票金额不进总额，结果与无该发票时完全一致
    expect(data.total).toBe(baseline.total)
  })

  it("缓存空但有快照：立即返回快照，后台刷新成功后更新内存缓存与快照", async () => {
    await savePlanSnapshot(oldSnapshot)
    let releaseBridge!: () => void
    const gate = new Promise<void>((resolve) => { releaseBridge = resolve })
    fetchMock.mockImplementation(async (input: unknown) => {
      await gate
      return bridgeResponse(input)
    })

    const started = Date.now()
    const first = await buildRebuildPlanData()
    const elapsed = Date.now() - started
    expect(elapsed).toBeLessThan(500)
    expect(first.generatedAt).toBe(oldSnapshot.generatedAt)
    expect(first.total).toBe(350000)

    // 后台确实触发了桥刷新（4 个桥请求）
    await waitUntil(() => fetchMock.mock.calls.length >= 4)
    releaseBridge()
    await waitUntil(async () => {
      const snap = await loadPlanSnapshot()
      return !!snap && snap.generatedAt !== oldSnapshot.generatedAt
    })
    const fresh = await buildRebuildPlanData()
    expect(fresh.generatedAt).not.toBe(oldSnapshot.generatedAt)
    expect(fresh.total).not.toBe(oldSnapshot.total)
    const snap = await loadPlanSnapshot()
    expect(snap?.generatedAt).toBe(fresh.generatedAt)
    expect(snap?.total).toBe(fresh.total)
    expect(getLastPlanRefreshError()).toBeNull()
  })

  it("无缓存也无快照：等待一次构建并写入新快照（返回前已落库）", async () => {
    expect(snapshotStore.row).toBeNull()
    let releaseBridge!: () => void
    const gate = new Promise<void>((resolve) => { releaseBridge = resolve })
    fetchMock.mockImplementation(async (input: unknown) => {
      await gate
      return bridgeResponse(input)
    })
    const pending = buildRebuildPlanData()
    await new Promise((r) => setTimeout(r, 40))
    let settled = false
    void pending.then(() => { settled = true })
    await new Promise((r) => setTimeout(r, 20))
    expect(settled).toBe(false)
    releaseBridge()
    const data = await pending
    expect(data.generatedAt).toBeTruthy()
    expect(data.total).toBeGreaterThan(0)
    // 未上传销售计划：封面小表回退内置默认 13 类
    expect(data.salesPlanSummary).toEqual({
      electrode: 86539.45, wire: 10279, strip: 288, flux: 4500,
      nonferrous: 636, total: 102242.45,
    })
    const snap = await loadPlanSnapshot()
    expect(snap).toEqual(data)
  })

  it("salesPlanSummary 来自已保存销售计划：上传新销量后封面小表随动", async () => {
    const salesRoot = path.join(root, "sales-custom")
    process.env.PLAN_SALES_DATA_DIR = salesRoot
    try {
      await mkdir(path.join(salesRoot, "data", "sales-plans"), { recursive: true })
      await writeFile(
        path.join(salesRoot, "data", "sales-plans", "2027.json"),
        JSON.stringify({
          version: 1,
          year: 2027,
          originalName: "2027年内销销售计划.xlsx",
          sha256: "abc",
          uploadedAt: "2026-12-18T00:00:00.000Z",
          uploadedBy: "管理员",
          categories: DEFAULT_SALES_PLAN_CATEGORIES.map((c) =>
            c.category === "普通" ? { ...c, volume: 30000 } : c
          ),
        }),
        "utf8"
      )
      const data = await buildRebuildPlanData(true)
      expect(data.salesPlanSummary).toEqual({
        electrode: 86539.45 + (30000 - 28838),
        wire: 10279,
        strip: 288,
        flux: 4500,
        nonferrous: 636,
        total: 102242.45 + (30000 - 28838),
      })
    } finally {
      process.env.PLAN_SALES_DATA_DIR = path.join(root, "sales-empty")
    }
  })

  it("快照损坏时按无快照处理并告警，重新构建后覆盖为有效快照", async () => {
    snapshotStore.row = { year: 2027, dataJson: "{broken", generatedAt: "", savedAt: new Date() }
    const data = await buildRebuildPlanData()
    expect(data.total).toBeGreaterThan(0)
    expect(warnSpy.mock.calls.some((args: unknown[]) => String(args[0]).includes("计划快照数据损坏"))).toBe(true)
    const snap = await loadPlanSnapshot()
    expect(snap?.generatedAt).toBe(data.generatedAt)
  })

  it("force=true 等新构建；失败回退旧快照且不覆盖它，成功后更新快照", async () => {
    await savePlanSnapshot(oldSnapshot)
    invalidatePlanCache()
    fetchMock.mockRejectedValue(new Error("bridge down"))

    const fallback = await buildRebuildPlanData(true)
    expect(fallback.generatedAt).toBe(oldSnapshot.generatedAt)
    expect(getLastPlanRefreshError()).toBe("bridge down")
    const stillOld = await loadPlanSnapshot()
    expect(stillOld?.generatedAt).toBe(oldSnapshot.generatedAt)
    expect(warnSpy.mock.calls.some((args: unknown[]) => String(args[0]).includes("回退旧缓存/快照"))).toBe(true)

    fetchMock.mockImplementation(async (input: unknown) => bridgeResponse(input))
    const fresh = await buildRebuildPlanData(true)
    expect(fresh.generatedAt).not.toBe(oldSnapshot.generatedAt)
    expect(getLastPlanRefreshError()).toBeNull()
    const snap = await loadPlanSnapshot()
    expect(snap?.generatedAt).toBe(fresh.generatedAt)
  })
})
