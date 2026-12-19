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

import { GRID_LINE } from "./columns"
import { formatPercent } from "./format"
import type { GridRow } from "./rows"

/**
 * The column getters the footer walks. The view reads the table through a
 * selector that leaves cell selection out of its state, so the whole instance
 * is not assignable here; ReUI's data-grid-advanced-15 narrows its footer the
 * same way.
 */
type FooterTable = Pick<
  DataGridTableInstance<GridRow>,
  | "getStartVisibleLeafColumns"
  | "getCenterVisibleLeafColumns"
  | "getEndVisibleLeafColumns"
>

/** The frozen label panes, mirrored so the total keeps its name in view. */
const PINNED_IDS = new Set(["expand", "label", "basis", "monthly"])

/** The bottom line: every year's return on the cash put in. */
export function TotalsRow({
  table,
  totalRoi,
  focusYear,
  stickyLabel,
}: {
  table: FooterTable
  totalRoi: number[]
  focusYear: number | null
  /** Off on phones, where only the label column freezes. */
  stickyLabel: boolean
}) {
  const columns: Column<DataGridFeatures, GridRow, unknown>[] = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ]
  const labelSpan = columns.filter((column) => PINNED_IDS.has(column.id)).length

  return (
    <DataGridTableFootRow>
      <DataGridTableFootRowCell
        colSpan={labelSpan}
        className={cn("ps-9 text-foreground", stickyLabel && "sticky start-0")}
      >
        <span className="flex items-baseline gap-1.5">
          <span className="text-xs font-semibold tracking-wide uppercase">
            Total ROI
          </span>
          {/* The row's 12px; the block set this one note at 13. */}
          <span className="text-xs font-normal text-muted-foreground">
            On cash in
          </span>
        </span>
      </DataGridTableFootRowCell>
      {columns
        .filter((column) => !PINNED_IDS.has(column.id))
        .map((column) => {
          const year = column.id.startsWith("year-")
            ? Number(column.id.slice(5))
            : null
          const value = year === null ? undefined : totalRoi[year]
          return (
            <DataGridTableFootRowCell
              key={column.id}
              className={cn(
                "text-end font-semibold tabular-nums",
                year !== null && cn("border-s", GRID_LINE),
                // The focused year's band, premixed: the sticky band stays opaque.
                // Where the actions column is a real foot cell, it is gutter.
                column.id === "actions" && "bg-muted!",
                year !== null &&
                  year === focusYear &&
                  "bg-[color-mix(in_oklab,var(--primary)_5%,var(--card))]!",
                value !== undefined && value < 0
                  ? "text-destructive"
                  : "text-foreground"
              )}
            >
              {value === undefined ? null : formatPercent(value)}
            </DataGridTableFootRowCell>
          )
        })}
    </DataGridTableFootRow>
  )
}
