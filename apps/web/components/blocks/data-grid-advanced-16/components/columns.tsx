import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { type ColumnDef } from "@tanstack/react-table"

import { Skeleton } from "@/components/ui/skeleton"

import {
  ChangeCell,
  GoalCell,
  GoalGapCell,
  MomentumCell,
  MomentumChangeCell,
  NameCell,
  RateCell,
  RowActionsCell,
  StepsCell,
  ValueCell,
} from "./cells"
import { RailCell, RailHeader } from "./country-rail"
import { KPI_BY_ID, monthShort, type KpiId } from "./data"
import { useGridView } from "./grid-context"
import {
  BandRules,
  baseLabel,
  GoalHeader,
  KpiHeader,
  MomentumHeader,
  SPLIT_ITEMS,
  SplitHeader,
} from "./kpi-headers"
import type { GridRow } from "./model"
import { CAP_TRUNCATE, HATCH } from "./value-faces"

type KpiColumnDef = ColumnDef<DataGridFeatures, GridRow>

/** Loading rows mirror the real ones: a name, then bars and marks. */
const SKELETONS = {
  name: <Skeleton className="h-3 w-32" />,
  bar: <Skeleton className="h-3 w-14" />,
  mark: <Skeleton className="h-3 w-10" />,
}

/** The country rail: wide enough for its pace figure and share of sales. */
const RAIL_SIZE = 164

/** Every KPI group spans one width: a value leaf and a change leaf, so each
 *  change column, vs Goal included, lines up at the same size. */
const LEAF = { value: 76, change: 88 }

/** The group cell draws on the panel fill so the trends read on white; its
 *  readout keeps the padding and the trend runs edge to edge. */
const BAND_HEAD = "bg-background! align-bottom p-0!"

/** Rail cells lie empty; each country's first lifts over the pinned z 30 and
 *  drops paint containment, so its panel spills over the rows below. */
const RAIL_CELL =
  "relative p-0! border-b-transparent! [contain:none]! has-[[data-rail-start]]:z-[31]!"

/** While rows overflow, the bar runs in its own lane past this column, and
 *  the column's border is the crisp 1px line beside it. */
const SCROLL_EDGE = "in-data-[overflow-vertical=true]:border-e!"

/** Country and Store share one inset, 16px on both sides. Store's own
 *  border is the pinned edge, so the pinned inset line stays off. */
const LEAD_INSET = "ps-4! pe-4! shadow-none!"

/** The pinned end column draws its inset edge only while columns hide past
 *  it; otherwise Rate's own 1px border is that line. */
const END_EDGE = "not-in-data-overflow-x-end:shadow-none!"

/** Pinned headers keep the header's panel fill, so their buttons hover. */
const PINNED_HEAD = "data-pinned:bg-background"

/** Column titles are plain labels: no column sorts, pins or unpins. */
function NameTitle() {
  const view = useGridView()
  const label =
    SPLIT_ITEMS.find((item) => item.value === view.split)?.label ?? "Store"
  return <span className={CAP_TRUNCATE}>{label}</span>
}

function MonthTitle() {
  const view = useGridView()
  return <span className={CAP_TRUNCATE}>{monthShort(view.month)}</span>
}

/** The change title ends where the cell ends; its base names the compare. */
function ChangeTitle() {
  const view = useGridView()
  return (
    <EndTitle
      title={
        view.compare === "yoy" ? "vs LY" : baseLabel(view.month, view.compare)
      }
    />
  )
}

/** KPIs up changes on the month before, whatever the compare. */
function PriorMonthTitle() {
  const view = useGridView()
  return <EndTitle title={`vs ${monthShort(view.month - 1)}`} />
}

/** A number column's title ends where its figures end. */
function EndTitle({ title }: { title: string }) {
  return <span className={`${CAP_TRUNCATE} block text-end`}>{title}</span>
}

const valueOf = (id: KpiId) => (row: GridRow) =>
  row.reading.kpis[id].value ?? undefined

const changeOf = (id: KpiId) => (row: GridRow) =>
  row.reading.kpis[id].change ?? undefined

/** A KPI's trend over its value and change leaves. */
function kpiGroup(
  id: KpiId,
  sizes: { value: number; change: number }
): KpiColumnDef {
  const label = KPI_BY_ID.get(id)?.label ?? id
  return {
    id: `group-${id}`,
    header: () => <KpiHeader id={id} />,
    enableResizing: false,
    enableCellSelection: false,
    meta: { headerTitle: `${label} trend`, headerClassName: BAND_HEAD },
    columns: [
      {
        id,
        accessorFn: valueOf(id),
        header: () => <MonthTitle />,
        cell: ({ row }) => <ValueCell row={row.original} id={id} />,
        size: sizes.value,
        enableResizing: false,
        enableCellSelection: false,
        meta: {
          headerTitle: label,
          skeleton: SKELETONS.bar,
        },
      },
      {
        id: `${id}Change`,
        accessorFn: changeOf(id),
        header: () => <ChangeTitle />,
        cell: ({ row }) => <ChangeCell row={row.original} id={id} />,
        size: sizes.change,
        enableResizing: false,
        enableCellSelection: false,
        meta: {
          headerTitle: `${label} change`,
          skeleton: SKELETONS.bar,
        },
      },
    ],
  }
}

/** A pad row draws nothing but the rail lying over it. */
function blankOnPad(columns: readonly KpiColumnDef[]): KpiColumnDef[] {
  return columns.map((column) => {
    if ("columns" in column && column.columns) {
      return { ...column, columns: blankOnPad(column.columns) }
    }
    const cell = column.cell
    if (column.id === "rail" || typeof cell !== "function") return column
    return {
      ...column,
      cell: (context) =>
        context.row.original.kind === "pad" ? null : cell(context),
    }
  })
}

/** The actions button sits in a square as tall as a row; the scrollbar runs
 *  in its own lane beside it. */
export function createColumns(rowHeight: number): KpiColumnDef[] {
  return blankOnPad([
    {
      id: "group-lead",
      header: () => <SplitHeader />,
      enableResizing: false,
      enableCellSelection: false,
      // Its own border is the pinned edge, so the pinned inset line stays off.
      meta: {
        headerTitle: "Split by",
        headerClassName: `${BAND_HEAD} shadow-none!`,
      },
      columns: [
        {
          id: "rail",
          header: () => <RailHeader />,
          cell: ({ row }) => <RailCell row={row} />,
          size: RAIL_SIZE,
          enableResizing: false,
          enableHiding: false,
          meta: {
            headerTitle: "Country",
            // The fold glyph ends 16px in, as the rail's glyph below does.
            headerClassName: `${PINNED_HEAD} pe-[13px]!`,
            cellClassName: RAIL_CELL,
          },
        },
        {
          id: "name",
          accessorFn: (row) => row.label,
          header: () => <NameTitle />,
          cell: ({ row }) => <NameCell row={row} />,
          // Fixed, so the default columns fit the home panel and any column
          // shown beyond them scrolls the grid sideways.
          size: 177,
          enableHiding: false,
          enableResizing: false,
          meta: {
            headerTitle: "Name",
            headerClassName: `${PINNED_HEAD} ${LEAD_INSET}`,
            cellClassName: LEAD_INSET,
            skeleton: SKELETONS.name,
          },
        },
      ],
    },
    {
      id: "group-goal",
      header: () => <GoalHeader />,
      enableResizing: false,
      enableCellSelection: false,
      meta: { headerTitle: "Goal pace", headerClassName: BAND_HEAD },
      columns: [
        {
          id: "goal",
          accessorFn: (row) => row.reading.goal?.pace ?? undefined,
          header: "Pace",
          cell: ({ row }) => <GoalCell row={row.original} />,
          size: LEAF.value,
          enableResizing: false,
          meta: {
            headerTitle: "Goal pace",
            skeleton: SKELETONS.mark,
          },
        },
        {
          id: "goalGap",
          accessorFn: (row) =>
            row.reading.goal ? row.reading.goal.pace - 100 : undefined,
          header: () => <EndTitle title="vs Goal" />,
          cell: ({ row }) => <GoalGapCell row={row.original} />,
          size: LEAF.change,
          enableResizing: false,
          meta: {
            headerTitle: "Gap to goal",
            skeleton: SKELETONS.bar,
          },
        },
      ],
    },
    kpiGroup("netSales", LEAF),
    kpiGroup("orders", LEAF),
    {
      id: "group-momentum",
      header: () => <MomentumHeader />,
      enableResizing: false,
      enableCellSelection: false,
      meta: { headerTitle: "Momentum", headerClassName: BAND_HEAD },
      columns: [
        {
          id: "momentum",
          accessorFn: (row) => row.reading.momentum.up,
          header: () => <MonthTitle />,
          cell: ({ row }) => <MomentumCell row={row.original} />,
          size: LEAF.value,
          enableResizing: false,
          meta: {
            headerTitle: "KPIs up",
            skeleton: SKELETONS.mark,
          },
        },
        {
          id: "momentumChange",
          accessorFn: (row) => row.reading.momentum.change ?? undefined,
          header: () => <PriorMonthTitle />,
          cell: ({ row }) => <MomentumChangeCell row={row.original} />,
          size: LEAF.change,
          enableResizing: false,
          meta: {
            headerTitle: "KPIs up change",
            skeleton: SKELETONS.bar,
          },
        },
      ],
    },
    {
      id: "group-returnRate",
      header: () => <KpiHeader id="returnRate" />,
      enableResizing: false,
      enableCellSelection: false,
      meta: { headerTitle: "Return rate trend", headerClassName: BAND_HEAD },
      columns: [
        {
          id: "returnSteps",
          header: "6 Months",
          cell: ({ row }) => <StepsCell row={row.original} />,
          // The six months are the column's story, so they take the width.
          size: 104,
          enableResizing: false,
          meta: {
            headerTitle: "Return rate by month",
            skeleton: SKELETONS.bar,
          },
        },
        {
          id: "returnRate",
          accessorFn: valueOf("returnRate"),
          header: () => <EndTitle title="Rate" />,
          cell: ({ row }) => <RateCell row={row.original} />,
          size: LEAF.value + LEAF.change - 104,
          enableResizing: false,
          meta: {
            headerTitle: "Return rate",
            cellClassName: "text-end",
            skeleton: SKELETONS.mark,
          },
        },
      ],
    },
    kpiGroup("aov", LEAF),
    kpiGroup("margin", { value: LEAF.value, change: 100 }),
    kpiGroup("customers", LEAF),
    kpiGroup("upt", LEAF),
    {
      id: "actions",
      // The band's rules run on across it, so the header grid stays whole.
      header: () => (
        <>
          <span className="sr-only">Actions</span>
          <BandRules />
        </>
      ),
      cell: ({ row }) => <RowActionsCell row={row.original} />,
      // One pixel under the row height: the border beside the bar takes it.
      size: rowHeight - 1,
      enableResizing: false,
      enableCellSelection: false,
      enableHiding: false,
      meta: {
        headerTitle: "Actions",
        headerClassName: `${PINNED_HEAD} ${HATCH} px-0! ${SCROLL_EDGE} ${END_EDGE}`,
        // The menu button spans the cell, so the whole cell is its target.
        cellClassName: `px-0! ${SCROLL_EDGE} ${END_EDGE}`,
      },
    },
  ])
}

/** KPI groups the Columns menu shows or hides, each with its leaves. */
export const KPI_COLUMNS: Record<string, string[]> = {
  netSales: ["netSales", "netSalesChange"],
  goal: ["goal", "goalGap"],
  orders: ["orders", "ordersChange"],
  aov: ["aov", "aovChange"],
  margin: ["margin", "marginChange"],
  customers: ["customers", "customersChange"],
  upt: ["upt", "uptChange"],
  returnRate: ["returnSteps", "returnRate"],
  momentum: ["momentum", "momentumChange"],
}

/** Avg order, margin, customers and units per order start hidden, so the
 *  default columns and the rail fit the home preview panel. */
export const DEFAULT_SHOWN = [
  "netSales",
  "goal",
  "orders",
  "returnRate",
  "momentum",
]

/** The rail groups store rows, at desk widths only. */
export function visibilityOf(shown: string[], split: string, phone: boolean) {
  const visibility: Record<string, boolean> = {
    rail: split === "store" && !phone,
  }
  for (const [key, leaves] of Object.entries(KPI_COLUMNS)) {
    for (const leaf of leaves) visibility[leaf] = shown.includes(key)
  }
  return visibility
}