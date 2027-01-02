import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getRecentInvoiceSuppliers: vi.fn(),
  getSupplierAliasMap: vi.fn(),
  supplierFindMany: vi.fn(),
  parseReviewSheet: vi.fn(),
}))

vi.mock("@/lib/supplier-alias", () => ({
  getRecentInvoiceSuppliers: mocks.getRecentInvoiceSuppliers,
  getSupplierAliasMap: mocks.getSupplierAliasMap,
}))

vi.mock("@/lib/db", () => ({
  prisma: {
    supplier: { findMany: mocks.supplierFindMany },
  },
}))

vi.mock("./supplier-grade-match", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./supplier-grade-match")>()
  return {
    ...actual,
    parseReviewSheet: mocks.parseReviewSheet,
  }
})

import { buildGradeImport } from "./supplier-grade-service"

const row = (overrides: Record<string, unknown> = {}) => ({
  year: 2026,
  category: "金属材料",
  companyMaterial: "H08GX",
  subCategory: "",
  supplierMaterial: "H08GX",
  material: "H08GX",
  materialKey: "h08gx",
  supplierRaw: "宝山钢铁股份有限公司（宝钢）",
  supplierName: "宝山钢铁股份有限公司",
  originalGrade: "A",
  grade: "A" as const,
  totalScore: "95",
  note: "",
  ...overrides,
})

beforeEach(() => {
  for (const m of Object.values(mocks)) m.mockReset()
})

describe("buildGradeImport 别名抬头自动匹配", () => {
  it("评审表供方主体名命中已绑定的开票别名，且按别名发票材料判定等级", async () => {
    mocks.getRecentInvoiceSuppliers.mockResolvedValue([
      {
        name: "成都宝钢西部贸易有限公司",
        cents: 100000,
        docs: 2,
        materials: ["盘条H08GX"],
      },
    ])
    mocks.getSupplierAliasMap.mockResolvedValue(
      new Map([["成都宝钢西部贸易有限公司", "宝山钢铁股份有限公司"]])
    )
    mocks.supplierFindMany.mockResolvedValue([
      { id: 12, name: "宝山钢铁股份有限公司" },
    ])
    mocks.parseReviewSheet.mockReturnValue({ year: 2026, rows: [row()] })

    const { rows } = await buildGradeImport(Buffer.from("stub"))
    expect(rows[0]).toMatchObject({
      invoiceSupplier: "成都宝钢西部贸易有限公司",
      supplierId: 12,
      materialMatched: true,
      grade: "A",
    })
  })

  it("发票抬头与供方主体同名时，原名精确匹配优先于别名", async () => {
    mocks.getRecentInvoiceSuppliers.mockResolvedValue([
      { name: "甲公司", cents: 100, docs: 1, materials: ["H08GX"] },
      { name: "乙代理", cents: 200, docs: 1, materials: ["H04GX"] },
    ])
    mocks.getSupplierAliasMap.mockResolvedValue(
      new Map([["乙代理", "甲公司"], ["甲公司", "甲公司"]])
    )
    mocks.supplierFindMany.mockResolvedValue([{ id: 1, name: "甲公司" }])
    mocks.parseReviewSheet.mockReturnValue({
      year: 2026,
      rows: [row({ supplierRaw: "甲公司", supplierName: "甲公司" })],
    })

    const { rows } = await buildGradeImport(Buffer.from("stub"))
    expect(rows[0].invoiceSupplier).toBe("甲公司")
  })
})
