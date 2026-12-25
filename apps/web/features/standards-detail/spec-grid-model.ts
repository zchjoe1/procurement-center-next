import type { SpecRow, SpecTable } from "./data"

/**
 * Pure row/column model for the read-only standards matrices. The page keeps
 * its parsed SpecTable untouched; the grid only adds stable row ids and maps
 * each specification column to one value slot.
 */

export const SPEC_COL_MIN_PX = 108
export const SPEC_GRADE_COL_PX = 160

export type SpecGridRow = SpecRow & { id: string }

export type SpecValueColumn = {
  id: string
  title: string
  index: number
  width: number
}

/** Only tables with at least one named grade spend a column on 牌号. */
export function hasGradeColumn(table: SpecTable): boolean {
  return table.rows.some((row) => row.grade.trim() !== "")
}

/** Stable row ids keep row identity; the parsed values are never mutated. */
export function toSpecGridRows(table: SpecTable): SpecGridRow[] {
  return table.rows.map((row, index) => ({
    id: `row-${index}`,
    grade: row.grade,
    values: [...row.values],
  }))
}

/** One grid column per specification column, in parser order. */
export function specValueColumns(table: SpecTable): SpecValueColumn[] {
  return table.columns.map((title, index) => ({
    id: `value-${index}`,
    title,
    index,
    width: SPEC_COL_MIN_PX,
  }))
}

/** Cell text keeps the old table's "—" for missing/empty readings. */
export function specCellText(row: SpecGridRow, columnIndex: number): string {
  return row.values[columnIndex] || "—"
}

/** Width needed to show every column at its minimum; the scroll area scrolls. */
export function specGridMinWidth(table: SpecTable): number {
  const grade = hasGradeColumn(table) ? SPEC_GRADE_COL_PX : 0
  return grade + table.columns.length * SPEC_COL_MIN_PX
}

/** 牌号括号后缀视作同一材料的变体（如「大理石(粗)」「大理石(L)」）。 */
export function splitVariantGrade(
  grade: string
): { base: string; variant: string | null } {
  const m = /^([^（(]+)[（(]([^）)]+)[）)]\s*$/.exec(grade.trim())
  return m ? { base: m[1].trim(), variant: m[2].trim() } : { base: grade.trim(), variant: null }
}

export type SpecVariantModel = {
  /** 行号 → 变体后缀；仅带括号后缀的牌号有值。 */
  variants: Map<number, string>
  /** 与基础牌号不同的单元格键 `${rowIndex}:${columnIndex}`。 */
  diffCells: Set<string>
  /** 基础牌号名，用于 title 提示；无基准时为空。 */
  baseGrade: string
}

/**
 * 只对「牌号基础名 == 该标准材料名」的括号后缀变体生效：
 * 如大理石 / 大理石(粗) / 大理石(L)；盘条、不锈钢的钢号括号后缀（H08A(Y) 等）
 * 属独立钢号而非同材料变体，不参与徽标与差异比较。
 */
export function specVariantModel(
  rows: SpecGridRow[],
  valueColumns: SpecValueColumn[],
  anchor = ""
): SpecVariantModel {
  const variants = new Map<number, string>()
  const diffCells = new Set<string>()
  const key = anchor.trim()
  if (!key) return { variants, diffCells, baseGrade: "" }

  const parsed = rows.map((row) => splitVariantGrade(row.grade))
  const baseIndex = parsed.findIndex(
    (p) => !p.variant && p.base === key
  )
  if (baseIndex < 0) return { variants, diffCells, baseGrade: "" }

  parsed.forEach((p, i) => {
    if (p.variant && p.base === key) variants.set(i, p.variant)
  })
  for (const rowIndex of variants.keys()) {
    for (const column of valueColumns) {
      const a = specCellText(rows[rowIndex], column.index)
      const b = specCellText(rows[baseIndex], column.index)
      if (a !== b) diffCells.add(`${rowIndex}:${column.index}`)
    }
  }

  return { variants, diffCells, baseGrade: key }
}
