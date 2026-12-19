import { type ReactNode } from "react"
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

import { AXIS_CELL } from "./columns"
import { ChangeCell, SalesPlanCell } from "./store-cells"
import {
  formatCompactCurrency,
  formatInteger,
  formatWholeCurrency,
} from "./store-metrics"
import { type GridRow, type StoreRollup } from "./store-query"
import { DIRECTION_TEXT, MarginFace, TrendFace } from "./value-faces"

const VALUE = "text-foreground text-[13px] font-semibold tabular-nums"

/** The ledger band, painted on the tfoot so its hatch runs unbroken behind
 *  every cell and column line. */
export const TOTALS_BAND = cn(
  "[--totals-hatch:color-mix(in_oklab,var(--border)_40%,transparent)] dark:[--totals-hatch:color-mix(in_oklab,var(--border)_28%,transparent)]",
  "[background-image:repeating-linear-gradient(-45deg,var(--totals-hatch)_0_1px,transparent_1px_4px)]",
  // A halo of the panel surface masks the hatch where it meets the figures.
  "[text-shadow:1px_0_var(--frame-panel-bg),-1px_0_var(--frame-panel-bg),0_1px_var(--frame-panel-bg),0_-1px_var(--frame-panel-bg),1px_1px_var(--frame-panel-bg),-1px_-1px_var(--frame-panel-bg),1px_-1px_var(--frame-panel-bg),-1px_1px_var(--frame-panel-bg)] [&_[data-slot=badge]]:[text-shadow:none]"
)

function totalFor(columnId: string, rollup: StoreRollup) {
  const cells: Record<string, ReactNode> = {
    store: (
      <span className="flex min-w-0 items-baseline gap-1.5">
        <span className="text-foreground text-[13px] font-semibold">Total</span>
        <span className="text-foreground/70 truncate text-xs tabular-nums">
          {formatInteger(rollup.count)}{" "}
          {rollup.count === 1 ? "store" : "stores"}
        </span>
      </span>
    ),
    sales: (
      <SalesPlanCell value={rollup.sales} attainment={rollup.attainment} sum />
    ),
    // A block flex box: the inline-flex glyph would set the baseline otherwise.
    yoy: (
      <span className="flex items-center justify-end">
        <TrendFace
          change={rollup.yoy}
          className="text-[13px] leading-4 font-semibold"
        />
      </span>
    ),
    profit: (
      <span
        className={cn(VALUE, rollup.operatingProfit < 0 && DIRECTION_TEXT.down)}
      >
        {formatCompactCurrency(rollup.operatingProfit)}
      </span>
    ),
    // On the rows' fixed scale, so the total's bar compares with theirs.
    change: (
      <ChangeCell
        changePct={rollup.changePct}
        change={rollup.change}
        side="loss"
        strong
      />
    ),
    changeGain: (
      <ChangeCell
        changePct={rollup.changePct}
        change={rollup.change}
        side="gain"
        strong
      />
    ),
    margin: <MarginFace margin={rollup.margin} />,
    salesPerM2: (
      <span className={VALUE}>
        {rollup.salesPerM2 === null
          ? "None"
          : formatWholeCurrency(rollup.salesPerM2)}
      </span>
    ),
  }
  return cells[columnId] ?? null
}

/** Numbers end on the column's end inset; the vs halves meet on the axis. */
const FOOT_CELL: Record<string, string> = {
  yoy: "text-end",
  profit: "text-end",
  change: cn(AXIS_CELL, "text-end"),
  margin: "text-end text-foreground [&_[data-slot=badge]]:font-semibold",
  salesPerM2: "text-end",
}

/** Totals for the stores in view, in the grid's own column order. */
export function TotalsRow({
  table,
  rollup,
}: {
  table: DataGridTableInstance<GridRow>
  rollup: StoreRollup
}) {
  const ordered: Column<DataGridFeatures, GridRow, unknown>[] = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ]

  return (
    <DataGridTableFootRow>
      {ordered.map((column) => (
        <DataGridTableFootRowCell
          key={column.id}
          className={FOOT_CELL[column.id]}
        >
          {totalFor(column.id, rollup)}
        </DataGridTableFootRowCell>
      ))}
    </DataGridTableFootRow>
  )
}