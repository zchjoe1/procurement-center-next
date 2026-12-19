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

import { ROW_LINE, SpentChip } from "./budget-cells"
import { type Figures } from "./budget-math"
import { type GridRow } from "./budget-rows"
import { formatMoney } from "./format"
import { CAP_BOX, CAP_TRUNCATE, OverUnder } from "./value-faces"

type FooterTable = Pick<
  DataGridTableInstance<GridRow>,
  | "getStartVisibleLeafColumns"
  | "getCenterVisibleLeafColumns"
  | "getEndVisibleLeafColumns"
>

/** Opaque, so the rows scrolling under the pinned footer never show. */
const FOOT_CELL =
  "text-foreground bg-[color-mix(in_oklab,var(--muted)_50%,var(--frame-panel-bg,var(--background)))]"

/** The total pins where the body pins, so a sideways scroll keeps its
 *  label; Line starts after the 49px select column (COLUMN_SIZES). */
const FOOT_PIN: Partial<Record<string, string>> = {
  select: "sticky start-0 z-10",
  line: "sticky start-[49px] z-10",
  actions: "sticky end-0 z-10",
}

function Label({ children }: { children: ReactNode }) {
  return (
    <span className={ROW_LINE}>
      {/* The chevron's room, so the label sits on the group names. */}
      <span aria-hidden="true" className="size-6 shrink-0" />
      <span className={CAP_TRUNCATE}>{children}</span>
    </span>
  )
}

/** 合计行沿用所在表的口径：库存假数据（fixed 承载吨数）显示吨。 */
const TON = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 })
const money = (value: number, inventory = false) => (
  <span className={cn("tabular-nums", CAP_BOX)}>
    {inventory ? `${TON.format(value)} 吨` : formatMoney(value)}
  </span>
)

/**
 * 库存 7 列合计：本页 N 种，现存量/安全库存/缺口/批量各求和。
 * 老版合计行只汇总当前页可见行，缺口只计已设安全库存的行。
 */
export function InventoryTotalRow({
  table,
  rows,
}: {
  table: FooterTable
  rows: { inv?: { qty: number; safety: number; gap: number; batch: number; outQty: number; pending: number } }[]
}) {
  const columns = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ]
  const sum = rows.reduce(
    (acc, row) => {
      if (!row.inv) return acc
      acc.qty += row.inv.qty
      acc.safety += row.inv.safety
      acc.batch += row.inv.batch
      acc.outQty += row.inv.outQty
      acc.pending += row.inv.pending
      if (row.inv.safety > 0) acc.gap += row.inv.gap
      return acc
    },
    { qty: 0, safety: 0, gap: 0, batch: 0, outQty: 0, pending: 0 }
  )
  const cell = (value: number) => (
    <span className={cn("tabular-nums", CAP_BOX)}>{TON.format(value)} 吨</span>
  )
  const content = (id: string): ReactNode => {
    if (id === "name") return <Label>本页合计 · {rows.length} 种</Label>
    if (id === "qty") return cell(sum.qty)
    if (id === "safety") return cell(sum.safety)
    if (id === "pending") return cell(sum.pending)
    if (id === "outQty") return cell(sum.outQty)
    if (id === "gap") return cell(sum.gap)
    if (id === "batch") return cell(sum.batch)
    return null
  }
  return (
    <DataGridTableFootRow>
      {columns.map((column) => (
        <DataGridTableFootRowCell key={column.id} className={FOOT_CELL}>
          {content(column.id)}
        </DataGridTableFootRowCell>
      ))}
    </DataGridTableFootRow>
  )
}

export function TotalRow({
  table,
  lines,
  label = "Total",
  inventory = false,
}: {
  table: FooterTable
  /** The lines the grid shows, summed. */
  lines: Figures
  label?: string
  /** 库存假数据：金额位一律显示吨。 */
  inventory?: boolean
}) {
  const columns: Column<DataGridFeatures, GridRow, unknown>[] = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ]
  const content = (id: string): ReactNode => {
    if (id === "line") return <Label>{label}</Label>
    if (id === "budget") return money(lines.budget, inventory)
    if (id === "actual") return money(lines.actual, inventory)
    if (id === "spent") return <SpentChip figures={lines} />
    if (id === "forecast") return money(lines.forecast, inventory)
    if (id === "overUnder")
      return inventory ? (
        <span className="tabular-nums">{TON.format(lines.budget - lines.forecast)} 吨</span>
      ) : (
        <OverUnder value={lines.budget - lines.forecast} />
      )
    return null
  }

  return (
    <DataGridTableFootRow>
      {columns.map((column) => (
        <DataGridTableFootRowCell
          key={column.id}
          className={cn(
            FOOT_CELL,
            column.getIsPinned() && FOOT_PIN[column.id],
            column.columnDef.meta?.cellClassName,
            column.id === "select" && "ps-(--frame-panel-header-px)"
          )}
        >
          {content(column.id)}
        </DataGridTableFootRowCell>
      ))}
    </DataGridTableFootRow>
  )
}
