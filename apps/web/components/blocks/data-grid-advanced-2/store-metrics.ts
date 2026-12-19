/**
 * Derived store metrics, formatters and the monthly series behind the Trend
 * tab. Profit, margins and ranks are computed here from the raw line items, so
 * a record never stores a number another number already implies.
 */
import {
  COUNTRY_REGION,
  FY_START_MONTH,
  FY_START_YEAR,
  type Region,
  type Store,
  type StoreFormat,
} from "./data"

/** A store with everything the grid shows, derived once per rows change. */
export interface StoreRecord extends Store {
  region: Region
  grossProfit: number
  operatingProfit: number
  /** Net sales change against FY25; null when the store had no FY25 sales. */
  yoy: number | null
  /** Net sales over the FY26 plan; null without a plan. */
  attainment: number | null
  /** Operating profit minus FY25 operating profit, USD. */
  change: number
  /** The change over FY25's profit; null when FY25 had none. */
  changePct: number | null
  /** Operating margin; null when the store has no sales yet. */
  margin: number | null
  salesPerM2: number | null
  salesRank: number
  profitRank: number
}

const grossProfitOf = (store: Store) =>
  Math.round(store.sales * store.grossMarginRate)

const operatingProfitOf = (store: Store) =>
  grossProfitOf(store) - store.labor - store.occupancy - store.otherOpex

/** Relative change; null when there is no prior value to compare. */
export function changeOf(current: number, previous: number) {
  if (previous === 0) return null
  return (current - previous) / Math.abs(previous)
}

/** Sales over plan; null without a plan to measure against. */
export const attainmentOf = (sales: number, plan: number | null) =>
  plan && plan > 0 ? sales / plan : null

/** Below this operating margin a store reads as thin. */
const THIN_MARGIN = 0.08

export type MarginTone = "healthy" | "thin" | "loss" | "none"

export function marginToneOf(margin: number | null): MarginTone {
  if (margin === null) return "none"
  if (margin < 0) return "loss"
  if (margin < THIN_MARGIN) return "thin"
  return "healthy"
}

export type AttainmentTone = "met" | "near" | "below" | "none"

/** Judged on the whole percent the caption shows, so "100%" never reads short. */
export function attainmentToneOf(attainment: number | null): AttainmentTone {
  if (attainment === null) return "none"
  const percent = Math.round(attainment * 100)
  if (percent >= 100) return "met"
  if (percent >= 95) return "near"
  return "below"
}

/** A decline past this share of FY25 profit reads as deep, not mild. */
const DEEP_DECLINE = -0.25

export type ChangeTone = "growth" | "flat" | "mild" | "deep" | "none"

/** Judged on the whole percent the label shows, so a "0%" never draws a bar. */
export function changeToneOf(changePct: number | null): ChangeTone {
  if (changePct === null) return "none"
  const percent = Math.round(changePct * 100)
  if (percent > 0) return "growth"
  if (percent === 0) return "flat"
  return percent > DEEP_DECLINE * 100 ? "mild" : "deep"
}

/** Dense 1-based ranks over the full set; ties fall back to the id. */
function rankBy(stores: Store[], value: (store: Store) => number) {
  const order = [...stores].sort(
    (a, b) => value(b) - value(a) || a.id.localeCompare(b.id)
  )
  return new Map(order.map((store, index) => [store.id, index + 1]))
}

export function enrichStores(stores: Store[]): StoreRecord[] {
  const salesRanks = rankBy(stores, (store) => store.sales)
  const profitRanks = rankBy(stores, operatingProfitOf)

  return stores.map((store) => {
    const grossProfit = grossProfitOf(store)
    const operatingProfit = operatingProfitOf(store)
    return {
      ...store,
      region: COUNTRY_REGION[store.market],
      grossProfit,
      operatingProfit,
      yoy: changeOf(store.sales, store.priorSales),
      attainment: attainmentOf(store.sales, store.plan),
      change: operatingProfit - store.priorProfit,
      changePct: changeOf(operatingProfit, store.priorProfit),
      margin: store.sales > 0 ? operatingProfit / store.sales : null,
      salesPerM2:
        store.area > 0 && store.sales > 0 ? store.sales / store.area : null,
      salesRank: salesRanks.get(store.id) ?? stores.length,
      profitRank: profitRanks.get(store.id) ?? stores.length,
    }
  })
}

/** The profit heat's steps, over every store so paging never re-tints a cell. */
export interface BarScale {
  maxLoss: number
  /** Quartile cuts of the positive profits: skewed data still fills each step. */
  profitBreaks: number[]
}

/** Linear-interpolated quantile of an ascending list. */
function quantileOf(sorted: number[], q: number) {
  if (sorted.length === 0) return 0
  const at = (sorted.length - 1) * q
  const low = Math.floor(at)
  const high = Math.min(sorted.length - 1, low + 1)
  return sorted[low] + (sorted[high] - sorted[low]) * (at - low)
}

export function scaleOf(rows: { operatingProfit: number }[]): BarScale {
  let maxLoss = 0
  const profits: number[] = []
  for (const row of rows) {
    maxLoss = Math.max(maxLoss, -row.operatingProfit)
    if (row.operatingProfit > 0) profits.push(row.operatingProfit)
  }
  profits.sort((a, b) => a - b)
  const profitBreaks = [0.25, 0.5, 0.75].map((q) => quantileOf(profits, q))
  return { maxLoss, profitBreaks }
}

/** The middle half of a format's sales per m², over stores that traded both
 *  years: the range the New Store preview projects from. */
export type FormatBand = { low: number; high: number }

export function formatBandsOf(stores: StoreRecord[]) {
  const bandOf = (format: StoreFormat): FormatBand | null => {
    const rates = stores.flatMap((store) =>
      store.format === format &&
      store.status === "Trading" &&
      store.priorSales > 0 &&
      store.salesPerM2 !== null
        ? [store.salesPerM2]
        : []
    )
    rates.sort((a, b) => a - b)
    return rates.length > 0
      ? { low: quantileOf(rates, 0.25), high: quantileOf(rates, 0.75) }
      : null
  }
  return {
    Flagship: bandOf("Flagship"),
    Standard: bandOf("Standard"),
    Outlet: bandOf("Outlet"),
  } satisfies Record<StoreFormat, FormatBand | null>
}

export type CostLine = "cogs" | "labor" | "occupancy" | "otherOpex"

export const COST_LINES: CostLine[] = [
  "cogs",
  "labor",
  "occupancy",
  "otherOpex",
]

export const COST_LABEL: Record<CostLine, string> = {
  cogs: "Cost of goods",
  labor: "Labor",
  occupancy: "Occupancy",
  otherOpex: "Other opex",
}

/** Each cost line as a share of net sales; null without sales. */
export function costSharesOf(stores: StoreRecord[]) {
  let sales = 0
  const totals: Record<CostLine, number> = {
    cogs: 0,
    labor: 0,
    occupancy: 0,
    otherOpex: 0,
  }
  for (const store of stores) {
    if (store.sales <= 0) continue
    sales += store.sales
    totals.cogs += store.sales - store.grossProfit
    totals.labor += store.labor
    totals.occupancy += store.occupancy
    totals.otherOpex += store.otherOpex
  }
  if (sales === 0) return null
  return {
    cogs: totals.cogs / sales,
    labor: totals.labor / sales,
    occupancy: totals.occupancy / sales,
    otherOpex: totals.otherOpex / sales,
  } satisfies Record<CostLine, number>
}

// ── Formatters ──

const compactCurrency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumSignificantDigits: 3,
})
const signedCompactCurrency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumSignificantDigits: 3,
  signDisplay: "exceptZero",
})
const wholeCurrency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})
const integer = new Intl.NumberFormat("en-US")
const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const signedPercent = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
})
const wholePercent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 0,
})
const roundPercent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 1,
})
const signedRoundPercent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
})
const signedWholePercent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 0,
  signDisplay: "exceptZero",
})
const monthYear = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})
const monthShort = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
})
const dayLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

export const formatCompactCurrency = (value: number) =>
  compactCurrency.format(value)
export const formatSignedCurrency = (value: number) =>
  signedCompactCurrency.format(value)
export const formatWholeCurrency = (value: number) =>
  wholeCurrency.format(value)
export const formatInteger = (value: number) => integer.format(value)
export const storesLabel = (count: number) =>
  `${integer.format(count)} ${count === 1 ? "store" : "stores"}`
export const formatPercent = (value: number) => percent.format(value)
export const formatSignedPercent = (value: number) =>
  signedPercent.format(value)
export const formatWholePercent = (value: number) => wholePercent.format(value)
/** Whole steps read "15%", an off-step bound "12.8%"; for range filters. */
export const formatRoundPercent = (value: number) => roundPercent.format(value)
export const formatSignedRoundPercent = (value: number) =>
  signedRoundPercent.format(value)
/** "+14%", "-410%": the grid's change labels. */
export const formatSignedWholePercent = (value: number) =>
  signedWholePercent.format(value)
export const formatArea = (value: number) => `${integer.format(value)} m²`
export const formatOpened = (iso: string | null) =>
  iso ? monthYear.format(Date.parse(iso)) : "Not open yet"
export const formatDate = (iso: string) => dayLabel.format(Date.parse(iso))

/** The opening month, the planned one while the doors are shut, or neither. */
export function openedMonthOf(store: Pick<Store, "opened" | "plannedOpening">) {
  if (store.opened) return formatOpened(store.opened)
  if (store.plannedOpening) return `Opens ${formatOpened(store.plannedOpening)}`
  return "Not open yet"
}

/** The opening day, the planned one while the doors are shut, or neither. */
export function openingOf(store: Pick<Store, "opened" | "plannedOpening">) {
  if (store.opened) return formatDate(store.opened)
  if (store.plannedOpening) return `Opens ${formatDate(store.plannedOpening)}`
  return "Not open yet"
}
const formatMonth = (index: number) =>
  monthShort.format(Date.UTC(FY_START_YEAR, FY_START_MONTH + index, 1))

/** Signed margin points between two rates, e.g. +1.3 pts. */
export function formatPoints(delta: number) {
  const points = Math.round(delta * 1000) / 10
  if (points === 0) return "0.0 pts"
  return `${points > 0 ? "+" : ""}${points.toFixed(1)} pts`
}

// ── Monthly series ──

/** Small seeded PRNG so every reload builds the same months. */
function createRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const seedOf = (id: string) =>
  [...id].reduce(
    (hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619),
    2166136261
  )

/** Outdoor retail rhythm, October first: holidays, a winter lull, summer peak. */
const SEASON = [
  0.9, 1.04, 1.36, 0.7, 0.66, 0.86, 0.96, 1.04, 1.1, 1.16, 1.06, 0.9,
]

/** Spreads `total` over the weights with running rounding, so parts sum exactly. */
function distribute(weights: number[], total: number) {
  const sum = weights.reduce((acc, weight) => acc + weight, 0)
  if (sum === 0 || total === 0) return weights.map(() => 0)
  let running = 0
  let placed = 0
  return weights.map((weight) => {
    running += (weight / sum) * total
    const next = Math.round(running)
    const value = next - placed
    placed = next
    return value
  })
}

/** The first trading month inside FY26, 0 for a store open all year. */
function firstMonthOf(store: Store) {
  if (!store.opened) return 12
  const [year, month] = store.opened.split("-").map(Number)
  return Math.max(0, (year - FY_START_YEAR) * 12 + month - 1 - FY_START_MONTH)
}

export interface MonthPoint {
  month: number
  label: string
  sales: number
  profit: number
}

/** Twelve months that sum to the year: a refit dims the last quarter, a new
 *  store trades from its opening month and carries costs a quarter before. */
export function monthlyOf(store: Store): MonthPoint[] {
  const random = createRandom(seedOf(store.id))
  const first = firstMonthOf(store)
  const salesWeights = SEASON.map((season, month) => {
    if (month < first) return 0
    const refit = store.status === "Refit" && month >= 9 ? 0.35 : 1
    const ramp = first > 0 ? Math.min(1, (month - first + 1) / 3) : 1
    return season * refit * ramp * (0.88 + random() * 0.24)
  })
  // Costs start a quarter before opening, fit-out spend building toward it.
  const start = Math.max(0, first - 3)
  const costWeights = SEASON.map((_, month) => {
    if (month < start) return 0
    return month >= first ? 1 : 0.5 + 0.2 * (month - start)
  })
  const laborWeights = costWeights.map(
    (weight, month) => weight * (0.6 + 0.4 * (salesWeights[month] > 0 ? 1 : 0))
  )

  const sales = distribute(salesWeights, store.sales)
  const gross = distribute(salesWeights, grossProfitOf(store))
  const labor = distribute(laborWeights, store.labor)
  const occupancy = distribute(costWeights, store.occupancy)
  const other = distribute(costWeights, store.otherOpex)

  return SEASON.map((_, month) => ({
    month,
    label: formatMonth(month),
    sales: sales[month],
    profit: gross[month] - labor[month] - occupancy[month] - other[month],
  }))
}

const QUARTERS = [
  { key: "q1", label: "Q1", months: "Oct to Dec", from: 0 },
  { key: "q2", label: "Q2", months: "Jan to Mar", from: 3 },
  { key: "q3", label: "Q3", months: "Apr to Jun", from: 6 },
  { key: "q4", label: "Q4", months: "Jul to Sep", from: 9 },
]

/** Quarter sums of the monthly series, so the table adds up to the year. */
export function quartersOf(months: MonthPoint[]) {
  return QUARTERS.map((quarter) => {
    const slice = months.slice(quarter.from, quarter.from + 3)
    const sales = slice.reduce((total, point) => total + point.sales, 0)
    const profit = slice.reduce((total, point) => total + point.profit, 0)
    return {
      key: quarter.key,
      label: quarter.label,
      months: quarter.months,
      sales,
      profit,
      margin: sales > 0 ? profit / sales : null,
    }
  })
}