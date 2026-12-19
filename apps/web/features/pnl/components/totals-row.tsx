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

import { monthOfColumn, ShareLine, TwoLines } from "./cells"
import { GRID_LINE } from "./columns"
import { formatK, formatMoneyChange, formatShare } from "./format"
import { useStatementActions } from "./grid-context"
import type { MarginFigures } from "./model"
import type { GridRow } from "./rows"
import { CAP_BOX, CAP_TRUNCATE, TONE_LABEL, VarianceText } from "./value-faces"

/** The column getters the footer walks; the grid's state stays its own. */
type FooterTable = Pick<
  DataGridTableInstance<GridRow>,
  | "getStartVisibleLeafColumns"
  | "getCenterVisibleLeafColumns"
  | "getEndVisibleLeafColumns"
>

/** The frozen label panes, mirrored so the bottom line keeps its name. */
const PINNED_IDS = new Set(["label"])

/** The bottom line: operating profit, every section netted out. */
export function TotalsRow({
  table,
  figures,
  stickyLabel,
}: {
  table: FooterTable
  figures: MarginFigures
  /** Off on phones, where only the label column freezes. */
  stickyLabel: boolean
}) {
  const actions = useStatementActions()
  const columns: Column<DataGridFeatures, GridRow, unknown>[] = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ]
  const labelSpan = columns.filter((column) => PINNED_IDS.has(column.id)).length

  // The bottom line reads like the margin rows: the figure over its variance.
  const content = (id: string) => {
    const month = monthOfColumn(id)
    if (month !== null) {
      const tone = actions.flags
        ? (figures.monthTones[month] ?? "within")
        : "within"
      return (
        <>
          {actions.pinnedMonth === month && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-blue-500/8 dark:bg-blue-400/10"
            />
          )}
          <span className="relative block h-full">
            <TwoLines
              top={formatK(figures.values[month] ?? 0)}
              bottom={
                <>
                  <ShareLine
                    pct={figures.monthPct[month] ?? null}
                    tone={tone}
                  />
                  <span className="sr-only">, {TONE_LABEL[tone]}</span>
                </>
              }
            />
          </span>
        </>
      )
    }
    const quarter = /^q(\d)-total$/.exec(id)
    if (quarter) {
      const index = Number(quarter[1]) - 1
      const value = figures.quarters[index] ?? 0
      const base = figures.quarterBase[index] ?? 0
      return (
        <TwoLines
          top={formatK(value)}
          bottom={
            <ShareLine
              pct={base === 0 ? null : ((value - base) / Math.abs(base)) * 100}
              tone={
                actions.flags
                  ? (figures.quarterTones[index] ?? "within")
                  : "within"
              }
            />
          }
        />
      )
    }
    if (id === "outlook")
      return (
        <TwoLines
          top={formatK(figures.outlook)}
          bottom={
            <span className={cn(CAP_BOX, "font-normal tabular-nums")}>
              {figures.outlook === 0
                ? "None closed"
                : `${Math.round((figures.closed / figures.outlook) * 100)}% closed`}
            </span>
          }
        />
      )
    if (id === "budget") return formatK(figures.budgetFy)
    if (id === "prior") return formatK(figures.priorFy)
    if (id === "variance")
      return `${Math.round(figures.variance) > 0 ? "+" : ""}${formatK(figures.variance)}`
    if (id === "vs")
      return (
        <div className="flex h-full flex-col items-end justify-center gap-1">
          <VarianceText
            pct={figures.variancePct}
            tone={figures.tone}
            className="w-14 justify-end"
          />
          <span className="flex h-4 items-center text-xs font-normal text-muted-foreground tabular-nums">
            {formatMoneyChange(figures.variance)}
          </span>
        </div>
      )
    return null
  }

  return (
    <DataGridTableFootRow>
      <DataGridTableFootRowCell
        colSpan={labelSpan}
        className={cn(
          "ps-(--grid-lead-px) text-foreground",
          stickyLabel && "sticky start-0"
        )}
      >
        <TwoLines
          align="start"
          top={
            <span
              className={cn(CAP_TRUNCATE, "text-xs font-semibold uppercase")}
            >
              {figures.margin.label}
            </span>
          }
          bottom={
            <span className={cn(CAP_BOX, "font-normal tabular-nums")}>
              {formatShare(figures.marginPctFy)} of net revenue
            </span>
          }
        />
      </DataGridTableFootRowCell>
      {columns
        .filter((column) => !PINNED_IDS.has(column.id))
        .map((column) => {
          const id = column.id
          const numeric =
            id !== "vs" &&
            id !== "confidence" &&
            id !== "owner" &&
            id !== "actions"
          return (
            <DataGridTableFootRowCell
              key={id}
              className={cn(
                "font-semibold tabular-nums",
                id !== "actions" && cn("border-s", GRID_LINE),
                numeric && "relative text-end",
                // Where the actions column is a real foot cell, it is gutter.
                id === "actions" &&
                  "bg-[color-mix(in_oklab,var(--muted)_60%,var(--data-grid-surface,var(--data-grid-card-surface,var(--background))))]!",
                // The bottom line has no confidence: an empty, hatched box.
                id === "confidence" &&
                  "[background-image:repeating-linear-gradient(-45deg,color-mix(in_oklab,var(--border)_30%,transparent)_0_1px,transparent_1px_2px)]"
              )}
            >
              {content(id)}
            </DataGridTableFootRowCell>
          )
        })}
    </DataGridTableFootRow>
  )
}
