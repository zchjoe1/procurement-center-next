import { memo, useState } from "react"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridTableRowExpand } from "@/components/reui/data-grid/data-grid-table"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"
import { type Row } from "@tanstack/react-table"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { TrackingTip } from "./cell-tip"
import {
  COUNTRY_NAME,
  KPIS,
  monthLabel,
  monthShort,
  type KpiId,
  type Store,
} from "./data"
import {
  formatChange,
  formatDate,
  formatKpi,
  formatPace,
  plural,
} from "./format"
import { useGridView } from "./grid-context"
import { UI_ICONS } from "./icons"
import {
  RECENT_MONTHS,
  returnLevelOf,
  TOTAL_ROW_ID,
  type GridRow,
} from "./model"
import {
  CAP_BOX,
  CAP_TRUNCATE,
  CHANGE_END,
  ChangeBar,
  CountryFace,
  CountryFlag,
  GoalGauge,
  LEVEL_DOT,
  LEVEL_LABEL,
  MOVE_LABEL,
  PACE_LABEL,
  RegionFace,
  ReturnSteps,
  StatusFace,
  TipFacts,
  TipHead,
  ValueBar,
} from "./value-faces"

const muted = "text-muted-foreground"

const notOpenYet = (store: Store | null) =>
  store?.status === "Pre-opening" && store.plannedOpening

/** The cell's own editor: the whole cell, outlined, its padding kept; its
 *  outline and selected text read blue, the input colour. */
const CELL_EDITOR =
  "text-foreground bg-background outline-blue-600 dark:outline-blue-500 selection:bg-blue-600 selection:text-white dark:selection:bg-blue-500 placeholder:text-muted-foreground -mx-4 h-full w-[calc(100%+2rem)] min-w-0 font-medium outline-1 -outline-offset-1 outline-solid"

/** A store added inline names itself here: Enter or leaving keeps the name,
 *  Escape keeps the suggested one. */
function NameField({ store }: { store: Store }) {
  const view = useGridView()
  return (
    <input
      autoFocus
      type="text"
      autoComplete="off"
      defaultValue={store.name}
      aria-label={`Name the new ${store.format.toLowerCase()} store`}
      // Fills the cell edge to edge, as data-grid-advanced-15 edits a line.
      className={CELL_EDITOR}
      style={{ paddingInlineStart: `calc(1rem + ${STORE_INDENT}px)` }}
      onPointerDown={(event) => event.stopPropagation()}
      onFocus={(event) => event.currentTarget.select()}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault()
          view.onCommitName(store.id, event.currentTarget.value)
        } else if (event.key === "Escape") {
          view.onCommitName(store.id, store.name)
        }
      }}
      onBlur={(event) => view.onCommitName(store.id, event.currentTarget.value)}
    />
  )
}

/** Store names in a country's subsection sit one step in from its format. */
const STORE_INDENT = 12

export const NameCell = memo(function NameCell({
  row,
}: {
  row: Row<DataGridFeatures, GridRow>
}) {
  const view = useGridView()
  const line = row.original
  if (line.kind === "format" && line.group && line.format) {
    const { group, format } = line
    return (
      <div className="flex min-w-0 items-center gap-1">
        <span className={cn(CAP_TRUNCATE, "text-foreground font-semibold")}>
          {format}
        </span>
        <span className={cn(CAP_BOX, muted, "shrink-0 tabular-nums")}>
          {line.members.length}
        </span>
        {/* A press here adds a store; it must not also fold the format. */}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Add ${format} store in ${COUNTRY_NAME[group]}`}
          // Only the glyph darkens on hover; the row shows through, no chip.
          className="text-muted-foreground hover:text-foreground -my-1 shrink-0 hover:bg-transparent! dark:hover:bg-transparent!"
          onClick={(event) => {
            event.stopPropagation()
            view.onAddStore(group, format)
          }}
        >
          {UI_ICONS.plus}
        </Button>
        {/* The fold chevron closes the row, its glyph on the 16px inset. */}
        <span className="ms-auto -me-1 shrink-0">
          <DataGridTableRowExpand row={row} />
        </span>
      </div>
    )
  }
  if (line.kind === "store" && line.store) {
    const store = line.store
    if (view.naming === store.id) return <NameField store={store} />
    return (
      <span
        className="flex min-w-0 items-center gap-1.5"
        style={line.group ? { paddingInlineStart: STORE_INDENT } : undefined}
      >
        {/* Under a country rail the flag is the rail's; flat, the row's. */}
        {line.group ? null : <CountryFlag code={store.market} />}
        <span className={cn(CAP_TRUNCATE, "min-w-0 font-medium")}>
          {store.name}
        </span>
        <span className="sr-only">, {store.market}</span>
        {store.status === "Trading" ? null : (
          <span className="ms-auto shrink-0">
            <StatusFace status={store.status} />
          </span>
        )}
      </span>
    )
  }
  return (
    <span className="flex min-w-0 items-center gap-2 font-medium">
      {line.market ? (
        <CountryFace code={line.market} />
      ) : line.region ? (
        <RegionFace region={line.region} />
      ) : null}
      <span
        className={cn(
          CAP_BOX,
          muted,
          "ms-auto shrink-0 text-xs font-normal tabular-nums"
        )}
      >
        {plural(line.members.length, "store")}
      </span>
    </span>
  )
})

export const ValueCell = memo(function ValueCell({
  row,
  id,
}: {
  row: GridRow
  id: KpiId
}) {
  const view = useGridView()
  const value = row.reading.kpis[id].value
  if (value === null) {
    const opening = notOpenYet(row.store)
    return id === "netSales" && opening ? (
      <span className={cn(CAP_BOX, muted, "ps-1.5")}>
        Opens {formatDate(opening)}
      </span>
    ) : (
      <span className="sr-only">No sales</span>
    )
  }
  const max = view.maxima[id]
  return (
    <ValueBar
      share={max > 0 ? value / max : 0}
      strong={row.id === TOTAL_ROW_ID}
    >
      {formatKpi(id, value)}
    </ValueBar>
  )
})

export const ChangeCell = memo(function ChangeCell({
  row,
  id,
}: {
  row: GridRow
  id: KpiId
}) {
  const reading = row.reading.kpis[id]
  if (reading.value === null) return <span className="sr-only">No sales</span>
  if (reading.change === null || reading.move === null) {
    return (
      <span
        className={cn(CAP_BOX, muted, "flex w-full justify-end", CHANGE_END)}
      >
        New
      </span>
    )
  }
  return (
    <ChangeBar id={id} change={reading.change} move={reading.move}>
      {formatChange(id, reading.change)}
      <span className="sr-only">, {MOVE_LABEL[reading.move]}</span>
    </ChangeBar>
  )
})

export const GoalCell = memo(function GoalCell({ row }: { row: GridRow }) {
  const goal = row.reading.goal
  if (!goal) {
    return <span className={cn(CAP_BOX, muted, "text-xs")}>No goal</span>
  }
  return (
    <div className="flex h-full items-center gap-1.5">
      <GoalGauge pace={goal.pace} band={goal.band} />
      <span className={cn(CAP_BOX, "tabular-nums")}>
        {formatPace(goal.pace)}
      </span>
      <span className="sr-only">, {PACE_LABEL[goal.band]}</span>
    </div>
  )
})

/** How far sales to date sit from the goal to date, on the change bar. */
export const GoalGapCell = memo(function GoalGapCell({
  row,
}: {
  row: GridRow
}) {
  const goal = row.reading.goal
  if (!goal) return <span className="sr-only">No goal</span>
  const gap = goal.pace - 100
  const move = gap > 1 ? "up" : gap < -1 ? "down" : "steady"
  const text = `${gap > 0.05 ? "+" : gap < -0.05 ? "-" : ""}${Math.abs(gap).toFixed(1)}%`
  return (
    <ChangeBar id="netSales" change={gap} move={move} scale={GAP_SCALE}>
      {text}
      <span className="sr-only">, {PACE_LABEL[goal.band]}</span>
    </ChangeBar>
  )
})

/** Ten points off the goal fill the bar's wide side. */
const GAP_SCALE = 10

export const StepsCell = memo(function StepsCell({ row }: { row: GridRow }) {
  const view = useGridView()
  const [hovered, setHovered] = useState<number | null>(null)
  const rates = row.reading.kpis.returnRate.recent
  if (rates.every((rate) => rate === null)) {
    return <span className="sr-only">No returns yet</span>
  }
  const first = view.month - RECENT_MONTHS + 1
  return (
    <TrackingTip
      tip={
        <>
          <TipHead
            title={`${row.label}, return rate`}
            meta={`${monthShort(first)} to ${monthLabel(view.month)}`}
          />
          <TipFacts
            active={hovered}
            rows={rates.map((rate, index) => {
              const level = returnLevelOf(rate)
              return [
                monthLabel(first + index),
                rate === null || !level
                  ? "No sales"
                  : `${formatKpi("returnRate", rate)} ${LEVEL_LABEL[level]}`,
              ]
            })}
          />
        </>
      }
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect()
        const index = Math.min(
          Math.max(
            Math.floor(((event.clientX - box.left) / box.width) * rates.length),
            0
          ),
          rates.length - 1
        )
        if (index !== hovered) setHovered(index)
      }}
      onPointerLeave={() => setHovered(null)}
      // The months span the whole cell, its widest mark.
      className="w-full"
    >
      <ReturnSteps rates={rates} levelOf={returnLevelOf} active={hovered} />
      <span className="sr-only">
        Return rate by month:{" "}
        {rates
          .map((rate) =>
            rate === null ? "none" : formatKpi("returnRate", rate)
          )
          .join(", ")}
      </span>
    </TrackingTip>
  )
})

export const RateCell = memo(function RateCell({ row }: { row: GridRow }) {
  const rate = row.reading.kpis.returnRate.value
  const level = row.reading.returnLevel
  if (rate === null || !level) return <span className="sr-only">No sales</span>
  return (
    <span className="flex items-center justify-end gap-1.5 tabular-nums">
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", LEVEL_DOT[level])}
      />
      <span className={CAP_BOX}>{formatKpi("returnRate", rate)}</span>
      <span className="sr-only">, {LEVEL_LABEL[level]}</span>
    </span>
  )
})

/** KPIs up on the grey value bar, out of every KPI. */
export const MomentumCell = memo(function MomentumCell({
  row,
}: {
  row: GridRow
}) {
  const momentum = row.reading.momentum
  const scored = momentum.moves.filter((item) => item.move !== null).length
  if (scored === 0) {
    return row.reading.kpis.netSales.value === null ? (
      <span className="sr-only">No sales</span>
    ) : (
      <span className={cn(CAP_BOX, muted, "ps-1.5")}>New</span>
    )
  }
  return (
    <ValueBar
      share={momentum.up / KPIS.length}
      strong={row.id === TOTAL_ROW_ID}
    >
      {momentum.up}
      <span className="sr-only"> of {scored} KPIs improving</span>
    </ValueBar>
  )
})

/** The move in KPIs up against the base month, on the change bar. */
export const MomentumChangeCell = memo(function MomentumChangeCell({
  row,
}: {
  row: GridRow
}) {
  const momentum = row.reading.momentum
  if (momentum.change === null) {
    return momentum.history.some((up) => up !== null) ? (
      <span
        className={cn(CAP_BOX, muted, "flex w-full justify-end", CHANGE_END)}
      >
        New
      </span>
    ) : (
      <span className="sr-only">No base</span>
    )
  }
  const change = momentum.change
  const move = change > 0 ? "up" : change < 0 ? "down" : "steady"
  return (
    <ChangeBar id="netSales" change={change} move={move} scale={MOMENTUM_SCALE}>
      {change > 0 ? `+${change}` : change < 0 ? `-${-change}` : "0"}
      <span className="sr-only">
        , KPIs up {MOVE_LABEL[move].toLowerCase()}
      </span>
    </ChangeBar>
  )
})

/** Four KPIs more or fewer up fill a side of the bar. */
const MOMENTUM_SCALE = 4

/** Every row's actions open one shared menu: a row mounts its button only. */
const rowMenu = MenuPrimitive.createHandle<GridRow>()

export const RowActionsCell = memo(function RowActionsCell({
  row,
}: {
  row: GridRow
}) {
  return (
    <div className="flex justify-center">
      <DropdownMenuTrigger
        handle={rowMenu}
        payload={row}
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            data-row-actions=""
            aria-label={`Actions for ${row.label}`}
            // It reaches across its cell and tints only that, short of the
            // scrollbar, under the icon.
            className="static! after:absolute after:inset-0 after:-z-10 hover:bg-transparent! hover:after:bg-sky-100 aria-expanded:bg-transparent! aria-expanded:after:bg-sky-100 dark:hover:after:bg-sky-950 dark:aria-expanded:after:bg-sky-950"
            onClick={(event) => event.stopPropagation()}
          />
        }
      >
        {UI_ICONS.more}
      </DropdownMenuTrigger>
    </div>
  )
})

/** The one row menu, mounted once by the grid view; it reads the row its
 *  trigger hands it. */
export function RowMenu() {
  return (
    <DropdownMenu handle={rowMenu}>
      {({ payload }) =>
        payload ? <RowMenuItems row={payload as GridRow} /> : null
      }
    </DropdownMenu>
  )
}

function RowMenuItems({ row }: { row: GridRow }) {
  const view = useGridView()
  return (
    <DropdownMenuContent align="end" className="w-auto min-w-44">
      {row.kind === "store" ? (
        <>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Store</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => view.onView(row)}>
              {UI_ICONS.view}
              View
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => view.onEdit(row)}>
              {UI_ICONS.edit}
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => view.onExportRow(row)}>
              {UI_ICONS.download}
              Export CSV
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              variant="destructive"
              onClick={(event) =>
                view.onDelete(
                  row,
                  event.currentTarget instanceof HTMLElement
                    ? event.currentTarget
                    : null
                )
              }
            >
              {UI_ICONS.trash}
              Delete
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </>
      ) : (
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            {row.kind === "format"
              ? `${row.format} stores`
              : row.kind === "market"
                ? "Market"
                : "Region"}
          </DropdownMenuLabel>
          {row.kind === "format" && row.group && row.format ? (
            <DropdownMenuItem
              onClick={() =>
                row.group &&
                row.format &&
                view.onAddStore(row.group, row.format)
              }
            >
              {UI_ICONS.plus}
              Add Store
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => view.onShowStores(row)}>
              {UI_ICONS.store}
              Show Stores
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => view.onExportRow(row)}>
            {UI_ICONS.download}
            Export CSV
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => view.onCopyRow(row)}>
            {UI_ICONS.copy}
            Copy Row
          </DropdownMenuItem>
        </DropdownMenuGroup>
      )}
    </DropdownMenuContent>
  )
}