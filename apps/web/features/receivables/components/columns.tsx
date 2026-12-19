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
  BalanceCell,
  CustomerCell,
  ExpectedCell,
  GroupLabelCell,
  GroupNoteCell,
  GroupSumCell,
  GroupToggleCell,
  NextStepCell,
  OwnerCell,
  StatusCell,
} from "./invoice-cells"
import { type GridRow } from "./invoice-groups"
import { TimelineCell, TimelineHeader } from "./timeline"

type GridColumn = ColumnDef<DataGridFeatures, GridRow>
type HeaderColumn = Column<DataGridFeatures, GridRow, unknown>

// The columns sum to 1,100px: the home preview's 1,094, and 6 more for the
// contact's open-invoice badge at the standard 12px (it was 10px). The
// timeline takes any width beyond that. Dense cells (8px sides) are what
// make them fit.
const COLUMN_SIZES = {
  /** Frame inset 16, box 16, the same 16 after it, and the 1px line. */
  select: 49,
  /** "Mosaic Interiors Ltd" beside its 32px mark, "Sana Qureshi" and its
   *  12px "4 open" badge under it. */
  customer: 216,
  /** "CA$3,700" over "≈ $2,701". */
  balance: 96,
  /** "Due Aug 25" and "INV-1032" under the badge. */
  status: 156,
  /** Three months of bar, their names and the outlook mark. */
  timeline: 128,
  /** "Nov 19" over "Likely late"; "Nothing owed" and a last year's day,
   *  "Aug 27, 2025". */
  expected: 104,
  /** "Hand to Collections" as a button, 175px. */
  next: 191,
  /** Face, "Daniel Ortiz" over "Account Manager", and the frame inset
   *  after it. */
  owner: 160,
}

/** Figures end on the cell padding, under their end-aligned title. */
const END_CELL = "text-end"

/** A number column's title ends where its figures end. */
function EndTitle({ column }: { column: HeaderColumn }) {
  return (
    <div className="-me-2 flex min-w-0 flex-1 justify-end">
      <DataGridColumnHeader column={column} />
    </div>
  )
}

const bar = (width: string, end = false) => (
  <Skeleton className={cn("h-3", width, end && "ms-auto")} />
)

const SKELETON = {
  select: <Skeleton className="size-4" />,
  customer: (
    <div className="flex items-center gap-3">
      <Skeleton className="size-8 shrink-0" />
      <div className="flex flex-col gap-1.5">
        {bar("w-28")}
        {bar("w-20")}
      </div>
    </div>
  ),
  money: (
    <div className="flex flex-col items-end gap-1.5">
      {bar("w-16")}
      {bar("w-12")}
    </div>
  ),
  status: (
    <div className="flex flex-col gap-1.5">
      <Skeleton className="h-5 w-20" />
      {bar("w-28")}
    </div>
  ),
  timeline: (
    <div className="flex flex-col gap-1.5">
      <Skeleton className="h-2 w-full rounded-full" />
      {bar("w-2/3")}
    </div>
  ),
  expected: (
    <div className="flex flex-col gap-1.5">
      {bar("w-12")}
      <Skeleton className="h-5 w-16" />
    </div>
  ),
  step: <Skeleton className="h-8 w-32" />,
  owner: (
    <div className="flex items-center gap-2">
      <Skeleton className="size-8 shrink-0 rounded-full" />
      <div className="flex flex-col gap-1.5">
        {bar("w-20")}
        {bar("w-16")}
      </div>
    </div>
  ),
}

const header = (title: string) =>
  function Header({ column }: { column: HeaderColumn }) {
    return <DataGridColumnHeader column={column} title={title} />
  }

// Module scope: the timeline reads its zoom from context, not from here.
// Group rows fill the select gutter, Customer, Balance and Status only.
export const COLUMNS: GridColumn[] = [
  {
    id: "select",
    enableCellSelection: false,
    header: () => <DataGridTableRowSelectAll />,
    cell: ({ row }) =>
      row.original.kind === "group" ? (
        <GroupToggleCell
          group={row.original.group}
          expanded={row.getIsExpanded()}
          onToggle={row.getToggleExpandedHandler()}
        />
      ) : (
        <DataGridTableRowSelect row={row} />
      ),
    size: COLUMN_SIZES.select,
    meta: { skeleton: SKELETON.select },
  },
  {
    id: "customer",
    header: header("材料名称"),
    cell: ({ row }) =>
      row.original.kind === "group" ? (
        <GroupLabelCell group={row.original.group} />
      ) : (
        <CustomerCell invoice={row.original.invoice} />
      ),
    size: COLUMN_SIZES.customer,
    meta: { headerTitle: "材料名称", skeleton: SKELETON.customer },
  },
  {
    id: "balance",
    header: ({ column }) => <EndTitle column={column} />,
    cell: ({ row }) =>
      row.original.kind === "group" ? (
        <GroupSumCell group={row.original.group} />
      ) : (
        <BalanceCell invoice={row.original.invoice} />
      ),
    size: COLUMN_SIZES.balance,
    meta: {
      headerTitle: "现存量/安全库存",
      headerClassName: END_CELL,
      cellClassName: END_CELL,
      skeleton: SKELETON.money,
    },
  },
  {
    id: "status",
    header: header("缺口/经济批量"),
    cell: ({ row }) =>
      row.original.kind === "group" ? (
        <GroupNoteCell group={row.original.group} />
      ) : (
        <StatusCell invoice={row.original.invoice} />
      ),
    size: COLUMN_SIZES.status,
    meta: { headerTitle: "缺口/经济批量", skeleton: SKELETON.status },
  },
  {
    id: "timeline",
    header: ({ column }) => <TimelineHeader column={column} />,
    cell: ({ row }) =>
      row.original.kind === "group" ? null : (
        <TimelineCell invoice={row.original.invoice} />
      ),
    minSize: COLUMN_SIZES.timeline,
    size: COLUMN_SIZES.timeline,
    meta: {
      headerTitle: "到货待检",
      autoSize: true,
      skeleton: SKELETON.timeline,
    },
  },
  {
    id: "expected",
    header: header("出库数量"),
    cell: ({ row }) =>
      row.original.kind === "group" ? null : (
        <ExpectedCell invoice={row.original.invoice} />
      ),
    size: COLUMN_SIZES.expected,
    meta: { headerTitle: "出库数量", skeleton: SKELETON.expected },
  },
  {
    id: "next",
    header: header("批号"),
    cell: ({ row }) =>
      row.original.kind === "group" ? null : (
        <NextStepCell invoice={row.original.invoice} />
      ),
    size: COLUMN_SIZES.next,
    meta: { headerTitle: "批号", skeleton: SKELETON.step },
  },
  {
    id: "owner",
    header: header("状态"),
    cell: ({ row }) =>
      row.original.kind === "group" ? null : (
        <OwnerCell invoice={row.original.invoice} />
      ),
    size: COLUMN_SIZES.owner,
    meta: { headerTitle: "状态", skeleton: SKELETON.owner },
  },
]
