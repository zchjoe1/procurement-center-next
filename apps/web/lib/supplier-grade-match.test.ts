import * as XLSX from "xlsx"
import { describe, expect, it } from "vitest"

import {
  candidateMaterialKeys,
  gradeForSupplierMaterial,
  normalizeMaterialKey,
  normalizeSupplierName,
  parseReviewSheet,
} from "./supplier-grade-match"

function makeReviewXlsx(): Buffer {
  const aoa: unknown[][] = [
    ["四川大西洋焊接材料股份有限公司 2026年合格定点供方年度复审（年终考评）表"],
    [],
    ["物资类别", "公司物资名称", "分类别", "供方物资名称", "序号", "供方名称或产地", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "综合得分", "原等级", "评定等级", "备注"],
    [],
    [],
    ["铁合金", "钼铁（药B）", "", "", 1, "锦州特冶新材料有限公司", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "88", "B", "B", ""],
    ["铁合金", "钼铁（药B）", "", "", 2, "启东市金宙焊接材料有限公司（启东）", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "75", "C", "C", ""],
    ["铁合金", "75硅铁", "", "", 3, "锦州特冶新材料有限公司", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "90", "A", "A", ""],
    ["铁合金", "75硅铁（药）", "", "", 4, "锦州特冶新材料有限公司", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "80", "B", "B", ""],
  ]
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 27 } },
    { s: { r: 5, c: 0 }, e: { r: 8, c: 0 } },
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, "000001")
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer
}

describe("supplier-grade-match", () => {
  it("保留语义括号、剥离规格括号", () => {
    expect(normalizeMaterialKey("75硅铁（药）")).toBe("75硅铁(药)")
    expect(candidateMaterialKeys("75硅铁（药）")).toEqual(["75硅铁(药)"])
    expect(candidateMaterialKeys("天然金红石(95%)")).toEqual([
      "天然金红石(95%)",
      "天然金红石",
    ])
    expect(candidateMaterialKeys("塑料盒(1KG)")).toEqual([
      "塑料盒(1kg)",
      "塑料盒",
    ])
  })

  it("供方名归一去括号简称与产地", () => {
    expect(normalizeSupplierName("山西太钢不锈钢精密带钢有限公司（太钢）")).toBe(
      "山西太钢不锈钢精密带钢有限公司"
    )
    expect(normalizeSupplierName("临湘市中成矿业有限公司(岳阳）")).toBe(
      "临湘市中成矿业有限公司"
    )
    expect(normalizeSupplierName("锦州特冶新材料有限公司")).toBe(
      "锦州特冶新材料有限公司"
    )
  })

  it("解析评审表并按供方×材料取唯一等级", () => {
    const parsed = parseReviewSheet(makeReviewXlsx())
    expect(parsed.year).toBe(2026)
    expect(parsed.rows).toHaveLength(4)
    expect(parsed.rows[0].supplierName).toBe("锦州特冶新材料有限公司")
    expect(parsed.rows[0].grade).toBe("B")

    const entries = parsed.rows.map((r) => ({
      supplierId: r.supplierName.includes("锦州特冶") ? 62 : 83,
      materialKey: r.materialKey,
      grade: r.grade,
      companyMaterial: r.companyMaterial,
      year: r.year,
    }))
    expect(gradeForSupplierMaterial(62, "钼铁(药B)", entries)?.grade).toBe("B")
    expect(gradeForSupplierMaterial(83, "钼铁（药B）", entries)?.grade).toBe("C")
    expect(gradeForSupplierMaterial(62, "75硅铁（药）", entries)?.grade).toBe("B")
    expect(gradeForSupplierMaterial(62, "天然金红石(95%)", entries)).toBeNull()
  })

  it("发票盘条前缀命中评审表裸牌号，且按供方限定等级", () => {
    expect(candidateMaterialKeys("盘条H08GX")).toEqual([
      "盘条h08gx",
      "h08gx",
    ])
    const entries = [
      {
        supplierId: 12,
        materialKey: "h08gx",
        grade: "A",
        companyMaterial: "H08GX",
        year: 2026,
      },
      {
        supplierId: 99,
        materialKey: "h08gx",
        grade: "C",
        companyMaterial: "H08GX",
        year: 2026,
      },
    ]
    expect(gradeForSupplierMaterial(12, "盘条H08GX", entries)?.grade).toBe("A")
    expect(gradeForSupplierMaterial(99, "盘条H08GX", entries)?.grade).toBe("C")
    expect(gradeForSupplierMaterial(12, "盘条H04GX", entries)).toBeNull()
  })
})
