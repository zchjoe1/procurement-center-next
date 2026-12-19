import type { SectionId } from "./data"
import type {
  AnyFigures,
  LineFigures,
  MarginFigures,
  SectionFigures,
  Statement,
} from "./model"

export type RowLevel = "section" | "line" | "margin" | "filler"

export interface GridRow {
  id: string
  level: RowLevel
  label: string
  /** The section a section or line row belongs to. */
  section?: SectionId
  figures?: AnyFigures
  subRows?: GridRow[]
}

const FILLER_ROW_ID = "filler"

export const sectionRowId = (id: SectionId) => `sec-${id}`
export const marginRowId = (id: string) => `mgn-${id}`

/** The row a chart focus names: a section, a margin or a line. */
export type FocusId = string

export const DEFAULT_FOCUS: FocusId = sectionRowId("revenue")

/** Which lines a search or filter leaves; null keeps all. */
export interface RowScope {
  lines: Set<string>
  /** Sections whose own name matched; they keep every line. */
  sections: Set<SectionId>
}

const lineRow = (item: LineFigures): GridRow => ({
  id: item.line.id,
  level: "line",
  label: item.line.label,
  section: item.line.section,
  figures: item,
})

function sectionRow(item: SectionFigures, scope: RowScope | null) {
  const hit = scope?.sections.has(item.section.id) ?? true
  const members = item.lines.filter(
    (line) => hit || (scope?.lines.has(line.line.id) ?? true)
  )
  // While narrowed, a section with nothing left steps out of view.
  if (scope && !hit && members.length === 0) return null
  return {
    id: sectionRowId(item.section.id),
    level: "section",
    label: item.section.label,
    section: item.section.id,
    figures: item,
    subRows: members.map(lineRow),
  } satisfies GridRow
}

const marginRow = (item: MarginFigures): GridRow => ({
  id: marginRowId(item.margin.id),
  level: "margin",
  label: item.margin.label,
  figures: item,
})

export function buildRows(
  statement: Statement,
  scope: RowScope | null
): GridRow[] {
  // No lines at all: the grid shows its empty state, not bare sections.
  if (statement.lines.length === 0) return []
  const rows: GridRow[] = []
  for (const section of statement.sections) {
    const row = sectionRow(section, scope)
    if (row) rows.push(row)
    // Margins sum every line, so a narrowed view leaves them out.
    if (scope) continue
    const margin = statement.margins.find(
      (item) => item.margin.after === section.section.id
    )
    if (margin && margin.margin.id !== "operating") rows.push(marginRow(margin))
  }
  if (rows.length === 0) return rows
  // Blank to the floor, so the operating profit sits at the grid's bottom edge.
  rows.push({ id: FILLER_ROW_ID, level: "filler", label: "" })
  return rows
}

/** The figures a focus id names, wherever it sits in the statement. */
export function figuresOfFocus(
  statement: Statement,
  focus: FocusId
): AnyFigures | null {
  if (focus.startsWith("sec-")) {
    const id = focus.slice(4) as SectionId
    return statement.sectionById.get(id) ?? null
  }
  if (focus.startsWith("mgn-")) {
    return (
      statement.margins.find((item) => marginRowId(item.margin.id) === focus) ??
      null
    )
  }
  return statement.lineById.get(focus) ?? null
}
