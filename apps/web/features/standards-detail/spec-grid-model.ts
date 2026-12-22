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
