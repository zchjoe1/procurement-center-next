// @vitest-environment node
import { describe, expect, it } from "vitest"

import {
  DEFAULT_SALES_PLAN_CATEGORIES,
  parseSalesPlanSheetRows,
  parseSalesPlanXlsx,
  SALES_PLAN_GROUPS,
  SalesPlanParseError,
  salesPlanCoverSummary,
  salesPlanTargets,
} from "./sales-plan-2027"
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

function defaultSheetRows(extraHeader?: string[]) {
  const header = ["片区", "A区", "合计", ...(extraHeader ?? [])]
  const rows: (string | number | null)[][] = [
    ["地区分布量（吨）"],
    [],
    header,
    ...CATEGORIES.map(([name, volume], i) => {
      const row: (string | number | null)[] = [name, volume / 2, volume]
      if (extraHeader) row.push(...new Array(extraHeader.length).fill(null))
      if (i === 0 && extraHeader) {
        // 额外列由调用方覆盖
      }
      return row
    }),
    ["合计", 51121.225, 102242.45, ...(extraHeader ? new Array(extraHeader.length).fill(null) : [])],
  ]
  return rows
}

function sheetBytes(rows: (string | number | null)[][], name = "地区分布量") {
  return buildXlsxBytes([{ name, rows }])
}

describe("2027 销售计划 xlsx 解析", () => {
  it("旧版无材料牌号/消耗量列：用默认 7 组映射，总量 102,242.45，7 组目标正确", () => {
    const bytes = sheetBytes(defaultSheetRows())
    const preview = parseSalesPlanXlsx(bytes, { originalName: "2027年内销销售计划.xlsx" })
    expect(preview.defaultsUsed).toBe(true)
    expect(preview.totalVolume).toBe(102242.45)
    expect(preview.declaredTotal).toBe(102242.45)
    expect(preview.categories).toHaveLength(13)
    expect(preview.groups.map((g) => [g.key, g.target])).toEqual([
      ["盘条H08A", 20186.6],
      ["盘条H08A(Y)", 32900],
      ["不锈钢丝", 4480],
      ["碳钢钢带", 7192],
      ["不锈钢钢带", 1031.2],
      ["有色金属", 228.96],
      ["焊带", 288],
    ])
    expect(preview.unmapped.map((u) => u.category)).toEqual([
      "铸铁",
      "纯镍",
      "堆焊",
      "耐热",
      "低温",
      "烧结焊剂（本部产）",
    ])
  })

  it("新版带材料牌号/消耗量列：读取并校验，按文件里的消耗量算目标", () => {
    const extra = ["材料牌号", "消耗量"]
    const rows = defaultSheetRows(extra)
    const materialByCategory: Record<string, [string, number]> = {
      普通: ["H08A", 0.6],
      低氢: ["盘条H08A(Y)", 0.7],
      不锈钢: ["不锈钢丝", 0.9],
      "低合金钢药芯焊丝（本部产）": ["碳钢钢带", 0.8],
      不锈钢药芯焊丝: ["不锈钢钢带", 0.8],
      有色焊丝: ["有色金属", 0.8],
      焊带: ["焊带", 1],
    }
    for (let i = 0; i < CATEGORIES.length; i++) {
      const name = CATEGORIES[i][0]
      const row = rows[3 + i]
      const hit = materialByCategory[name]
      if (hit) {
        row[3] = hit[0]
        row[4] = hit[1]
      }
    }
    const preview = parseSalesPlanXlsx(sheetBytes(rows), { originalName: "new.xlsx" })
    expect(preview.defaultsUsed).toBe(false)
    expect(preview.groups.find((g) => g.key === "盘条H08A")?.target).toBe(17302.8)
    expect(preview.groups.find((g) => g.key === "不锈钢丝")?.target).toBe(5040)
    expect(preview.categories.find((c) => c.category === "普通")).toMatchObject({
      mapped: true,
      material: "H08A",
      consumption: 0.6,
      target: 17302.8,
    })
  })

  it("材料牌号与组不一致 / 消耗量为 0 / 只缺一列都报明确中文错误", () => {
    const extra = ["材料牌号", "消耗量"]
    const rows = defaultSheetRows(extra)
    rows[3][3] = "H08GX" // 普通
    rows[3][4] = 0.7
    expect(() => parseSalesPlanSheetRows(rows, { originalName: "x" })).toThrow(
      /「普通」对应的材料牌号应为「盘条H08A」/
    )

    const rows2 = defaultSheetRows(extra)
    rows2[3][3] = "盘条H08A"
    rows2[3][4] = 0
    expect(() => parseSalesPlanSheetRows(rows2, { originalName: "x" })).toThrow(
      /「普通」的消耗量必须大于 0/
    )

    const rows3 = defaultSheetRows(["材料牌号"])
    expect(() => parseSalesPlanSheetRows(rows3, { originalName: "x" })).toThrow(
      /缺少「消耗量」列/
    )
  })

  it("合计不符 / 缺映射大类 / 少于 13 类 / 缺工作表都报错", () => {
    const badTotal = defaultSheetRows()
    badTotal[badTotal.length - 1][2] = 102242.9
    expect(() => parseSalesPlanSheetRows(badTotal, { originalName: "x" })).toThrow(
      /不一致，允许误差 0.05/
    )

    const missingMapped = defaultSheetRows().filter((row) => row[0] !== "焊带")
    expect(() => parseSalesPlanSheetRows(missingMapped, { originalName: "x" })).toThrow(
      /缺少必需的成品大类「焊带」/
    )

    const tooFew = defaultSheetRows().filter(
      (row) => !["铸铁", "纯镍", "堆焊", "耐热", "低温", "烧结焊剂（本部产）"].includes(String(row[0]))
    )
    expect(() => parseSalesPlanSheetRows(tooFew, { originalName: "x" })).toThrow(/少于 13 类/)

    const noSheet = sheetBytes([["片区", "合计"]], "别的表")
    expect(() => parseSalesPlanXlsx(noSheet, { originalName: "x" })).toThrow(SalesPlanParseError)
    expect(() => parseSalesPlanXlsx(noSheet, { originalName: "x" })).toThrow(/没有找到「地区分布量」/)
  })

  it("salesPlanTargets 优先用保存的销量/消耗量，缺失时回退默认", () => {
    const plan = {
      version: 1 as const,
      year: 2027 as const,
      originalName: "x.xlsx",
      sha256: "abc",
      uploadedAt: "2026-12-18T00:00:00.000Z",
      uploadedBy: "管理员",
      categories: SALES_PLAN_GROUPS.map((g) => ({
        category: g.category,
        volume: g.defaultSales,
        material: g.material,
        consumption: g.defaultConsumption,
      })),
    }
    plan.categories[0].volume = 1000
    plan.categories[0].consumption = 0.5
    expect(salesPlanTargets(plan).find((g) => g.key === "盘条H08A")?.target).toBe(500)
    expect(salesPlanTargets(null).find((g) => g.key === "盘条H08A")?.target).toBe(20186.6)
  })

  it("封面销售计划总量分组：默认 13 类与保存的 13 类口径一致（焊条/焊丝/焊带/焊剂/有色/合计）", () => {
    const fromSheet = salesPlanCoverSummary(
      CATEGORIES.map(([category, volume]) => ({ category, volume }))
    )
    expect(fromSheet).toEqual({
      electrode: 86539.45,
      wire: 10279,
      strip: 288,
      flux: 4500,
      nonferrous: 636,
      total: 102242.45,
    })
    expect(salesPlanCoverSummary(DEFAULT_SALES_PLAN_CATEGORIES)).toEqual(fromSheet)

    // 上传新销售计划后分组小表随销量变化
    const changed = CATEGORIES.map(([category, volume]) => ({
      category,
      volume: category === "普通" ? 30000 : category === "焊带" ? 400 : volume,
    }))
    expect(salesPlanCoverSummary(changed)).toEqual({
      electrode: 86539.45 + (30000 - 28838),
      wire: 10279,
      strip: 400,
      flux: 4500,
      nonferrous: 636,
      total: 102242.45 + (30000 - 28838) + (400 - 288),
    })
  })
})
