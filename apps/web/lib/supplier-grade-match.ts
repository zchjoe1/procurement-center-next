/**
 * 年度合格定点供方评审表 → 材料等级匹配规则。
 *
 * 口径（老板 2027-01-02 拍板）：
 * - 等级按「供方 × 具体材料」评定，不是供应商主体级；同一材料不同供方等级可不同。
 * - 供应商以发票抬头为准：评审表 F 列去括号归一后对齐 purchase_invoice.supplier。
 * - 材料取最细列 D→C→B；发票材料名做规范化精确匹配，仅剥离数字/单位等规格括号，
 *   保留「(药)」「(药B)」「(含药)」等语义括号（它们等级不同）。
 */
import * as XLSX from "xlsx"

import {
  candidateMaterialKeys,
  GRADE_SET,
  normalizeMaterialKey,
  normalizeSupplierName,
} from "./supplier-grade-normalize"

export {
  baseNorm,
  candidateMaterialKeys,
  GRADE_SET,
  normalizeInvoiceSupplier,
  normalizeMaterialKey,
  normalizeSupplierName,
} from "./supplier-grade-normalize"

export type ReviewRow = {
  year: number
  category: string
  companyMaterial: string
  subCategory: string
  supplierMaterial: string
  material: string
  materialKey: string
  supplierRaw: string
  supplierName: string
  originalGrade: string
  grade: "A" | "B" | "C"
  totalScore: string
  note: string
}

export type GradeMatchResult = {
  grade: "A" | "B" | "C"
  material: string
  companyMaterial: string
  year: number
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return ""
  return String(value).trim().replace(/\s+/g, " ")
}

/**
 * 读取 .xls / .xlsx 评审表并返回明细行。
 * 合并单元格按 !merges 展开填充；表头按关键词定位，兼容年度变化。
 */
export function parseReviewSheet(buf: Buffer): {
  year: number
  rows: ReviewRow[]
} {
  const wb = XLSX.read(buf, { type: "buffer", cellDates: false })
  const sheetName = wb.SheetNames.find((n) => {
    const s = wb.Sheets[n]
    if (!s) return false
    const rows = XLSX.utils.sheet_to_json<unknown[]>(s, { header: 1, defval: "" })
    return rows.slice(0, 8).some((r) => r.some((c) => cellText(c).includes("公司物资名称")))
  })
  if (!sheetName) throw new Error("表格中未找到「公司物资名称」表头")
  const sheet = wb.Sheets[sheetName]
  if (!sheet) throw new Error("评审表为空")

  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    blankrows: true,
  })
  // 展开合并单元格（左上角值向下/向右填充）。
  for (const m of sheet["!merges"] ?? []) {
    const top = grid[m.s.r]?.[m.s.c]
    const val = cellText(top)
    if (!val) continue
    for (let r = m.s.r; r <= m.e.r; r++) {
      if (!grid[r]) grid[r] = []
      for (let c = m.s.c; c <= m.e.c; c++) grid[r][c] = val
    }
  }

  const headRow = grid.findIndex((r) =>
    r.some((c) => cellText(c).includes("公司物资名称"))
  )
  if (headRow < 0) throw new Error("表格中未找到「公司物资名称」表头")
  // 三级表头可能跨 3 行：收集表头区间内所有单元格用于定位列。
  const headerLines = grid.slice(Math.max(0, headRow - 2), headRow + 3)
  const findCol = (keyword: string, fallback: number): number => {
    for (const line of headerLines) {
      const idx = line.findIndex((c) => cellText(c).includes(keyword))
      if (idx >= 0) return idx
    }
    return fallback
  }
  const colCategory = findCol("物资类别", 0)
  const colCompany = findCol("公司物资名称", 1)
  const colSub = findCol("分类别", 2)
  const colSupplierMat = findCol("供方物资名称", 3)
  const colSupplier = findCol("供方名称或产地", 5)
  const colScore = findCol("综合得分", 25)
  const colOriginal = findCol("原等级", 26)
  const colGrade = findCol("评定等级", 27)
  const colNote = findCol("备注", 28)

  const titleText = grid
    .slice(0, Math.max(1, headRow))
    .flat()
    .map(cellText)
    .join(" ")
  const yearMatch = titleText.match(/(20\d{2})\s*年.*(?:合格定点|定点供方|复审)/)
  const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear()

  const dataStart = headRow + 3
  const rows: ReviewRow[] = []
  for (let r = dataStart; r < grid.length; r++) {
    const line = grid[r]
    if (!line) continue
    const grade = cellText(line[colGrade]).toUpperCase()
    if (!GRADE_SET.has(grade)) continue
    const supplierRaw = cellText(line[colSupplier])
    const companyMaterial = cellText(line[colCompany])
    if (!supplierRaw || !companyMaterial) continue
    const category = cellText(line[colCategory])
    const subCategory = cellText(line[colSub])
    const supplierMaterial = cellText(line[colSupplierMat])
    const material = supplierMaterial || subCategory || companyMaterial
    rows.push({
      year,
      category,
      companyMaterial,
      subCategory,
      supplierMaterial,
      material,
      materialKey: normalizeMaterialKey(material),
      supplierRaw,
      supplierName: normalizeSupplierName(supplierRaw),
      originalGrade: cellText(line[colOriginal]).toUpperCase(),
      grade: grade as "A" | "B" | "C",
      totalScore: cellText(line[colScore]),
      note: cellText(line[colNote]),
    })
  }
  if (rows.length === 0) throw new Error("未解析到有效评审明细（需包含评定等级 A/B/C）")
  return { year, rows }
}

/**
 * 按「发票抬头（供方）× 具体材料」查唯一等级。
 * 同一发票材料名可能命中多条（不同供方）；调用方须传 supplierId 限定到当前供应商。
 */
export function gradeForSupplierMaterial(
  supplierId: number,
  materialName: string,
  entries: {
    supplierId: number | null
    materialKey: string
    grade: string
    companyMaterial: string
    year: number
  }[]
): GradeMatchResult | null {
  const keys = candidateMaterialKeys(materialName)
  for (const key of keys) {
    const hit = entries.find(
      (e) => e.supplierId === supplierId && e.materialKey === key
    )
    if (hit && GRADE_SET.has(hit.grade.toUpperCase())) {
      return {
        grade: hit.grade.toUpperCase() as "A" | "B" | "C",
        material: materialName,
        companyMaterial: hit.companyMaterial,
        year: hit.year,
      }
    }
  }
  return null
}
