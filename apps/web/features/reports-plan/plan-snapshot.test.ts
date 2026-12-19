// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  isValidPlanData,
  loadPlanSnapshot,
  planSnapshotPath,
  planSnapshotRootDir,
  savePlanSnapshot,
} from "./plan-snapshot"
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

let root = ""
let warnSpy: ReturnType<typeof vi.spyOn>

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "pcn-plan-snapshot-"))
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
})

afterEach(async () => {
  warnSpy.mockRestore()
  delete process.env.PLAN_REBUILD_DATA_DIR
  await rm(root, { recursive: true, force: true })
})

describe("计划结果快照存储", () => {
  it("原子写入 data/plan-rebuild/2027.json（version/savedAt/data）并能读回", async () => {
    await savePlanSnapshot(sample, root)
    const file = planSnapshotPath(root)
    expect(file).toBe(path.join(root, "data", "plan-rebuild", "2027.json"))
    const raw = JSON.parse(await readFile(file, "utf8"))
    expect(raw.version).toBe(1)
    expect(typeof raw.savedAt).toBe("string")
    expect(raw.data).toEqual(sample)
    expect(await loadPlanSnapshot(root)).toEqual(sample)
  })

  it("缺失、JSON 损坏、基本形状不合法都按无快照处理（损坏时 warn）", async () => {
    expect(await loadPlanSnapshot(root)).toBeNull()

    const file = planSnapshotPath(root)
    await savePlanSnapshot(sample, root)
    await writeFile(file, "{bad-json", "utf8")
    await expect(loadPlanSnapshot(root)).resolves.toBeNull()
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("计划快照文件损坏"))

    await writeFile(
      file,
      JSON.stringify({ version: 1, savedAt: "x", data: { ...sample, total: "oops" } }),
      "utf8"
    )
    await expect(loadPlanSnapshot(root)).resolves.toBeNull()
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

  it("PLAN_REBUILD_DATA_DIR 环境变量可覆盖根目录", async () => {
    process.env.PLAN_REBUILD_DATA_DIR = root
    expect(planSnapshotRootDir()).toBe(root)
    expect(planSnapshotPath()).toBe(path.join(root, "data", "plan-rebuild", "2027.json"))
    await savePlanSnapshot(sample)
    expect(await loadPlanSnapshot()).toEqual(sample)
  })
})
