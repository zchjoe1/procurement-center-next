import {
  type DataGridColumnCellEdit,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { type ColumnDef } from "@tanstack/react-table"

import {
  BasisCell,
  ExpandCell,
  formatValue,
  LabelCell,
  MonthlyCell,
  RowActionsCell,
  YearCell,
  YearHeader,
} from "./cells"
import { lineName, monthlyCell } from "./form-schemas"
import { isListTarget, type GridRow } from "./rows"

type ProFormaColumnDef = ColumnDef<DataGridFeatures, GridRow>

/** Row height and the square utility columns share one size. */
export const ROW_SIZE = 28

/** Percent inputs edit as plain points: 3.5, never 0.035. */
const editText = (value: number, row: GridRow) =>
  row.monthlyUnit === "percent"
    ? String(Number((value * 100).toFixed(2)))
    : String(Math.round(value))

/**
 * What a typed cell must read as, by its column and row: the line form's own
 * rules (form-schemas.ts). A typed, pasted or filled value that fails them is
 * refused, and the view says why.
 */
export function cellSchema(columnId: string, row: GridRow) {
  if (columnId === "label") return lineName
  if (columnId === "monthly") return monthlyCell(row)
  return null
}

/** The cell's value from typed text, or undefined: the grid's refusal. */
const parseCell =
  (columnId: string) =>
  (raw: string, row: GridRow): unknown => {
    const result = cellSchema(columnId, row)?.safeParse(raw)
    return result?.success ? result.data : undefined
  }

/** Only the Monthly column takes writes, and only on input rows. A zero
 *  opens blank, so a blank commit reads as zero, not a refusal; cash and
 *  return lines are signed, a negative amount spending. */
const MONTHLY_EDIT: DataGridColumnCellEdit<GridRow> = {
  control: "text",
  editable: (row) => Boolean(row.input),
  clearValue: 0,
  parse: parseCell("monthly"),
  format: (value, row) =>
    typeof value === "number" ? editText(value, row) : "",
}

/** List lines rename in place; rent, vacancy and totals keep their names. */
const LABEL_EDIT: DataGridColumnCellEdit<GridRow> = {
  control: "text",
  editable: (row) => isListTarget(row.input),
  parse: parseCell("label"),
}

/** The focused year's band, the spreadsheet's highlighted column. */
const FOCUSED = "bg-primary/5"

/** Utility columns read as the grid's gutter: grey, padless, square. */
const GUTTER = "bg-muted! px-0"

/** Vertical grid lines, one step darker than the row rules. */
export const GRID_LINE = "border-foreground/15"

const yearColumn = (year: number, focused: boolean): ProFormaColumnDef => ({
  id: `year-${year}`,
  accessorFn: (row) => row.years[year] ?? null,
  header: () => <YearHeader year={year} />,
  cell: ({ row }) => <YearCell row={row} year={year} />,
  size: 70,
  enableSorting: false,
  enableResizing: false,
  meta: {
    headerTitle: `Year ${year + 1}`,
    // Year columns carry the vertical grid lines, from Year 1 on.
    headerClassName: `relative border-s ${GRID_LINE}`,
    cellClassName: focused
      ? `border-s ${GRID_LINE} text-end ${FOCUSED}`
      : `border-s ${GRID_LINE} text-end`,
    // Derived figures copy as text but never take a write.
    cellEdit: {
      editable: false,
      format: (value, row) =>
        typeof value === "number" ? formatValue(value, row.unit) : "",
    },
  },
})

/** Chevron and Label (with Basis and Monthly on wide screens) pin start. */
export function createColumns(
  horizon: number,
  focusYear: number | null
): ProFormaColumnDef[] {
  return [
    {
      id: "expand",
      header: () => <span className="sr-only">Expand</span>,
      cell: ({ row }) => <ExpandCell row={row} />,
      size: ROW_SIZE,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      enableCellSelection: false,
      meta: {
        headerTitle: "Expand",
        headerClassName: `border-e px-0 ${GRID_LINE}`,
        cellClassName: `${GUTTER} border-e ${GRID_LINE}`,
      },
    },
    {
      id: "label",
      accessorFn: (row) => row.label,
      header: () => <span className="sr-only">Line item</span>,
      cell: ({ row }) => <LabelCell row={row} />,
      // The fill column: it takes the width left over, so the grid never
      // scrolls sideways at the default horizon.
      size: 120,
      minSize: 120,
      enableSorting: false,
      enableHiding: false,
      // autoSize only arms a resizable column; a drag on its edge also works.
      enableResizing: true,
      meta: { headerTitle: "Line Item", cellEdit: LABEL_EDIT, autoSize: true },
    },
    {
      id: "basis",
      accessorFn: (row) => row.basis ?? "",
      header: "Basis",
      cell: ({ row }) => <BasisCell row={row} />,
      size: 100,
      enableSorting: false,
      enableResizing: false,
      // The basis Select opens on the first click, outside the cell range.
      enableCellSelection: false,
      meta: { headerTitle: "Basis" },
    },
    {
      id: "monthly",
      accessorFn: (row) => row.monthly,
      header: "Monthly",
      cell: ({ row }) => <MonthlyCell row={row} />,
      size: 84,
      enableSorting: false,
      enableResizing: false,
      meta: {
        headerTitle: "Monthly",
        headerClassName: "text-end",
        cellClassName: "text-end",
        cellEdit: MONTHLY_EDIT,
      },
    },
    ...Array.from({ length: horizon }, (_, year) =>
      yearColumn(year, year === focusYear)
    ),
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => <RowActionsCell row={row} />,
      // Square, as Expand is: the grid has no vertical bar to leave room for.
      size: ROW_SIZE,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      enableCellSelection: false,
      meta: {
        headerTitle: "Actions",
        headerClassName: "px-0",
        cellClassName: GUTTER,
      },
    },
  ]
}

export const PINNED_START_DESKTOP = ["expand", "label", "basis", "monthly"]
export const PINNED_START_PHONE = ["expand", "label"]
export const PINNED_END = ["actions"]
