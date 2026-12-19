import {
  COUNTRY_NAME,
  COUNTRY_ORDER,
  COUNTRY_REGION,
  FORMAT_ORDER,
  FY_START,
  KPIS,
  MONTH_COUNT,
  REGION_LABEL,
  REGION_ORDER,
  RETURN_LEVELS,
  SEASON,
  type CountryCode,
  type KpiDef,
  type KpiId,
  type MonthTotals,
  type Region,
  type Store,
  type StoreFormat,
} from "./data"

export type Compare = "mom" | "yoy"

export type SplitBy = "store" | "market" | "region"

/** A KPI that moved the good way, held inside its noise band, or slipped. */
export type Move = "up" | "steady" | "down"

export type ReturnLevel = "healthy" | "watch" | "high"

export type PaceBand = "ahead" | "close" | "behind"

export interface KpiReading {
  value: number | null
  base: number | null
  /** Percent or points, by the KPI's change kind. */
  change: number | null
  move: Move | null
  /** One value per FY26 month, Nov to Oct. */
  trend: (number | null)[]
  /** The six months up to the picked one, oldest first. */
  recent: (number | null)[]
}

export const RECENT_MONTHS = 6

export interface GoalReading {
  goal: number
  toDate: number
  /** The goal's seasonal share for the months closed so far. */
  target: number
  pace: number
  band: PaceBand
}

export interface MomentumReading {
  up: number
  steady: number
  down: number
  /** Per KPI, in column order. */
  moves: { id: KpiId; move: Move | null }[]
  /** KPIs up in each of the six months to the picked one; null unscored. */
  history: (number | null)[]
  /** KPIs up the month before and the move since. */
  base: number | null
  change: number | null
}

export interface Reading {
  kpis: Record<KpiId, KpiReading>
  goal: GoalReading | null
  returnLevel: ReturnLevel | null
  momentum: MomentumReading
}

/** What a reading is taken from: a store, or the sum of several. */
export interface ReadingSource {
  months: (MonthTotals | null)[]
  /** Summed goals of the members that carry one. */
  goal: number | null
  /** Monthly net sales of those same members. */
  goalSales: number[]
}

export const PACE_BANDS = { ahead: 100, close: 94 }

export function kpiValue(id: KpiId, totals: MonthTotals | null) {
  if (!totals) return null
  switch (id) {
    case "netSales":
      return totals.sales
    case "orders":
      return totals.orders
    case "customers":
      return totals.customers
    case "aov":
      return totals.orders > 0 ? totals.sales / totals.orders : null
    case "margin":
      return totals.sales > 0 ? totals.grossProfit / totals.sales : null
    case "upt":
      return totals.orders > 0 ? totals.units / totals.orders : null
    case "returnRate":
      return totals.units > 0 ? totals.returnedUnits / totals.units : null
  }
}

export function changeOf(
  kpi: KpiDef,
  value: number | null,
  base: number | null
) {
  if (value === null || base === null) return null
  if (kpi.change === "pts") return (value - base) * 100
  return base === 0 ? null : ((value - base) / base) * 100
}

/** A change read the KPI's good way round, against its noise band. */
export function moveOf(kpi: KpiDef, change: number | null): Move | null {
  if (change === null) return null
  const signed = kpi.better === "up" ? change : -change
  if (signed > kpi.noise) return "up"
  if (signed < -kpi.noise) return "down"
  return "steady"
}

export const baseMonthOf = (month: number, compare: Compare) =>
  compare === "mom" ? month - 1 : month - 12

export function returnLevelOf(rate: number | null): ReturnLevel | null {
  if (rate === null) return null
  if (rate <= RETURN_LEVELS.healthy) return "healthy"
  if (rate <= RETURN_LEVELS.watch) return "watch"
  return "high"
}

export function paceBandOf(pace: number): PaceBand {
  if (pace >= PACE_BANDS.ahead) return "ahead"
  if (pace >= PACE_BANDS.close) return "close"
  return "behind"
}

/** Goal share for Nov through the picked month, from the season profile. */
const seasonShare = (month: number) =>
  SEASON.slice(0, month - FY_START + 1).reduce((sum, share) => sum + share, 0) /
  100

function goalOf(source: ReadingSource, month: number): GoalReading | null {
  if (source.goal === null || source.goal <= 0 || month < FY_START) return null
  const toDate = source.goalSales
    .slice(FY_START, month + 1)
    .reduce((sum, sales) => sum + sales, 0)
  const target = source.goal * seasonShare(month)
  // A store that has sold nothing to date has no pace yet.
  if (toDate === 0 || target === 0) return null
  const pace = (toDate / target) * 100
  // The band reads the shown whole percent, so a "100%" is never amber.
  return {
    goal: source.goal,
    toDate,
    target,
    pace,
    band: paceBandOf(Math.round(pace)),
  }
}

/** KPIs that moved the good way in one month, or null when none scores. */
function upCountAt(source: ReadingSource, month: number, compare: Compare) {
  if (month < 0) return null
  const baseMonth = baseMonthOf(month, compare)
  let up = 0
  let scored = 0
  for (const kpi of KPIS) {
    const value = kpiValue(kpi.id, source.months[month] ?? null)
    const base =
      baseMonth >= 0 ? kpiValue(kpi.id, source.months[baseMonth] ?? null) : null
    const move = moveOf(kpi, changeOf(kpi, value, base))
    if (move === null) continue
    scored += 1
    if (move === "up") up += 1
  }
  return scored ? up : null
}

function momentumChange(
  source: ReadingSource,
  month: number,
  compare: Compare,
  up: number
) {
  // Against the month before in either compare: a year back would need a
  // base two years out.
  const base = upCountAt(source, month - 1, compare)
  const scored = upCountAt(source, month, compare) !== null
  return { base, change: base === null || !scored ? null : up - base }
}

export function readingOf(
  source: ReadingSource,
  month: number,
  compare: Compare
): Reading {
  const baseMonth = baseMonthOf(month, compare)
  const entries = KPIS.map((kpi) => {
    const value = kpiValue(kpi.id, source.months[month] ?? null)
    const base =
      baseMonth >= 0 ? kpiValue(kpi.id, source.months[baseMonth] ?? null) : null
    const change = changeOf(kpi, value, base)
    const trend = source.months
      .slice(FY_START)
      .map((totals) => kpiValue(kpi.id, totals))
    const recent = Array.from({ length: RECENT_MONTHS }, (_, step) => {
      const at = month - RECENT_MONTHS + 1 + step
      return at >= 0 ? kpiValue(kpi.id, source.months[at] ?? null) : null
    })
    return [
      kpi.id,
      { value, base, change, move: moveOf(kpi, change), trend, recent },
    ]
  })
  const kpis = Object.fromEntries(entries) as Record<KpiId, KpiReading>
  const moves = KPIS.map((kpi) => ({ id: kpi.id, move: kpis[kpi.id].move }))
  const count = (move: Move) =>
    moves.filter((item) => item.move === move).length
  return {
    kpis,
    goal: goalOf(source, month),
    returnLevel: returnLevelOf(kpis.returnRate.value),
    momentum: {
      up: count("up"),
      steady: count("steady"),
      down: count("down"),
      moves,
      history: Array.from({ length: RECENT_MONTHS }, (_, step) =>
        upCountAt(source, month - RECENT_MONTHS + 1 + step, compare)
      ),
      ...momentumChange(source, month, compare, count("up")),
    },
  }
}

// ── Sums ──

function addTotals(sum: MonthTotals | null, totals: MonthTotals | null) {
  if (!totals) return sum
  if (!sum) return { ...totals }
  return {
    sales: sum.sales + totals.sales,
    orders: sum.orders + totals.orders,
    customers: sum.customers + totals.customers,
    units: sum.units + totals.units,
    grossProfit: sum.grossProfit + totals.grossProfit,
    returnedUnits: sum.returnedUnits + totals.returnedUnits,
  }
}

export function sourceOf(stores: Store[]): ReadingSource {
  const months = Array.from({ length: MONTH_COUNT }, (_, month) =>
    stores.reduce<MonthTotals | null>(
      (sum, store) => addTotals(sum, store.months[month] ?? null),
      null
    )
  )
  const goalStores = stores.filter((store) => store.goal !== null)
  const goalSales = Array.from({ length: MONTH_COUNT }, (_, month) =>
    goalStores.reduce(
      (sum, store) => sum + (store.months[month]?.sales ?? 0),
      0
    )
  )
  return {
    months,
    goal: goalStores.length
      ? goalStores.reduce((sum, store) => sum + (store.goal ?? 0), 0)
      : null,
    goalSales,
  }
}

// ── Rows ──

/** A pad row is blank: it gives a short country's rail room to read. */
export type RowKind = SplitBy | "format" | "pad"

export interface GridRow {
  id: string
  kind: RowKind
  label: string
  store: Store | null
  market: CountryCode | null
  region: Region | null
  /** The country rail this row sits under; store split only. */
  group: CountryCode | null
  /** A format row's format, the subsection its stores sit in. */
  format: StoreFormat | null
  /** The stores the row sums; a store row holds itself. */
  members: Store[]
  reading: Reading
  subRows?: GridRow[]
}

export const TOTAL_ROW_ID = "all"

export const formatRowId = (code: CountryCode, format: StoreFormat) =>
  `fmt-${code}-${format}`

/** A store's row per reading, so an unchanged store keeps its row object
 *  across rebuilds and its memoised cells skip the render. */
const storeRows = new WeakMap<Reading, GridRow>()

export function storeRowOf(store: Store, reading: Reading): GridRow {
  const cached = storeRows.get(reading)
  if (cached?.store === store) return cached
  const row: GridRow = {
    id: store.id,
    kind: "store",
    label: store.name,
    store,
    market: store.market,
    region: COUNTRY_REGION[store.market],
    group: store.market,
    format: store.format,
    members: [store],
    reading,
  }
  storeRows.set(reading, row)
  return row
}

function sumRow(
  base: Omit<GridRow, "reading" | "store">,
  month: number,
  compare: Compare
): GridRow {
  return {
    ...base,
    store: null,
    reading: readingOf(sourceOf(base.members), month, compare),
  }
}

/** One summed row per country with stores in view, in market order. */
export function countryRowsOf(
  stores: Store[],
  month: number,
  compare: Compare
): GridRow[] {
  return COUNTRY_ORDER.flatMap((code) => {
    const members = stores.filter((store) => store.market === code)
    if (!members.length) return []
    return [
      sumRow(
        {
          id: `market-${code}`,
          kind: "market",
          label: COUNTRY_NAME[code],
          market: code,
          region: COUNTRY_REGION[code],
          group: null,
          format: null,
          members,
        },
        month,
        compare
      ),
    ]
  })
}

/** Under each country, one format row per format with stores, its stores
 *  beneath, all in the data's own order. */
export function buildRows(
  stores: Store[],
  readings: Map<string, Reading>,
  countries: GridRow[],
  split: SplitBy,
  month: number,
  compare: Compare
): GridRow[] {
  if (split === "market") return countries
  if (split === "region") {
    const regions = REGION_ORDER.flatMap((region) => {
      const members = stores.filter(
        (store) => COUNTRY_REGION[store.market] === region
      )
      if (!members.length) return []
      return [
        sumRow(
          {
            id: `region-${region}`,
            kind: "region",
            label: REGION_LABEL[region],
            market: null,
            region,
            group: null,
            format: null,
            members,
          },
          month,
          compare
        ),
      ]
    })
    return regions
  }
  return countries.flatMap((country) => {
    const code = country.market as CountryCode
    const formats = FORMAT_ORDER.flatMap((format) => {
      const members = country.members.filter((store) => store.format === format)
      if (!members.length) return []
      const subRows = members.flatMap((store) => {
        const reading = readings.get(store.id)
        return reading ? [storeRowOf(store, reading)] : []
      })
      return [
        {
          ...sumRow(
            {
              id: formatRowId(code, format),
              kind: "format",
              label: format,
              market: code,
              region: COUNTRY_REGION[code],
              group: code,
              format,
              members,
            },
            month,
            compare
          ),
          subRows,
        },
      ]
    })
    return formats
  })
}

/** An open country shorter than its rail needs gets blank rows after its
 *  formats; a folded one stays a title row. */
export function padCountries(
  rows: GridRow[],
  closed: ReadonlySet<string>,
  minRows: number,
  empty: Reading
): GridRow[] {
  const out: GridRow[] = []
  let index = 0
  while (index < rows.length) {
    const code = rows[index].group
    if (!code) {
      out.push(rows[index])
      index += 1
      continue
    }
    const group: GridRow[] = []
    while (index < rows.length && rows[index].group === code) {
      group.push(rows[index])
      index += 1
    }
    out.push(...group)
    const open = group.filter((row) => !closed.has(row.id))
    if (open.length === 0) continue
    const shown = group.reduce(
      (sum, row) =>
        sum + 1 + (closed.has(row.id) ? 0 : (row.subRows?.length ?? 0)),
      0
    )
    for (let step = shown; step < minRows; step += 1) {
      out.push({
        id: `pad-${code}-${step}`,
        kind: "pad",
        label: "",
        store: null,
        market: code,
        region: COUNTRY_REGION[code],
        group: code,
        format: null,
        members: [],
        reading: empty,
      })
    }
  }
  return out
}

/** Where each country's rail starts on the page and how many rows it spans. */
export interface RailSpan {
  firstRowId: string
  rows: number
  /** The page's last country: the totals' rule closes it, not its own. */
  last: boolean
}

export function railSpans(rows: { id: string; original: GridRow }[]) {
  const spans = new Map<CountryCode, RailSpan>()
  for (const row of rows) {
    const code = row.original.group
    if (!code) continue
    const span = spans.get(code)
    if (span) span.rows += 1
    else spans.set(code, { firstRowId: row.id, rows: 1, last: false })
  }
  const last = [...spans.values()].at(-1)
  if (last) last.last = true
  return spans
}

/** Goal pace and KPIs up for every FY26 month, for the header trends. */
export function seriesOf(source: ReadingSource, compare: Compare) {
  const readings = Array.from({ length: MONTH_COUNT - FY_START }, (_, step) =>
    readingOf(source, FY_START + step, compare)
  )
  return {
    pace: readings.map((reading) => reading.goal?.pace ?? null),
    up: readings.map((reading) =>
      reading.momentum.moves.some((item) => item.move !== null)
        ? reading.momentum.up
        : null
    ),
  }
}

/** The bar scale per KPI: the largest value among the rows in the split. */
export function maximaOf(rows: GridRow[]) {
  return Object.fromEntries(
    KPIS.map((kpi) => [
      kpi.id,
      Math.max(0, ...rows.map((row) => row.reading.kpis[kpi.id].value ?? 0)),
    ])
  ) as Record<KpiId, number>
}