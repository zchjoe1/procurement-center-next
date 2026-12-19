// Header and cell templates read row and column instances during the grid's
// render, which React Compiler cannot see.
"use no memo"

import { type ReactNode } from "react"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import {
  DataGridTableRowExpand,
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
} from "@/components/reui/data-grid/data-grid-table"
import {
  type Column,
  type ColumnDef,
  type ColumnOrderState,
  type ColumnVisibilityState,
  type Row,
} from "@tanstack/react-table"
import { cn } from "cn"

import { PRIOR_FY_LABEL, REGION_LABEL } from "./data"
import {
  ClearFiltersButton,
  FormatFilter,
  HeaderStack,
  ManagerFilter,
  RangeFilter,
  RegionFilter,
  StatusFilter,
  StoreNameFilter,
} from "./filter-row"
import {
  ActionsCell,
  ChangeCell,
  MarginCell,
  NodeFace,
  ProfitHeatCell,
  RankCell,
  SalesPlanCell,
  StoreCell,
  YoyCell,
  type ChangeSide,
} from "./store-cells"
import { formatArea, formatWholeCurrency, openedMonthOf } from "./store-metrics"
import { isNodeRow, type GridRow } from "./store-query"
import { ManagerFace, StatusFace } from "./value-faces"

/** Cells that paint their own fill run edge to edge on a relative cell. */
const FILL_CELL = "relative p-0"

/** The zero axis is the loss cell's own border, drawn with column lines on or
 *  off; with them on it is the same single border. */
export const AXIS_CELL = "border-e"

/** vs FY25 is two leaves: the owner heads, sorts and filters the loss half,
 *  the covered gain half shows, hides and moves with it. */
const VS_PAIR = { owner: "change", covered: "changeGain" } as const

type HeaderColumn = Column<DataGridFeatures, GridRow, unknown>

/** Per depth level, in px; a step on the 4px scale that keeps five levels
 *  inside the Store column at the home panel's width. */
const TREE_INDENT = 16

/** Four indents, the toggle's width and the longest demo name with a badge. */
const TREE_STORE_WIDTH = 320

/** The tree spine: the depth indent, then the toggle, or on a store a spacer
 *  the toggle's width, so a place and a store at one depth share a label line. */
function TreeLabel({
  row,
  children,
}: {
  row: Row<DataGridFeatures, GridRow>
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <span className="flex shrink-0 items-center">
        <DataGridTableRowExpand row={row} indent={TREE_INDENT} />
        {row.getCanExpand() ? null : (
          <span aria-hidden="true" className="w-(--tree-leaf-pad) shrink-0" />
        )}
      </span>
      {children}
    </div>
  )
}

/** Global's level hint counts its markets, read off its children. */
function NodeLabel({ row }: { row: Row<DataGridFeatures, GridRow> }) {
  const node = row.original
  if (!isNodeRow(node)) return null
  return (
    <TreeLabel row={row}>
      <NodeFace
        node={node}
        markets={node.level === "global" ? node.subRows.length : 0}
      />
    </TreeLabel>
  )
}

/** A vs half for a store or a place: a place's rows sum, so they read strong. */
function VsCell({ row, side }: { row: GridRow; side: ChangeSide }) {
  return isNodeRow(row) ? (
    <ChangeCell
      changePct={row.rollup.changePct}
      change={row.rollup.change}
      side={side}
      strong
    />
  ) : (
    <ChangeCell changePct={row.changePct} change={row.change} side={side} />
  )
}

function StartTitle({ column }: { column: HeaderColumn }) {
  return <DataGridColumnHeader column={column} visibility />
}

/** A number column's title ends where its figures end: the wrapper cancels
 *  the header button's own inset, so the label sits on the cell padding. */
function EndTitle({ column }: { column: HeaderColumn }) {
  return (
    <div className="-me-2 flex min-w-0 flex-1 justify-end">
      <DataGridColumnHeader column={column} visibility />
    </div>
  )
}

/** "Change" ends on the axis and the covered half's "vs FY25" starts on it, so
 *  the pair reads as one measure; spanning both, one centred "Profit vs FY25". */
function AxisTitle({ column }: { column: HeaderColumn }) {
  return (
    <div className="-me-2 flex min-w-0 flex-1 justify-end in-[th[colspan='2']]:me-0 in-[th[colspan='2']]:[&>div]:ms-0 in-[th[colspan='2']]:[&>div]:w-full">
      <DataGridColumnHeader
        column={column}
        visibility
        title=""
        icon={
          <>
            <span
              aria-hidden="true"
              className="hidden w-3.25 shrink-0 in-[th[colspan='2']]:block"
            />
            <span className="in-[th[colspan='2']]:hidden">
              Change<span className="sr-only"> vs {PRIOR_FY_LABEL}</span>
            </span>
            <span className="hidden in-[th[colspan='2']]:inline">
              Profit vs {PRIOR_FY_LABEL}
            </span>
          </>
        }
        className="in-[th[colspan='2']]:w-full in-[th[colspan='2']]:justify-center"
      />
    </div>
  )
}

/** The covered half's part of the title, display only; the owner speaks it. */
function CoveredTitle() {
  return (
    <span
      aria-hidden="true"
      className="text-secondary-foreground/80 truncate text-sm leading-5 font-normal"
    >
      vs {PRIOR_FY_LABEL}
    </span>
  )
}

// Module scope; sorting is manual (store-query.ts). Data columns resize; the
// control columns stay fixed, and a rank sorts with its value column instead.
export const columns: ColumnDef<DataGridFeatures, GridRow>[] = [
  {
    id: "select",
    header: () => (
      <HeaderStack
        title={<DataGridTableRowSelectAll />}
        filter={<ClearFiltersButton />}
      />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? null : <DataGridTableRowSelect row={row} />,
    enableSorting: false,
    enableResizing: false,
    enableHiding: false,
    // Edge inset, checkbox, the same inset back and the column line.
    size: 49,
  },
  {
    accessorFn: (row) => row.name,
    id: "store",
    header: ({ column }) => (
      <HeaderStack
        title={<DataGridColumnHeader column={column} />}
        filter={<StoreNameFilter />}
      />
    ),
    cell: ({ row }) => {
      if (isNodeRow(row.original)) return <NodeLabel row={row} />
      // Flat rows sit at depth 0 with no spine; tree stores take one.
      return row.depth > 0 ? (
        <TreeLabel row={row}>
          <StoreCell store={row.original} />
        </TreeLabel>
      ) : (
        <StoreCell store={row.original} />
      )
    },
    enableHiding: false,
    minSize: 170,
    size: 170,
    meta: { headerTitle: "Store", autoSize: true },
  },
  {
    accessorFn: (row) => (isNodeRow(row) ? 0 : row.salesRank),
    id: "salesRank",
    header: ({ column }) => (
      <HeaderStack title={<EndTitle column={column} />} />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? null : (
        <RankCell rank={row.original.salesRank} by="net sales" />
      ),
    enableSorting: false,
    // The title with a comfortable cell padding either side.
    size: 76,
    minSize: 60,
    meta: { headerTitle: "Sales #" },
  },
  {
    accessorFn: (row) => (isNodeRow(row) ? row.rollup.sales : row.sales),
    id: "sales",
    header: ({ column }) => (
      <HeaderStack
        title={<EndTitle column={column} />}
        filter={<RangeFilter id="sales" />}
      />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? (
        <SalesPlanCell
          value={row.original.rollup.sales}
          attainment={row.original.rollup.attainment}
          strong
        />
      ) : (
        <SalesPlanCell
          value={row.original.sales}
          attainment={row.original.attainment}
        />
      ),
    // The plan caption and the widest figure share the value line at either
    // density; minSize keeps both whole at compact.
    size: 160,
    minSize: 152,
    meta: { headerTitle: "Net Sales" },
  },
  {
    accessorFn: (row) => (isNodeRow(row) ? row.rollup.yoy : row.yoy),
    id: "yoy",
    header: ({ column }) => (
      <HeaderStack
        title={<EndTitle column={column} />}
        filter={<RangeFilter id="yoy" />}
      />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? (
        <YoyCell change={row.original.rollup.yoy} prior={null} strong />
      ) : (
        <YoyCell
          change={row.original.yoy}
          prior={row.original.priorSales}
          open={row.original.opened !== null}
        />
      ),
    // The FY25 line, the widest content, with a comfortable padding either side.
    size: 106,
    meta: { headerTitle: "YoY" },
  },
  {
    accessorFn: (row) => (isNodeRow(row) ? 0 : row.profitRank),
    id: "profitRank",
    header: ({ column }) => (
      <HeaderStack title={<EndTitle column={column} />} />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? null : (
        <RankCell rank={row.original.profitRank} by="operating profit" />
      ),
    enableSorting: false,
    size: 76,
    minSize: 60,
    meta: { headerTitle: "Profit #" },
  },
  {
    accessorFn: (row) =>
      isNodeRow(row) ? row.rollup.operatingProfit : row.operatingProfit,
    id: "profit",
    header: ({ column }) => (
      <HeaderStack
        title={<EndTitle column={column} />}
        filter={<RangeFilter id="profit" />}
      />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? (
        <ProfitHeatCell
          value={row.original.rollup.operatingProfit}
          level={row.original.level}
        />
      ) : (
        <ProfitHeatCell value={row.original.operatingProfit} />
      ),
    size: 96,
    meta: { headerTitle: "Profit", cellClassName: FILL_CELL },
  },
  {
    accessorFn: (row) =>
      isNodeRow(row) ? row.rollup.changePct : row.changePct,
    id: VS_PAIR.owner,
    header: ({ column }) => (
      <HeaderStack
        title={<AxisTitle column={column} />}
        filter={<RangeFilter id="change" align="axis" />}
      />
    ),
    cell: ({ row }) => <VsCell row={row.original} side="loss" />,
    // A full bar keeps the widest label in its own half; at minSize the label
    // and a 6px bar still clear both insets.
    size: 104,
    minSize: 84,
    // Fixed, as is the covered half: both halves draw bars on one scale.
    enableResizing: false,
    meta: {
      headerTitle: `vs ${PRIOR_FY_LABEL}`,
      headerColSpan: 2,
      cellClassName: AXIS_CELL,
    },
  },
  {
    id: VS_PAIR.covered,
    header: () => <HeaderStack title={<CoveredTitle />} />,
    cell: ({ row }) => <VsCell row={row.original} side="gain" />,
    enableSorting: false,
    enableResizing: false,
    enableHiding: false,
    // The owner's size, so both halves share one scale.
    size: 104,
    minSize: 84,
  },
  {
    accessorFn: (row) => (isNodeRow(row) ? row.rollup.margin : row.margin),
    id: "margin",
    header: ({ column }) => (
      <HeaderStack
        title={<EndTitle column={column} />}
        filter={<RangeFilter id="margin" />}
      />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? (
        <MarginCell margin={row.original.rollup.margin} strong />
      ) : (
        <MarginCell margin={row.original.margin} />
      ),
    // The title and its sort glyph with a comfortable padding either side.
    size: 92,
    meta: { headerTitle: "Margin" },
  },
  {
    accessorFn: (row) => (isNodeRow(row) ? "" : row.status),
    id: "status",
    header: ({ column }) => (
      <HeaderStack
        title={<StartTitle column={column} />}
        filter={<StatusFilter />}
      />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? null : (
        <StatusFace status={row.original.status} />
      ),
    // The filter trigger holds the widest badge, Pre-opening, beside its chevron.
    size: 124,
    meta: { headerTitle: "Status" },
  },
  {
    accessorFn: (row) => (isNodeRow(row) ? "" : row.managerId),
    id: "manager",
    header: ({ column }) => (
      <HeaderStack
        title={<StartTitle column={column} />}
        filter={<ManagerFilter />}
      />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? null : (
        <ManagerFace managerId={row.original.managerId} />
      ),
    minSize: 150,
    size: 172,
    meta: { headerTitle: "Manager" },
  },
  {
    accessorFn: (row) => (isNodeRow(row) ? "" : row.region),
    id: "region",
    header: ({ column }) => (
      <HeaderStack
        title={<StartTitle column={column} />}
        filter={<RegionFilter />}
      />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? null : (
        <span className="text-foreground">
          {REGION_LABEL[row.original.region]}
        </span>
      ),
    size: 104,
    meta: { headerTitle: "Region" },
  },
  {
    accessorFn: (row) => (isNodeRow(row) ? "" : row.format),
    id: "format",
    header: ({ column }) => (
      <HeaderStack
        title={<StartTitle column={column} />}
        filter={<FormatFilter />}
      />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? null : (
        <span className="text-foreground">{row.original.format}</span>
      ),
    size: 104,
    meta: { headerTitle: "Format" },
  },
  {
    accessorFn: (row) =>
      isNodeRow(row) ? row.rollup.salesPerM2 : row.salesPerM2,
    id: "salesPerM2",
    header: ({ column }) => (
      <HeaderStack
        title={<EndTitle column={column} />}
        filter={<RangeFilter id="salesPerM2" />}
      />
    ),
    cell: ({ row }) => {
      const { original } = row
      const node = isNodeRow(original)
      // A place blends its stores: their sales over the floor that sold them.
      const [salesPerM2, area] = node
        ? [original.rollup.salesPerM2, original.rollup.area]
        : [original.salesPerM2, original.area]
      return (
        <div className="flex min-w-0 flex-col items-end">
          <span
            className={cn(
              "text-foreground text-[13px] leading-5 tabular-nums",
              node && "font-semibold"
            )}
          >
            {salesPerM2 === null ? "None" : formatWholeCurrency(salesPerM2)}
          </span>
          <span className="text-muted-foreground text-xs leading-4 tabular-nums">
            {formatArea(area)}
          </span>
        </div>
      )
    },
    size: 132,
    meta: { headerTitle: "Sales per m²" },
  },
  {
    accessorFn: (row) => (isNodeRow(row) ? "" : (row.opened ?? "")),
    id: "opened",
    header: ({ column }) => (
      <HeaderStack title={<StartTitle column={column} />} />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? null : (
        <span className="text-foreground tabular-nums">
          {openedMonthOf(row.original)}
        </span>
      ),
    size: 116,
    meta: { headerTitle: "Opened" },
  },
  {
    id: "actions",
    header: () => (
      <HeaderStack title={<span className="sr-only">Actions</span>} />
    ),
    cell: ({ row }) =>
      isNodeRow(row.original) ? null : <ActionsCell store={row.original} />,
    enableSorting: false,
    enableResizing: false,
    enableHiding: false,
    // The frame edge inset either side of the row button, which centres in
    // it whatever size the style gives the button.
    size: 60,
    meta: { cellClassName: "ps-(--frame-panel-header-px)" },
  },
]

/** The tree's Store column, wide enough for a depth-four store's name and
 *  badge, so a phone-width tree scrolls rather than cutting labels. */
export const TREE_COLUMNS = columns.map((column) =>
  column.id === "store"
    ? { ...column, size: TREE_STORE_WIDTH, minSize: TREE_STORE_WIDTH }
    : column
)

/** Optional columns start hidden; the default set fits the home preview panel
 *  (about 1,095px) and Store, the one autoSize column, takes the slack. */
export const DEFAULT_COLUMN_VISIBILITY = {
  status: false,
  manager: false,
  region: false,
  format: false,
  salesPerM2: false,
  opened: false,
}

/** Ranks place a store in the whole chain, a flat list's reading; the tree
 *  opens without them, so five levels of labels fit the Store column. */
export const TREE_HIDDEN_COLUMN_IDS = ["salesRank", "profitRank"]

export const TREE_COLUMN_VISIBILITY = {
  ...DEFAULT_COLUMN_VISIBILITY,
  salesRank: false,
  profitRank: false,
}

/** The covered half follows its owner, whichever path changed the visibility. */
export function tieVsPair(
  visibility: ColumnVisibilityState
): ColumnVisibilityState {
  const shown = visibility[VS_PAIR.owner] !== false
  return visibility[VS_PAIR.covered] === shown
    ? visibility
    : { ...visibility, [VS_PAIR.covered]: shown }
}

const LEAF_IDS = columns.flatMap((column) => (column.id ? [column.id] : []))

/** An order state with every leaf it leaves out, in definition order. */
const completeOrder = (order: ColumnOrderState) => [
  ...order,
  ...LEAF_IDS.filter((id) => !order.includes(id)),
]

/** Keeps the covered half after its owner: the owner moving right carries the
 *  pair past the next shown column; a column landing between goes back out. */
export function seatVsPair(
  previous: ColumnOrderState,
  next: ColumnOrderState,
  isShownPeer: (id: string) => boolean
): ColumnOrderState {
  const { owner, covered } = VS_PAIR
  const before = completeOrder(previous)
  const order = completeOrder(next)
  const ownerAt = order.indexOf(owner)
  const coveredAt = order.indexOf(covered)

  if (ownerAt > coveredAt) {
    const passed = order.slice(ownerAt + 1).find(isShownPeer)
    if (!passed) return previous
    const rest = order.filter((id) => id !== owner && id !== covered)
    rest.splice(rest.indexOf(passed) + 1, 0, owner, covered)
    return rest
  }

  const between = order.slice(ownerAt + 1, coveredAt)
  if (between.length === 0) return next
  const fromEnd = (id: string) => before.indexOf(id) > before.indexOf(covered)
  const rest = order.filter((id) => id !== covered && !between.includes(id))
  const at = rest.indexOf(owner)
  rest.splice(at + 1, 0, covered, ...between.filter((id) => !fromEnd(id)))
  rest.splice(at, 0, ...between.filter(fromEnd))
  return rest
}