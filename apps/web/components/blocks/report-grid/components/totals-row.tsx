import {
  type DataGridFeatures,
  type DataGridTableInstance,
} from "@/components/reui/data-grid/data-grid"
import {
  DataGridTableFootRow,
  DataGridTableFootRowCell,
} from "@/components/reui/data-grid/data-grid-table"
import { type Column } from "@tanstack/react-table"
import { cn } from "cn"

import {
  ChangeCell,
  GoalCell,
  GoalGapCell,
  MomentumCell,
  MomentumChangeCell,
  RateCell,
  StepsCell,
  ValueCell,
} from "./cells"
import { KPI_BY_ID, type KpiId } from "./data"
import { plural } from "./format"
import type { GridRow } from "./model"
import { CAP_BOX, HATCH } from "./value-faces"

/** The label spans the frozen rail, select and name columns. */
const LABEL_IDS = new Set(["rail", "select", "name"])

function FootFigure({ id, row }: { id: string; row: GridRow }) {
  if (KPI_BY_ID.has(id as KpiId))
    return <ValueCell row={row} id={id as KpiId} />
  if (id.endsWith("Change")) {
    const kpi = id.slice(0, -"Change".length) as KpiId
    return KPI_BY_ID.has(kpi) ? <ChangeCell row={row} id={kpi} /> : null
  }
  switch (id) {
    case "goal":
      return <GoalCell row={row} />
    case "goalGap":
      return <GoalGapCell row={row} />
    case "momentumChange":
      return <MomentumChangeCell row={row} />
    case "returnSteps":
      return <StepsCell row={row} />
    case "momentum":
      return <MomentumCell row={row} />
    default:
      return null
  }
}

/** The bottom line: every store in view, summed. */
export function TotalsRow({
  table,
  row,
  count,
  unit,
  closed = false,
}: {
  table: DataGridTableInstance<GridRow>
  /** The summed row the footer reads. */
  row: GridRow
  count: number
  unit: string
  /** A rule under the total, where the rows end before the floor. */
  closed?: boolean
}) {
  const columns: Column<DataGridFeatures, GridRow, unknown>[] = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ]
  const labelSpan = columns.filter((column) => LABEL_IDS.has(column.id)).length
  return (
    <DataGridTableFootRow>
      <DataGridTableFootRowCell
        colSpan={labelSpan}
        // Over the footer's other cells (z 40), which slide under it sideways.
        className={cn(
          "text-foreground sticky start-0 z-41! ps-(--frame-panel-header-px)",
          closed && "border-b"
        )}
      >
        <span className="flex h-4 items-center gap-1.5">
          <span className={cn(CAP_BOX, "text-xs font-semibold")}>Total</span>
          <span
            className={cn(
              CAP_BOX,
              "text-muted-foreground text-xs font-normal tabular-nums"
            )}
          >
            {plural(count, unit.replace(/s$/, ""), unit)}
          </span>
        </span>
      </DataGridTableFootRowCell>
      {columns
        .filter((column) => !LABEL_IDS.has(column.id))
        .map((column) => (
          <DataGridTableFootRowCell
            key={column.id}
            className={cn(
              "font-medium",
              closed && "border-b",
              column.id === "returnRate" && "text-end",
              column.id === "actions" &&
                // The line beside the scrollbar runs on through the totals.
                `sticky end-0 z-41! in-data-[overflow-vertical=true]:border-e! ${HATCH}`
            )}
          >
            {column.id === "returnRate" ? (
              <RateCell row={row} />
            ) : (
              <FootFigure id={column.id} row={row} />
            )}
          </DataGridTableFootRowCell>
        ))}
    </DataGridTableFootRow>
  )
}