/**
 * Text, bar and heat cells plus the row menu, as cheap divs (no chart library
 * per row). Store cells memoize on their values, the heat reads one shared
 * scale from context, and row actions arrive through a stable context.
 */
import { createContext, memo, useContext } from "react"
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

import {
  COUNTRY_REGION,
  GEO,
  PRIOR_FY_LABEL,
  REGION_LABEL,
  type StoreStatus,
} from "./data"
import { UI_ICONS } from "./icons"
import {
  attainmentToneOf,
  changeToneOf,
  formatCompactCurrency,
  formatSignedCurrency,
  formatSignedWholePercent,
  storesLabel,
  type BarScale,
  type StoreRecord,
} from "./store-metrics"
import { type GeoLevel, type GeoNode } from "./store-query"
import {
  ATTAINMENT_BAR_TONE,
  AttainmentCaption,
  BAR_TONE,
  CHANGE_BAR_TONE,
  CHANGE_TEXT,
  CountryFlag,
  DotSeparator,
  MarginFace,
  MiniBar,
  RankChip,
  StoreRowFace,
  TrendFace,
} from "./value-faces"

export interface StoreActions {
  /** origin: the control that opened it, which takes focus back on close. */
  openDetails: (id: string, origin: HTMLElement | null) => void
  openEdit: (id: string, origin: HTMLElement | null) => void
  setStatus: (store: StoreRecord, status: StoreStatus) => void
  duplicate: (store: StoreRecord) => void
  copyId: (id: string) => void
  requestDelete: (store: StoreRecord, origin: HTMLElement | null) => void
}

const StoreActionsContext = createContext<StoreActions | null>(null)
export const StoreActionsProvider = StoreActionsContext.Provider

function useStoreActions() {
  const actions = useContext(StoreActionsContext)
  if (!actions) {
    throw new Error("Store cells must render inside StoreActionsProvider")
  }
  return actions
}

/** Store heat shares one scale and each tree level its own, since sums dwarf
 *  rows; Global has no siblings to compare, so no heat. */
export interface GridScale {
  stores: BarScale
  levels: Partial<Record<GeoLevel, BarScale>>
  count: number
}

const GridScaleContext = createContext<GridScale | null>(null)
export const GridScaleProvider = GridScaleContext.Provider

export function useGridScale() {
  const scale = useContext(GridScaleContext)
  if (!scale) throw new Error("Bar cells must render inside GridScaleProvider")
  return scale
}

/** The one status action a store offers, by where it stands today. */
export const STATUS_ACTION: Record<
  StoreStatus,
  { next: StoreStatus; label: string; icon: "refit" | "open" }
> = {
  Trading: { next: "Refit", label: "Start Refit", icon: "refit" },
  Refit: { next: "Trading", label: "Reopen", icon: "open" },
  "Pre-opening": { next: "Trading", label: "Open Store", icon: "open" },
}

// ── Store column ──

export const StoreCell = memo(function StoreCell({
  store,
}: {
  store: StoreRecord
}) {
  const { openDetails } = useStoreActions()

  return (
    <div className="flex min-w-0">
      <StoreRowFace
        name={
          <button
            type="button"
            onClick={(event) => openDetails(store.id, event.currentTarget)}
            aria-label={`Open ${store.name}`}
            className="text-foreground hover:text-primary min-w-0 cursor-pointer truncate text-left text-[13px] leading-5 font-medium underline-offset-2 transition-colors hover:underline"
          >
            {store.name}
          </button>
        }
        status={store.status}
        market={store.market}
        format={store.format}
      />
    </div>
  )
})

/** A place's label: the name over its mark, level and store count; the mark
 *  rides the meta line, as a store's flag does, so names keep one spine. */
export const NodeFace = memo(function NodeFace({
  node,
  markets,
}: {
  node: GeoNode
  /** Markets under Global, its level hint. */
  markets: number
}) {
  const { level, market } = node
  let hint = "Sub-region"
  if (level === "global")
    hint = `${markets} ${markets === 1 ? "market" : "markets"}`
  else if (market && level === "country")
    hint = REGION_LABEL[COUNTRY_REGION[market]]
  else if (market && level === "state") hint = GEO[market].stateNoun

  return (
    <span className="flex min-w-0 flex-col">
      <span className="text-foreground truncate text-[13px] leading-5 font-semibold">
        {node.name}
      </span>
      <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs leading-4">
        {level === "global" ? (
          // The flag's footprint, so Global's meta starts where a market's does.
          <span
            aria-hidden="true"
            className="flex size-4 shrink-0 items-center justify-center [&_svg]:size-3.5"
          >
            {UI_ICONS.globe}
          </span>
        ) : null}
        {level === "country" && market ? <CountryFlag code={market} /> : null}
        {/* Phone-width grids keep the count; the level reads from the indent. */}
        <span className="contents @max-2xl/grid:hidden">
          <span className="truncate">{hint}</span>
          <DotSeparator />
        </span>
        <span className="shrink-0 tabular-nums">
          {storesLabel(node.rollup.count)}
        </span>
      </span>
    </span>
  )
})

// ── Encodings, shared by store rows and tree rows ──

export const RankCell = memo(function RankCell({
  rank,
  by,
}: {
  rank: number
  by: string
}) {
  const { count } = useGridScale()
  return (
    <div className="flex justify-end">
      <RankChip rank={rank} of={count} by={by} />
    </div>
  )
})

/** Net sales with its plan: the caption and the value share the value line,
 *  the attainment bar runs under both. A sum row stacks them tighter. */
export const SalesPlanCell = memo(function SalesPlanCell({
  value,
  attainment,
  sum = false,
  strong = sum,
}: {
  value: number
  attainment: number | null
  /** The totals row: a tighter stack held to the footer's 21px line. */
  sum?: boolean
  /** A total or a tree place: the figure in semibold. */
  strong?: boolean
}) {
  const tone = attainmentToneOf(attainment)
  const bar =
    attainment === null ? (
      <span aria-hidden="true" className="h-1.5" />
    ) : (
      <MiniBar
        share={Math.min(1, attainment)}
        tone={ATTAINMENT_BAR_TONE[tone]}
        className="flex-none"
      />
    )

  return (
    <div className={cn("flex min-w-0 flex-col", sum && "-my-px gap-0.75")}>
      <span
        className={cn(
          "flex min-w-0 items-baseline justify-between gap-1.5",
          sum ? "h-3.5" : "h-5"
        )}
      >
        {/* Narrowed past its size, the caption gives way before the figure. */}
        <AttainmentCaption
          attainment={attainment}
          className="in-[tfoot]:text-foreground/70 min-w-0 truncate leading-4"
        />
        <span
          className={cn(
            "text-foreground shrink-0 text-[13px] tabular-nums",
            sum ? "leading-3.5" : "leading-5",
            strong ? "font-semibold" : "font-medium"
          )}
        >
          {formatCompactCurrency(value)}
        </span>
      </span>
      {sum ? (
        bar
      ) : (
        <span className="flex h-4 flex-col justify-center">{bar}</span>
      )}
    </div>
  )
})

export const YoyCell = memo(function YoyCell({
  change,
  prior,
  open = true,
  strong = false,
}: {
  change: number | null
  /** FY25 net sales shown under the change; null on a tree place. */
  prior: number | null
  /** False while the doors are not open: there is nothing to compare yet. */
  open?: boolean
  strong?: boolean
}) {
  if (!open) {
    return (
      <span className="text-muted-foreground block text-end text-xs">
        Not open
      </span>
    )
  }
  return (
    <div className="flex min-w-0 flex-col items-end">
      <TrendFace
        change={change}
        className={cn("text-[13px] leading-5", strong && "font-semibold")}
      />
      {prior === null ? null : (
        <span className="text-muted-foreground truncate text-xs leading-4 tabular-nums">
          {prior > 0
            ? `${PRIOR_FY_LABEL} ${formatCompactCurrency(prior)}`
            : "First year"}
        </span>
      )}
    </div>
  )
})

// Explicit palette steps, each paired for dark mode, so neighbouring tones
// stay distinct under the row rules: blue climbs with profit, red with loss.
const GAIN_HEAT = [
  "bg-blue-50 text-blue-950 dark:bg-blue-950/60 dark:text-blue-50",
  "bg-blue-100 text-blue-950 dark:bg-blue-900/60 dark:text-blue-50",
  "bg-blue-200 text-blue-950 dark:bg-blue-800/60 dark:text-white",
  "bg-blue-300 text-blue-950 dark:bg-blue-700/70 dark:text-white",
] as const

const LOSS_HEAT = [
  "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200",
  "bg-red-100 text-red-900 dark:bg-red-900/50 dark:text-red-100",
  "bg-red-200 text-red-950 dark:bg-red-800/60 dark:text-white",
] as const

function heatClassOf(value: number, scale: BarScale | undefined) {
  if (!scale) return value < 0 ? "text-destructive" : "text-foreground"
  if (value > 0) {
    // One step per profit quartile crossed, so skewed data fills every tone.
    const step = scale.profitBreaks.filter((cut) => value >= cut).length
    return GAIN_HEAT[Math.min(GAIN_HEAT.length - 1, step)]
  }
  if (value < 0) {
    const ratio = scale.maxLoss > 0 ? -value / scale.maxLoss : 0
    return LOSS_HEAT[ratio >= 0.67 ? 2 : ratio >= 0.34 ? 1 : 0]
  }
  return "bg-muted/50 text-muted-foreground"
}

/** Fills its cell edge to edge; the column sets the cell relative with no inset. */
export const ProfitHeatCell = memo(function ProfitHeatCell({
  value,
  level,
}: {
  value: number
  /** A tree place, tinted against its own level. */
  level?: GeoLevel
}) {
  const scale = useGridScale()
  return (
    <div
      className={cn(
        "absolute inset-0 flex items-center justify-end px-(--grid-cell-px) text-[13px] tabular-nums",
        level ? "font-semibold" : "font-medium",
        heatClassOf(value, level ? scale.levels[level] : scale.stores)
      )}
    >
      {formatCompactCurrency(value)}
    </div>
  )
})

/** The two halves of the vs column: the loss cell ends on the zero axis (its
 *  own border), the gain cell starts on it. */
export type ChangeSide = "loss" | "gain"

/** One fixed scale for every row: ±50% fills a half, so the usual moves spread
 *  out; past it a bar clamps at full length and its label reads the figure. */
const CHANGE_CAP = 0.5

/** The room the widest label ("+888%", semibold) and its gap take past a bar. */
const LABEL_ROOM = "3rem"

const percentOf = (changePct: number | null) =>
  changePct === null ? "New" : formatSignedWholePercent(changePct)

const dollarsOf = (changePct: number | null, change: number) =>
  changePct === null
    ? `no ${PRIOR_FY_LABEL} profit`
    : `${formatSignedCurrency(change)} vs ${PRIOR_FY_LABEL}`

/** One vs half: the % and its bar on their sign's side of the axis, the dollar
 *  change against the axis in the other; the owner (loss) cell speaks both. */
export const ChangeCell = memo(function ChangeCell({
  changePct,
  change,
  side,
  strong = false,
}: {
  changePct: number | null
  change: number
  side: ChangeSide
  /** Tree places and the totals row. */
  strong?: boolean
}) {
  const tone = changeToneOf(changePct)
  const barSide: ChangeSide =
    tone === "mild" || tone === "deep" ? "loss" : "gain"
  const owner = side === "loss"

  if (side !== barSide) {
    return (
      <div
        className={cn(
          "flex h-5 min-w-0 items-center",
          owner ? "justify-end" : "justify-start"
        )}
      >
        {owner ? (
          <span className="sr-only">
            {percentOf(changePct)}, {dollarsOf(changePct, change)}
          </span>
        ) : null}
        {/* No FY25 profit: "New" alone, no dollar change to set beside it. */}
        {changePct === null ? null : (
          <span
            aria-hidden="true"
            className={cn(
              "text-muted-foreground in-[tfoot]:text-foreground/70 truncate text-xs leading-4 tabular-nums",
              strong && "font-semibold"
            )}
          >
            {formatSignedCurrency(change)}
          </span>
        )}
      </div>
    )
  }

  const ratio = Math.min(1, Math.abs(changePct ?? 0) / CHANGE_CAP)
  const bar =
    tone === "flat" || tone === "none" ? null : (
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 shrink-0 rounded-full",
          BAR_TONE[CHANGE_BAR_TONE[tone]].fill
        )}
        style={{
          width: `max(0.375rem, round(down, calc((100% - ${LABEL_ROOM}) * ${ratio.toFixed(4)}), 1px))`,
        }}
      />
    )
  const label = (
    <span
      aria-hidden={owner ? undefined : "true"}
      className={cn(
        "shrink-0 text-xs leading-4 whitespace-nowrap tabular-nums",
        strong ? "font-semibold" : "font-medium",
        CHANGE_TEXT[tone]
      )}
    >
      {percentOf(changePct)}
      {owner ? (
        <span className="sr-only">, {dollarsOf(changePct, change)}</span>
      ) : null}
    </span>
  )

  return (
    <div
      className={cn(
        "flex h-5 min-w-0 items-center gap-1",
        owner ? "justify-end" : "justify-start"
      )}
    >
      {owner ? label : bar}
      {owner ? bar : label}
    </div>
  )
})

export const MarginCell = memo(function MarginCell({
  margin,
  strong = false,
}: {
  margin: number | null
  strong?: boolean
}) {
  return (
    <div
      className={cn(
        "flex justify-end",
        strong && "[&_[data-slot=badge]]:font-semibold"
      )}
    >
      <MarginFace margin={margin} />
    </div>
  )
})

// ── Row menu ──

export const ActionsCell = memo(function ActionsCell({
  store,
}: {
  store: StoreRecord
}) {
  const actions = useStoreActions()
  const statusAction = STATUS_ACTION[store.status]
  // Menu items unmount on select, so focus returns to the row's trigger.
  const origin = () =>
    document.querySelector<HTMLElement>(`[data-row-actions="${store.id}"]`)

  return (
    <div className="flex justify-center">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              data-row-actions={store.id}
              aria-label={`Actions for ${store.name}`}
            />
          }
        >
          {UI_ICONS.more}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="end" className="w-auto">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Store</DropdownMenuLabel>
            <DropdownMenuItem
              onClick={() => actions.openDetails(store.id, origin())}
            >
              {UI_ICONS.view}
              View details
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => actions.openEdit(store.id, origin())}
            >
              {UI_ICONS.edit}
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => actions.setStatus(store, statusAction.next)}
            >
              {statusAction.icon === "refit" ? UI_ICONS.refit : UI_ICONS.open}
              {statusAction.label}
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => actions.duplicate(store)}>
              {UI_ICONS.duplicate}
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => actions.copyId(store.id)}>
              {UI_ICONS.copy}
              Copy ID
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => actions.requestDelete(store, origin())}
            >
              {UI_ICONS.trash}
              Delete
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
})