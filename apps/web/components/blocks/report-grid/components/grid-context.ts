import { createContext, useContext } from "react"

import type { CountryCode, KpiId, StoreFormat } from "./data"
import type { Compare, GridRow, RailSpan, Reading, SplitBy } from "./model"

/** Everything a header or cell reads or asks for; columns stay stateless. */
export interface GridView {
  month: number
  compare: Compare
  split: SplitBy
  /** Loading or failed: the header readouts wait with the rows. */
  pending: boolean
  /** Every store in view, summed: the header trends and the totals row. */
  total: Reading
  /** The largest value per KPI among the rows, for the bar scale. */
  maxima: Record<KpiId, number>
  /** The all stores trend of goal pace and KPIs up, one per FY26 month. */
  series: { pace: (number | null)[]; up: (number | null)[] }
  /** One body row's height, so a country rail spans whole rows. */
  rowHeight: number
  /** Each country's summed row, for its rail. */
  countries: Map<CountryCode, GridRow>
  onToggleCountry: (code: CountryCode) => void
  /** Folds every country, or opens every one when all are folded. */
  onToggleAllCountries: () => void
  /** Adds a store under a country's format and opens its name for typing. */
  onAddStore: (code: CountryCode, format: StoreFormat) => void
  /** The store whose name field is open, just added inline. */
  naming: string | null
  onCommitName: (id: string, name: string) => void
  onPickMonth: (month: number) => void
  onSplitChange: (split: SplitBy) => void
  onView: (row: GridRow) => void
  onEdit: (row: GridRow) => void
  onDelete: (row: GridRow, origin: HTMLElement | null) => void
  onExportRow: (row: GridRow) => void
  /** Copies the row's figures as one tab separated line. */
  onCopyRow: (row: GridRow) => void
  /** A market or region row narrows the grid to its stores. */
  onShowStores: (row: GridRow) => void
}

/** The handlers, which a ref keeps stable from render to render. */
export const GRID_ACTIONS = [
  "onToggleCountry",
  "onToggleAllCountries",
  "onAddStore",
  "onCommitName",
  "onPickMonth",
  "onSplitChange",
  "onView",
  "onEdit",
  "onDelete",
  "onExportRow",
  "onCopyRow",
  "onShowStores",
] as const satisfies readonly (keyof GridView)[]

export type GridActions = Pick<GridView, (typeof GRID_ACTIONS)[number]>

export const GridViewContext = createContext<GridView | null>(null)

/** What a fold changes, apart from the rest, so a fold re-renders the rails
 *  alone and never a figure cell or a header trend. */
export interface RailView {
  /** Each country's rail on the current page. */
  spans: Map<CountryCode, RailSpan>
  isCountryOpen: (code: CountryCode) => boolean
  allFolded: boolean
}

export const RailViewContext = createContext<RailView | null>(null)

export function useRailView() {
  const rail = useContext(RailViewContext)
  if (!rail) throw new Error("Store KPI rails need RailViewContext")
  return rail
}

export function useGridView() {
  const view = useContext(GridViewContext)
  if (!view) throw new Error("Store KPI cells need GridViewContext")
  return view
}