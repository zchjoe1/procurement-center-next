// @vitest-environment node
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { loadSavedSalesPlan, salesPlanPaths, saveSalesPlan } from "./sales-plan-storage"
import { buildXlsxBytes } from "./xlsx-export"

const CATEGORIES: [string, number][] = [
  ["普通", 28838],
  ["低氢", 47000],
  ["不锈钢", 5600],
  ["铸铁", 17.85],
  ["纯镍", 66.7],
  ["堆焊", 96.4],
  ["耐热", 4700],
  ["低温", 220.5],
  ["低合金钢药芯焊丝（本部产）", 8990],
  ["不锈钢药芯焊丝", 1289],
  ["有色焊丝", 636],
  ["烧结焊剂（本部产）", 4500],
  ["焊带", 288],
]

function planBytes(override?: { category: string; volume: number }) {
  const rows: (string | number | null)[][] = [
    ["地区分布量（吨）"],
    ["片区", "合计"],
    ...CATEGORIES.map(([name, volume]) => [
      name,
      override?.category === name ? override.volume : volume,
    ]),
  ]
  // 合计行按各类之和给出（可被 override 改变）
  const total = rows.slice(2).reduce((sum, r) => sum + Number(r[1]), 0)
  rows.push(["合计", total])
  return buildXlsxBytes([{ name: "地区分布量", rows }])
}

let root = ""
let warnSpy: ReturnType<typeof vi.spyOn>

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "pcn-sales-plan-"))
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
})

afterEach(async () => {
  warnSpy.mockRestore()
  await rm(root, { recursive: true, force: true })
})

describe("销售计划存储", () => {
  it("保存写原件到 uploads/plan-sales、解析结果到 sales-plans/2027.json，并能读回", async () => {
    const bytes = planBytes()
    const { saved, preview } = await saveSalesPlan(
      { bytes, originalName: "2027年内销销售计划.xlsx", uploadedBy: "管理员" },
      root
    )
    expect(saved.version).toBe(1)
    expect(saved.year).toBe(2027)
    expect(saved.originalName).toBe("2027年内销销售计划.xlsx")
    expect(saved.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(saved.uploadedBy).toBe("管理员")
    expect(saved.categories).toHaveLength(13)
    expect(preview.groups.find((g) => g.key === "盘条H08A")?.target).toBe(20186.6)

    const paths = salesPlanPaths(root)
    const json = JSON.parse(await readFile(paths.jsonPath, "utf8"))
    expect(json.sha256).toBe(saved.sha256)
    expect(json.categories).toHaveLength(13)
    const uploads = await readdir(paths.uploadDir)
    expect(uploads).toHaveLength(1)
    expect(uploads[0]).toMatch(/^plan-sales-2027-\d{14}-[0-9a-f]{12}\.xlsx$/)
    expect((await readFile(path.join(paths.uploadDir, uploads[0]))).equals(Buffer.from(bytes))).toBe(true)

    const loaded = await loadSavedSalesPlan(root)
    expect(loaded).toEqual(saved)
  })

  it("再次上传覆盖解析结果（按新销量生效）", async () => {
    await saveSalesPlan({ bytes: planBytes(), originalName: "a.xlsx", uploadedBy: "管理员" }, root)
    const second = await saveSalesPlan(
      {
        bytes: planBytes({ category: "普通", volume: 30000 }),
        originalName: "b.xlsx",
        uploadedBy: "管理员",
      },
      root
    )
    expect(second.preview.groups.find((g) => g.key === "盘条H08A")?.target).toBe(21000)
    const loaded = await loadSavedSalesPlan(root)
    expect(loaded?.originalName).toBe("b.xlsx")
    expect(loaded?.categories.find((c) => c.category === "普通")?.volume).toBe(30000)
  })

  it("缺失/损坏/字段不全时返回 null 并 console.warn", async () => {
    expect(await loadSavedSalesPlan(root)).toBeNull()
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("未找到已保存的 2027 销售计划"))

    const paths = salesPlanPaths(root)
    await saveSalesPlan({ bytes: planBytes(), originalName: "a.xlsx", uploadedBy: "管理员" }, root)
    await writeFile(paths.jsonPath, "{not-json", "utf8")
    warnSpy.mockClear()
    expect(await loadSavedSalesPlan(root)).toBeNull()
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("文件损坏"))

    await writeFile(
      paths.jsonPath,
      JSON.stringify({ version: 1, year: 2027, categories: [] }),
      "utf8"
    )
    warnSpy.mockClear()
    expect(await loadSavedSalesPlan(root)).toBeNull()
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("内容不完整"))
  })
})
