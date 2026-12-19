import {
  type DataGridColumnCellEdit,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { type ColumnDef } from "@tanstack/react-table"

import { Skeleton } from "@/components/ui/skeleton"

import {
  BaseCell,
  ConfidenceCell,
  isWritable,
  LabelCell,
  MonthCell,
  OutlookCell,
  OwnerCell,
  QuarterCell,
  RowActionsCell,
  VarianceCell,
  VsCell,
} from "./cells"
import {
  AxisChart,
  CompareHeader,
  FocusHeader,
  FyChart,
  MonthChart,
  MonthLabel,
  QuarterChart,
  QuarterHeader,
  ReadoutChart,
  VsLabel,
} from "./chart-band"
import {
  isForecastMonth,
  MONTH_NAMES,
  QUARTERS,
  REPORT_YEAR,
  type Quarter,
} from "./data"
import { parseAmount } from "./format"
import type { GridRow } from "./rows"

type StatementColumnDef = ColumnDef<DataGridFeatures, GridRow>

/** Loading rows mirror the real ones: a name, then figures. */
const SKELETONS = {
  label: <Skeleton className="h-3 w-36" />,
  figure: <Skeleton className="ms-auto h-3 w-8" />,
  wide: <Skeleton className="h-3 w-full" />,
}

/** The square utility columns: the row actions button. */
const GUTTER_SIZE = 28

/** Section and margin rows hold two lines, a figure and what it means; a
 *  line row holds one. */
export const ROW_HEIGHT = 52

const MONTH_SIZE = 52

/** Utility columns read as the grid's gutter: grey, padless, square. */
const GUTTER =
  "bg-[color-mix(in_oklab,var(--muted)_60%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]! px-0"

/** Hovered or open, the gutter cell lifts to the page surface, painted over
 *  its grey. */
const GUTTER_HOVER =
  "hover:bg-[linear-gradient(var(--background),var(--background))] has-[[aria-expanded=true]]:bg-[linear-gradient(var(--background),var(--background))]"

/** Vertical grid lines, one step darker than the row rules. */
export const GRID_LINE = "border-border"

/** A chart cell draws edge to edge; its marks keep their own inset. */
const CHART_HEAD = `relative p-0! border-s ${GRID_LINE}`

/** At rest Jan's own border is the line past the pinned lead; the pinned
 *  edge draws only once columns scroll under it. */
const LEAD_EDGE = "not-in-data-overflow-x-start:shadow-none!"

/** The line column starts at the frame header's inset, not the cell's. */
const LEAD_INSET = "ps-(--grid-lead-px)"

/** Open months carry a faint blue wash, the spreadsheet's input column. */
const OPEN_WASH = "bg-blue-500/[0.04] dark:bg-blue-400/[0.06]"

/** Subtotal columns read as sums: a grey wash under their figures. */
const SUM_WASH = "bg-muted/40"

/** A whole number of $k, from 0 up; the sign follows the line. */
const forecastEdit = (month: number): DataGridColumnCellEdit<GridRow> => ({
  control: "text",
  editable: (row) => isWritable(row, `m${month}`),
  parse: (raw) => {
    const value = parseAmount(raw)
    if (value === null || Math.abs(value) > 99999) return undefined
    return Math.round(Math.abs(value))
  },
  format: (value) =>
    typeof value === "number" ? String(Math.round(Math.abs(value))) : "",
})

/** A chart cell over its leaves, or the leaves alone with the band off. */
function chartGroup(
  chart: boolean,
  id: string,
  title: string,
  header: StatementColumnDef["header"],
  columns: StatementColumnDef[],
  headerClassName = CHART_HEAD
): StatementColumnDef[] {
  if (!chart) return columns
  return [
    {
      id,
      header,
      enableResizing: false,
      meta: { headerTitle: title, headerClassName },
      columns,
    },
  ]
}

function monthColumn(month: number, chart: boolean): StatementColumnDef[] {
  const open = isForecastMonth(month)
  const leaf: StatementColumnDef = {
    id: `m${month}`,
    accessorFn: (row) => row.figures?.values[month] ?? null,
    header: () => <MonthLabel month={month} />,
    cell: ({ row }) => <MonthCell row={row} month={month} />,
    size: MONTH_SIZE,
    enableSorting: false,
    enableResizing: false,
    enableCellSelection: open,
    meta: {
      headerTitle: MONTH_NAMES[month],
      headerClassName: `text-end border-s ${GRID_LINE}`,
      cellClassName: `relative text-end border-s ${GRID_LINE} ${open ? OPEN_WASH : ""}`,
      skeleton: SKELETONS.figure,
      cellEdit: open ? forecastEdit(month) : undefined,
    },
  }
  return chartGroup(
    chart,
    `chart-m${month}`,
    `${MONTH_NAMES[month]} chart`,
    () => <MonthChart month={month} />,
    [leaf]
  )
}

function quarterColumn(
  quarter: Quarter,
  index: number,
  chart: boolean
): StatementColumnDef {
  return {
    id: quarter.id,
    header: () => <QuarterHeader quarter={quarter} />,
    enableResizing: false,
    meta: {
      headerTitle: quarter.label,
      headerClassName: `border-s ${GRID_LINE} px-0`,
    },
    columns: [
      ...quarter.months.flatMap((month) => monthColumn(month, chart)),
      ...chartGroup(
        chart,
        `chart-${quarter.id}-total`,
        `${quarter.label} total chart`,
        () => <QuarterChart index={index} />,
        [
          {
            id: `${quarter.id}-total`,
            accessorFn: (row) => row.figures?.quarters[index] ?? null,
            header: () => <span className="block text-end">Total</span>,
            cell: ({ row }) => <QuarterCell row={row} quarter={index} />,
            size: 64,
            enableSorting: false,
            enableResizing: false,
            enableCellSelection: false,
            meta: {
              headerTitle: `${quarter.label} total`,
              headerClassName: `text-end border-s ${GRID_LINE}`,
              cellClassName: `relative text-end border-s ${GRID_LINE} ${SUM_WASH}`,
              skeleton: SKELETONS.figure,
            },
          },
        ]
      ),
    ],
  }
}

const figureColumn = (
  id: string,
  title: string,
  size: number,
  cell: StatementColumnDef["cell"]
): StatementColumnDef => ({
  id,
  header: title,
  cell,
  size,
  enableSorting: false,
  enableResizing: false,
  enableCellSelection: false,
  meta: {
    headerTitle: title,
    headerClassName: `text-end border-s ${GRID_LINE}`,
    cellClassName: `text-end border-s ${GRID_LINE}`,
    skeleton: SKELETONS.figure,
  },
})

/** Section and line pin start; actions pin end. */
export function createColumns({
  chart,
}: {
  /** With the band off the chart cells drop out and the header is two rows. */
  chart: boolean
}): StatementColumnDef[] {
  return [
    {
      id: "lead",
      // The chart's subject is picked here; with the band off it is a caption.
      header: chart
        ? () => <FocusHeader />
        : () => (
            <span className={`${LEAD_INSET} font-normal text-muted-foreground`}>
              FY {REPORT_YEAR}, $ thousands
            </span>
          ),
      enableResizing: false,
      meta: {
        headerTitle: "Charted row",
        headerClassName: `px-0 ${LEAD_EDGE}`,
      },
      columns: chartGroup(
        chart,
        "chart-axis",
        "Chart key",
        () => <AxisChart />,
        [
          {
            id: "label",
            accessorFn: (row) => row.label,
            header: "Line",
            cell: ({ row }) => <LabelCell row={row} />,
            // The fill column: it takes the width left over, so the grid
            // never scrolls sideways in the home panel.
            // 130px of room for the label, past the 8px the header's
            // inset adds to the cell's own.
            size: 138,
            minSize: 138,
            enableSorting: false,
            enableHiding: false,
            // autoSize only arms a resizable column; a drag on its edge also works.
            enableResizing: true,
            enableCellSelection: false,
            meta: {
              headerTitle: "Line",
              headerClassName: `${LEAD_EDGE} ${LEAD_INSET}`,
              cellClassName: `${LEAD_EDGE} ${LEAD_INSET}`,
              autoSize: true,
              skeleton: SKELETONS.label,
            },
          },
        ],
        `relative p-0! ${LEAD_EDGE}`
      ),
    },
    ...QUARTERS.map((quarter, index) => quarterColumn(quarter, index, chart)),
    {
      id: "fy",
      // The comparison picker lives on the group it drives.
      header: () => <CompareHeader />,
      enableResizing: false,
      meta: {
        headerTitle: "Full year",
        headerClassName: `border-s ${GRID_LINE} px-0`,
      },
      columns: [
        ...chartGroup(chart, "chart-fy", "Full year chart", () => <FyChart />, [
          figureColumn("outlook", "Outlook", 92, ({ row }) => (
            <OutlookCell row={row} />
          )),
        ]),
        figureColumn("budget", "Budget", 72, ({ row }) => (
          <BaseCell row={row} which="budget" />
        )),
        figureColumn("prior", "Prior Year", 80, ({ row }) => (
          <BaseCell row={row} which="prior" />
        )),
        figureColumn("variance", "Variance", 76, ({ row }) => (
          <VarianceCell row={row} />
        )),
        ...chartGroup(
          chart,
          "chart-readout",
          "Variance readout",
          () => <ReadoutChart />,
          [
            {
              id: "vs",
              accessorFn: (row) => row.figures?.variancePct ?? null,
              header: () => <VsLabel />,
              cell: ({ row }) => <VsCell row={row} />,
              size: 90,
              enableSorting: false,
              enableResizing: false,
              enableCellSelection: false,
              meta: {
                headerTitle: "Full year variance",
                headerClassName: `text-end border-s ${GRID_LINE}`,
                cellClassName: `border-s ${GRID_LINE}`,
                skeleton: SKELETONS.wide,
              },
            },
            {
              id: "confidence",
              accessorFn: (row) =>
                row.figures?.kind === "line"
                  ? row.figures.line.confidence
                  : null,
              header: "Confidence",
              cell: ({ row }) => <ConfidenceCell row={row} />,
              // Sized to the face, bars and word, with no chevron to hold room for.
              size: 100,
              enableSorting: false,
              enableResizing: false,
              enableCellSelection: false,
              meta: {
                headerTitle: "Forecast confidence",
                headerClassName: `border-s ${GRID_LINE}`,
                cellClassName: `border-s ${GRID_LINE}`,
                skeleton: SKELETONS.wide,
              },
            },
          ]
        ),
      ],
    },
    {
      id: "owner",
      header: "Owner",
      cell: ({ row }) => <OwnerCell row={row} />,
      size: 104,
      enableSorting: false,
      enableResizing: false,
      enableCellSelection: false,
      meta: {
        headerTitle: "Owner",
        headerClassName: `border-s ${GRID_LINE}`,
        cellClassName: `border-s ${GRID_LINE}`,
        skeleton: SKELETONS.wide,
      },
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <RowActionsCell row={row} expanded={row.getIsExpanded()} />
      ),
      size: GUTTER_SIZE,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      enableCellSelection: false,
      meta: {
        headerTitle: "Actions",
        // One cell spans the header rows, so it repaints their two rules
        // (28px down, 32px up from its own bottom rule) over an empty hatch.
        headerClassName: `px-0 [background-image:linear-gradient(var(--border),var(--border)),linear-gradient(var(--border),var(--border)),repeating-linear-gradient(-45deg,color-mix(in_oklab,var(--border)_30%,transparent)_0_1px,transparent_1px_2px)] [background-size:100%_1px,100%_1px,auto] [background-position:0_28px,0_calc(100%_-_32px),0_0] [background-repeat:no-repeat,no-repeat,repeat]`,
        cellClassName: `${GUTTER} ${GUTTER_HOVER}`,
      },
    },
  ]
}

/** Columns the View menu can show or hide. */
export const HIDEABLE_COLUMNS = [
  { id: "budget", label: "Budget" },
  { id: "prior", label: "Prior Year" },
  { id: "variance", label: "Variance" },
  { id: "confidence", label: "Confidence" },
  { id: "owner", label: "Owner" },
] as const

export const QUARTER_TOTAL_IDS = QUARTERS.map(
  (quarter) => `${quarter.id}-total`
)

export const PINNED_START = ["label"]
export const PINNED_END = ["actions"]
