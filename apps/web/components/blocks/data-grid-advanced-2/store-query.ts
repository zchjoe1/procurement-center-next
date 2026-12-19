/**
 * Client query over the store records: word-by-word search, the column
 * filters, the region filter, one-column sort, the geography tree and the
 * rollup that scorecards, tree rows and totals share. Swap for a server query.
 */
import { type SortingState } from "@tanstack/react-table"

import {
  COUNTRY_NAME,
  COUNTRY_ORDER,
  COUNTRY_REGION,
  foldText,
  FORMAT_ORDER,
  GEO,
  MANAGER_BY_ID,
  PRIOR_FY_LABEL,
  REGION_ORDER,
  STATUS_ORDER,
  type CountryCode,
  type Region,
  type StoreFormat,
  type StoreStatus,
} from "./data"
import {
  attainmentOf,
  changeOf,
  formatCompactCurrency,
  formatRoundPercent,
  formatSignedRoundPercent,
  formatWholeCurrency,
  type StoreRecord,
} from "./store-metrics"

export type RegionFilter = "all" | Region

// ── Column filters ──

export type RangeId =
  "sales" | "yoy" | "profit" | "change" | "margin" | "salesPerM2"

export type Range = [number, number]

/** The filter row's state; the region lives with the scorecards. */
export interface GridFilters {
  store: string
  status: StoreStatus | null
  manager: string | null
  format: StoreFormat | null
  ranges: Partial<Record<RangeId, Range>>
}

export const EMPTY_FILTERS: GridFilters = {
  store: "",
  status: null,
  manager: null,
  format: null,
  ranges: {},
}

/** What a preset may read: the whole group's margin, for one. */
export interface RangeContext {
  groupMargin: number | null
}

export interface RangePreset {
  value: string
  label: string
  range: (context: RangeContext) => Range
}

export interface RangeSpec {
  label: string
  min: number
  max: number
  step: number
  read: (store: StoreRecord) => number | null
  format: (value: number) => string
  /** The trigger's read; bare drops the unit from a two-sided range's low end. */
  short: (value: number, bare: boolean) => string
  /** The Slider's own value text, for screen readers. */
  ariaFormat: Intl.NumberFormatOptions
  presets?: [RangePreset, RangePreset]
}

const bareOf = (text: string, bare: boolean) =>
  bare ? text.replace(/[$%]/g, "") : text

const COMPACT_USD: Intl.NumberFormatOptions = {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumSignificantDigits: 3,
}

/** One spec per numeric column; a thumb on its end stop is unbounded. */
export const RANGE_SPECS: Record<RangeId, RangeSpec> = {
  sales: {
    label: "Net Sales",
    min: 0,
    max: 13_000_000,
    step: 250_000,
    read: (store) => store.sales,
    format: formatCompactCurrency,
    short: (value, bare) => bareOf(formatCompactCurrency(value), bare),
    ariaFormat: COMPACT_USD,
  },
  yoy: {
    label: "YoY",
    min: -0.5,
    max: 0.5,
    step: 0.05,
    read: (store) => store.yoy,
    format: formatSignedRoundPercent,
    short: (value, bare) => bareOf(formatSignedRoundPercent(value), bare),
    ariaFormat: { style: "percent", signDisplay: "exceptZero" },
    presets: [
      { value: "up", label: "Up", range: () => [0, 0.5] },
      { value: "down", label: "Down", range: () => [-0.5, 0] },
    ],
  },
  profit: {
    label: "Profit",
    min: -500_000,
    max: 3_000_000,
    step: 50_000,
    read: (store) => store.operatingProfit,
    format: formatCompactCurrency,
    short: (value, bare) => bareOf(formatCompactCurrency(value), bare),
    ariaFormat: COMPACT_USD,
  },
  // Profit change in percent. The low stop is -100%, profit wiped out; a
  // swing into loss reads past it, which the open end stop keeps.
  change: {
    label: `vs ${PRIOR_FY_LABEL}`,
    min: -1,
    max: 1,
    step: 0.05,
    read: (store) => store.changePct,
    format: formatSignedRoundPercent,
    short: (value, bare) => bareOf(formatSignedRoundPercent(value), bare),
    ariaFormat: { style: "percent", signDisplay: "exceptZero" },
    presets: [
      { value: "growing", label: "Growing", range: () => [0, 1] },
      { value: "declining", label: "Declining", range: () => [-1, 0] },
    ],
  },
  margin: {
    label: "Margin",
    min: -0.1,
    max: 0.3,
    step: 0.01,
    read: (store) => store.margin,
    format: formatRoundPercent,
    short: (value, bare) => bareOf(formatRoundPercent(value), bare),
    ariaFormat: { style: "percent" },
    presets: [
      { value: "loss", label: "Loss-making", range: () => [-0.1, 0] },
      {
        value: "above",
        label: "Above group",
        range: ({ groupMargin }) => [groupMargin ?? 0, 0.3],
      },
    ],
  },
  salesPerM2: {
    label: "Sales per m²",
    min: 0,
    max: 10_000,
    step: 250,
    read: (store) => store.salesPerM2,
    format: formatWholeCurrency,
    short: (value, bare) => bareOf(formatCompactCurrency(value), bare),
    ariaFormat: {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    },
  },
}

const isRangeId = (id: string): id is RangeId => id in RANGE_SPECS

/** A range resting on both end stops filters nothing. */
export function isRangeActive(id: RangeId, range: Range | undefined) {
  if (!range) return false
  const spec = RANGE_SPECS[id]
  return range[0] > spec.min || range[1] < spec.max
}

function inRange(id: RangeId, [low, high]: Range, store: StoreRecord) {
  const spec = RANGE_SPECS[id]
  const value = spec.read(store)
  if (value === null) return false
  // An end stop means no bound, so values past the scale still match.
  return (
    (low <= spec.min || value >= low - 1e-9) &&
    (high >= spec.max || value <= high + 1e-9)
  )
}

export function countActiveFilters(filters: GridFilters) {
  let count = filters.store.trim() ? 1 : 0
  if (filters.status) count += 1
  if (filters.manager) count += 1
  if (filters.format) count += 1
  for (const [id, range] of Object.entries(filters.ranges)) {
    if (isRangeId(id) && isRangeActive(id, range)) count += 1
  }
  return count
}

/** Search and column filters (AND), before the region: the scorecards read
 *  this, so each tile counts what its region would show. */
export function filterStores(
  rows: StoreRecord[],
  searchQuery: string,
  filters: GridFilters
) {
  const searched = matchSearch(rows, searchQuery)
  if (filters === EMPTY_FILTERS) return searched
  const name = foldText(filters.store.trim())
  const ranges = Object.entries(filters.ranges).filter(
    (entry): entry is [RangeId, Range] =>
      isRangeId(entry[0]) && isRangeActive(entry[0], entry[1])
  )
  return searched.filter(
    (store) =>
      (!name || foldText(store.name).includes(name)) &&
      (!filters.status || store.status === filters.status) &&
      (!filters.manager || store.managerId === filters.manager) &&
      (!filters.format || store.format === filters.format) &&
      ranges.every(([id, range]) => inRange(id, range, store))
  )
}

type SortValue = string | number | null

/** null is a missing value: it sorts last in either direction. */
const SORT_ACCESSORS: Record<string, (store: StoreRecord) => SortValue> = {
  store: (store) => store.name,
  sales: (store) => store.sales,
  yoy: (store) => store.yoy,
  profit: (store) => store.operatingProfit,
  change: (store) => store.changePct,
  margin: (store) => store.margin,
  status: (store) => STATUS_ORDER.indexOf(store.status),
  manager: (store) => MANAGER_BY_ID.get(store.managerId)?.name ?? null,
  region: (store) => REGION_ORDER.indexOf(store.region),
  format: (store) => FORMAT_ORDER.indexOf(store.format),
  salesPerM2: (store) => store.salesPerM2,
  opened: (store) => store.opened,
}

/** A place sorts on its rollup; columns with no rollup keep the map order. */
const NODE_SORT_ACCESSORS: Record<string, (node: GeoNode) => SortValue> = {
  store: (node) => node.name,
  sales: (node) => node.rollup.sales,
  yoy: (node) => node.rollup.yoy,
  profit: (node) => node.rollup.operatingProfit,
  change: (node) => node.rollup.changePct,
  margin: (node) => node.rollup.margin,
  region: (node) =>
    node.market ? REGION_ORDER.indexOf(COUNTRY_REGION[node.market]) : null,
  salesPerM2: (node) => node.rollup.salesPerM2,
}

function sortBy<T>(
  rows: T[],
  sorting: SortingState,
  accessors: Record<string, (row: T) => SortValue>
) {
  const sort = sorting[0]
  const accessor = sort ? accessors[sort.id] : undefined
  if (!sort || !accessor) return rows

  return [...rows].sort((a, b) => {
    const left = accessor(a)
    const right = accessor(b)
    if (left === null || right === null) {
      return left === right ? 0 : left === null ? 1 : -1
    }
    const result =
      typeof left === "number" && typeof right === "number"
        ? left === right
          ? 0
          : left < right
            ? -1
            : 1
        : String(left).localeCompare(String(right))
    return sort.desc ? -result : result
  })
}

/** Every word must match somewhere, so "outlet japan" finds Gotemba. */
export function matchSearch(rows: StoreRecord[], searchQuery: string) {
  const terms = foldText(searchQuery).split(/\s+/).filter(Boolean)
  if (terms.length === 0) return rows
  return rows.filter((store) =>
    terms.every((term) => store.searchText.includes(term))
  )
}

/** The region filter and sort over rows the search already matched. */
export function queryStores({
  rows,
  region,
  sorting,
}: {
  rows: StoreRecord[]
  region: RegionFilter
  sorting: SortingState
}) {
  const inRegion =
    region === "all" ? rows : rows.filter((store) => store.region === region)
  return sortBy(inRegion, sorting, SORT_ACCESSORS)
}

// ── Geography tree ──

export type GeoLevel = "global" | "country" | "subregion" | "state"

/** A place in the tree: Global, a market, a sub-region or a state. Its numbers
 *  roll up the stores under it that the query keeps. */
export interface GeoNode {
  kind: "node"
  id: string
  level: GeoLevel
  name: string
  /** null on Global only. */
  market: CountryCode | null
  rollup: StoreRollup
  subRows: GridRow[]
}

export type GridRow = StoreRecord | GeoNode

export const isNodeRow = (row: GridRow): row is GeoNode =>
  "kind" in row && row.kind === "node"

export const GLOBAL_ID = "geo-global"

const slugOf = (name: string) =>
  foldText(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

/** The flat, stable ids of a store's four places, Global first. */
export function ancestorIdsOf(
  store: Pick<StoreRecord, "market" | "subregion" | "state">
) {
  const country = `geo-${store.market.toLowerCase()}`
  const subregion = `${country}-${slugOf(store.subregion)}`
  return [GLOBAL_ID, country, subregion, `${subregion}-${slugOf(store.state)}`]
}

interface Branch {
  id: string
  level: GeoLevel
  name: string
  market: CountryCode | null
  /** The place's position on the map, the order siblings keep unsorted. */
  order: number
  sums: RollupSums
  children: Map<string, Branch>
  stores: StoreRecord[]
}

function branchOf(
  parent: Branch | null,
  id: string,
  level: GeoLevel,
  name: string,
  market: CountryCode | null,
  order: number
): Branch {
  const found = parent?.children.get(id)
  if (found) return found
  const branch: Branch = {
    id,
    level,
    name,
    market,
    order: order < 0 ? Number.MAX_SAFE_INTEGER : order,
    sums: emptySums(),
    children: new Map(),
    stores: [],
  }
  parent?.children.set(id, branch)
  return branch
}

function nodeOf(branch: Branch, sorting: SortingState): GeoNode {
  const children = [...branch.children.values()].sort(
    (a, b) => a.order - b.order
  )
  return {
    kind: "node",
    id: branch.id,
    level: branch.level,
    name: branch.name,
    market: branch.market,
    rollup: rollupFrom(branch.sums),
    subRows:
      branch.level === "state"
        ? branch.stores
        : sortBy(
            children.map((child) => nodeOf(child, sorting)),
            sorting,
            NODE_SORT_ACCESSORS
          ),
  }
}

/** One pass over the kept stores, already sorted: each adds to its four
 *  places' sums, then every level sorts its own siblings. */
export function buildGeoTree(
  stores: StoreRecord[],
  sorting: SortingState
): GeoNode[] {
  if (stores.length === 0) return []
  const root = branchOf(null, GLOBAL_ID, "global", "Global", null, 0)
  for (const store of stores) {
    const { market } = store
    const [, countryId, subregionId, stateId] = ancestorIdsOf(store)
    const subregions = GEO[market].subregions
    const at = subregions.findIndex((item) => item.name === store.subregion)
    const country = branchOf(
      root,
      countryId,
      "country",
      COUNTRY_NAME[market],
      market,
      COUNTRY_ORDER.indexOf(market)
    )
    const subregion = branchOf(
      country,
      subregionId,
      "subregion",
      store.subregion,
      market,
      at
    )
    const state = branchOf(
      subregion,
      stateId,
      "state",
      store.state,
      market,
      subregions[at]?.states.indexOf(store.state) ?? -1
    )
    state.stores.push(store)
    for (const branch of [root, country, subregion, state])
      addStore(branch.sums, store)
  }
  return [nodeOf(root, sorting)]
}

/** Every place above `level` open: 0 leaves Global shut, 1 shows the markets. */
export function levelExpandedState(rows: GridRow[], level: number) {
  const expanded: Record<string, boolean> = {}
  const walk = (current: GridRow[], depth: number) => {
    if (depth >= level) return
    for (const row of current) {
      if (!isNodeRow(row)) continue
      expanded[row.id] = true
      walk(row.subRows, depth + 1)
    }
  }
  walk(rows, 0)
  return expanded
}

/** Every place on one level, so its rows share one heat scale. */
export function nodesAt(rows: GridRow[], level: GeoLevel): GeoNode[] {
  return rows.flatMap((row) => {
    if (!isNodeRow(row)) return []
    return row.level === level ? [row] : nodesAt(row.subRows, level)
  })
}

/** The store ids in tree order, every branch open: the sheet's navigator. */
export function storeOrderOf(rows: GridRow[]): string[] {
  return rows.flatMap((row) =>
    isNodeRow(row) ? storeOrderOf(row.subRows) : [row.id]
  )
}

/** One scorecard per filter value: its rollup and its stores, biggest first. */
export interface RegionCard {
  value: RegionFilter
  rollup: StoreRollup
  stores: StoreRecord[]
}

export function regionCardsOf(rows: StoreRecord[]): RegionCard[] {
  const bySales = [...rows].sort((a, b) => b.sales - a.sales)
  return (["all", ...REGION_ORDER] as const).map((value) => {
    const stores =
      value === "all"
        ? bySales
        : bySales.filter((store) => store.region === value)
    return { value, rollup: rollupOf(stores), stores }
  })
}

// ── Rollup ──

export interface StoreRollup {
  count: number
  sales: number
  grossProfit: number
  operatingProfit: number
  priorProfit: number
  /** Operating profit minus FY25, USD. */
  change: number
  /** The change over FY25's profit; null when FY25 summed to zero. */
  changePct: number | null
  /** Like-for-like sales growth: only stores that also traded in FY25. */
  yoy: number | null
  /** Sales of the stores with a plan over their plans; null when none has one. */
  attainment: number | null
  margin: number | null
  priorMargin: number | null
  /** Selling area of every store; per m² counts only the floor that sold. */
  area: number
  salesPerM2: number | null
  trading: number
  refit: number
  preOpening: number
  lossMaking: number
  lossTotal: number
  best: StoreRecord | null
}

/** Running sums behind a rollup, so a tree adds each store once per place. */
interface RollupSums {
  count: number
  sales: number
  grossProfit: number
  operatingProfit: number
  priorProfit: number
  priorSales: number
  comparableSales: number
  comparablePrior: number
  plannedSales: number
  plan: number
  area: number
  tradingArea: number
  trading: number
  refit: number
  preOpening: number
  lossMaking: number
  lossTotal: number
  best: StoreRecord | null
}

const emptySums = (): RollupSums => ({
  count: 0,
  sales: 0,
  grossProfit: 0,
  operatingProfit: 0,
  priorProfit: 0,
  priorSales: 0,
  comparableSales: 0,
  comparablePrior: 0,
  plannedSales: 0,
  plan: 0,
  area: 0,
  tradingArea: 0,
  trading: 0,
  refit: 0,
  preOpening: 0,
  lossMaking: 0,
  lossTotal: 0,
  best: null,
})

function addStore(sums: RollupSums, store: StoreRecord) {
  sums.count += 1
  sums.sales += store.sales
  sums.grossProfit += store.grossProfit
  sums.operatingProfit += store.operatingProfit
  sums.priorProfit += store.priorProfit
  sums.priorSales += store.priorSales
  if (store.priorSales > 0) {
    sums.comparableSales += store.sales
    sums.comparablePrior += store.priorSales
  }
  if (store.plan !== null && store.plan > 0) {
    sums.plannedSales += store.sales
    sums.plan += store.plan
  }
  sums.area += store.area
  if (store.sales > 0) sums.tradingArea += store.area
  if (store.status === "Trading") sums.trading += 1
  if (store.status === "Refit") sums.refit += 1
  if (store.status === "Pre-opening") sums.preOpening += 1
  if (store.operatingProfit < 0) {
    sums.lossMaking += 1
    sums.lossTotal += store.operatingProfit
  }
  if (!sums.best || store.operatingProfit > sums.best.operatingProfit)
    sums.best = store
}

function rollupFrom(sums: RollupSums): StoreRollup {
  const { sales, operatingProfit, priorProfit, priorSales } = sums
  return {
    count: sums.count,
    sales,
    grossProfit: sums.grossProfit,
    operatingProfit,
    priorProfit,
    change: operatingProfit - priorProfit,
    changePct: changeOf(operatingProfit, priorProfit),
    yoy:
      sums.comparablePrior > 0
        ? (sums.comparableSales - sums.comparablePrior) / sums.comparablePrior
        : null,
    attainment: attainmentOf(sums.plannedSales, sums.plan),
    margin: sales > 0 ? operatingProfit / sales : null,
    priorMargin: priorSales > 0 ? priorProfit / priorSales : null,
    area: sums.area,
    salesPerM2: sums.tradingArea > 0 ? sales / sums.tradingArea : null,
    trading: sums.trading,
    refit: sums.refit,
    preOpening: sums.preOpening,
    lossMaking: sums.lossMaking,
    lossTotal: sums.lossTotal,
    best: sums.best,
  }
}

/** One pass over the rows in view; totals always derive from line items. */
export function rollupOf(rows: StoreRecord[]): StoreRollup {
  const sums = emptySums()
  for (const store of rows) addStore(sums, store)
  return rollupFrom(sums)
}