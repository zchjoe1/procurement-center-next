import { useMemo } from "react"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import {
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
} from "@/components/reui/data-grid/data-grid-table"
import { type Column, type ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"

import { Skeleton } from "@/components/ui/skeleton"

import {
  ActionsCell,
  BasisCell,
  LineCell,
  MoneyCell,
  OverUnderCell,
  ScheduleCell,
  ScheduleHeader,
  SpentCell,
  spentShareOf,
} from "./budget-cells"
import { type GridRow } from "./budget-rows"
import { ForecastCell } from "./forecast-popover"

type BudgetColumn = ColumnDef<DataGridFeatures, GridRow>

// Widths hold the widest figure with the comfortable inset either side;
// the footer's six-figure totals set Budget, Actual and Forecast.
export const COLUMN_SIZES = {
  /** Frame inset 16, box 16, the same 16 after it, and the 1px line. */
  select: 49,
  /** "Accessibility audit" beside the chevron and its mark. */
  line: 224,
  /** "6 mo × $450 + $1,500" whole, with the inset either side. */
  basis: 168,
  /** The schedule takes whatever the figures leave, down to 160. */
  schedule: 160,
  budget: 96,
  actual: 96,
  /** The "Spent" title and its sort glyph; the badge fits well inside. */
  spent: 88,
  /** The "Forecast" title and its sort glyph. */
  forecast: 104,
  /** "+12 h" beside "−$1,800". */
  overUnder: 128,
  /** 8 + the 28px menu button + 8 and the 1px line. */
  actions: 45,
}

/** Figures and their headers share the end spine. */
const END = "text-end"

const bar = (width: string, end = false) => (
  <Skeleton className={cn("h-3", width, end && "ms-auto")} />
)

const SKELETON = {
  select: <Skeleton className="size-4" />,
  line: (
    <div className="flex items-center gap-2">
      <span className="size-6 shrink-0" />
      <Skeleton className="size-6 shrink-0 rounded-full" />
      {bar("w-32")}
    </div>
  ),
  basis: bar("w-24"),
  schedule: <Skeleton className="h-2 w-2/3 rounded-full" />,
  money: bar("w-14", true),
  figure: bar("w-14"),
  actions: <Skeleton className="mx-auto size-7" />,
}

type HeaderColumn = Column<DataGridFeatures, GridRow, unknown>

/** The stock sort header, sort only (no pin menu), its glyph ending on the
 *  figures' spine. */
function EndTitle({ column }: { column: HeaderColumn }) {
  const sortOnly = useMemo<HeaderColumn>(
    () => Object.assign(Object.create(column), { getCanPin: () => false }),
    [column]
  )
  return (
    <div className="-me-2 flex min-w-0 flex-1 justify-end">
      <DataGridColumnHeader column={sortOnly} />
    </div>
  )
}

/** The stock sort header, sort only, its title on the values' start edge. */
function StartTitle({ column }: { column: HeaderColumn }) {
  const sortOnly = useMemo<HeaderColumn>(
    () => Object.assign(Object.create(column), { getCanPin: () => false }),
    [column]
  )
  return (
    <div className="-ms-px flex min-w-0 flex-1">
      <DataGridColumnHeader column={sortOnly} />
    </div>
  )
}

/** A money column that sorts; it never resizes, so the schedule takes the
 *  slack. Given an end class it keeps the end spine, else reads from the start. */
const money = (
  id: "budget" | "actual" | "spent" | "forecast" | "overUnder",
  title: string,
  value: (row: GridRow) => number,
  cell: BudgetColumn["cell"],
  endClassName?: string
): BudgetColumn => ({
  id,
  accessorFn: value,
  header: ({ column }) =>
    endClassName ? (
      <EndTitle column={column} />
    ) : (
      <StartTitle column={column} />
    ),
  cell,
  sortDescFirst: false,
  enableResizing: false,
  // Budget and the balance carry the grid; the rest can go.
  enableHiding: id !== "budget" && id !== "overUnder",
  size: COLUMN_SIZES[id],
  meta: {
    headerTitle: title,
    headerClassName: endClassName ? END : undefined,
    cellClassName: endClassName,
    skeleton: endClassName ? SKELETON.money : SKELETON.figure,
  },
})

export const COLUMNS: BudgetColumn[] = [
  {
    id: "select",
    enableCellSelection: false,
    header: () => <DataGridTableRowSelectAll />,
    cell: ({ row }) => <DataGridTableRowSelect row={row} />,
    enableSorting: false,
    enableResizing: false,
    enableHiding: false,
    size: COLUMN_SIZES.select,
    meta: { skeleton: SKELETON.select },
  },
  {
    accessorFn: (row) => row.label,
    id: "line",
    header: "物料名称",
    cell: ({ row }) => <LineCell row={row} />,
    enableSorting: false,
    enableResizing: false,
    enableHiding: false,
    size: COLUMN_SIZES.line,
    meta: {
      headerTitle: "物料名称",
      skeleton: SKELETON.line,
    },
  },
  {
    id: "basis",
    header: "规格",
    cell: ({ row }) => <BasisCell row={row.original} />,
    enableSorting: false,
    enableResizing: false,
    size: COLUMN_SIZES.basis,
    meta: { headerTitle: "规格", skeleton: SKELETON.basis },
  },
  {
    id: "schedule",
    header: () => <ScheduleHeader />,
    cell: ({ row }) => <ScheduleCell row={row.original} />,
    enableSorting: false,
    minSize: COLUMN_SIZES.schedule,
    size: COLUMN_SIZES.schedule,
    meta: {
      // 库存页该列改显 6 档状态；ReUI 原版是月度排期条，版型不动。
      headerTitle: "月度分布 / 状态",
      autoSize: true,
      skeleton: SKELETON.schedule,
    },
  },
  money(
    "budget",
    "安全库存",
    (row) => row.figures.budget,
    ({ row }) => (
      <MoneyCell row={row.original} value={row.original.figures.budget} />
    )
  ),
  money(
    "actual",
    "现存量",
    (row) => row.figures.actual,
    ({ row }) => (
      <MoneyCell row={row.original} value={row.original.figures.actual} />
    )
  ),
  money(
    "spent",
    "覆盖率",
    (row) => spentShareOf(row.figures),
    ({ row }) => <SpentCell row={row.original} />
  ),
  money(
    "forecast",
    "预计到货",
    (row) => row.figures.forecast,
    ({ row }) => <ForecastCell row={row.original} />
  ),
  money(
    "overUnder",
    "缺口",
    (row) => row.overUnder,
    ({ row }) => <OverUnderCell row={row.original} />,
    // The tone fills the cell edge to edge under its line.
    cn(END, "relative")
  ),
  {
    id: "actions",
    header: () => <span className="sr-only">操作</span>,
    cell: ({ row }) => <ActionsCell row={row.original} />,
    enableSorting: false,
    enableResizing: false,
    enableHiding: false,
    size: COLUMN_SIZES.actions,
    meta: { cellClassName: "px-2", skeleton: SKELETON.actions },
  },
]
