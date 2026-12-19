export type CountryCode =
  "US" | "CA" | "MX" | "BR" | "GB" | "DE" | "FR" | "ES" | "JP" | "AU"

export type Region = "americas" | "emea" | "apac"

export type StoreFormat = "Flagship" | "Standard" | "Outlet"

export type StoreStatus = "Trading" | "Refit" | "Pre-opening"

/** One closed month of a store's sales: line items only, ratios derive. */
export interface MonthTotals {
  /** Net sales, USD at plan rates. */
  sales: number
  orders: number
  customers: number
  units: number
  grossProfit: number
  returnedUnits: number
}

export interface StoreManager {
  id: string
  name: string
  initials: string
  role: string
  avatar?: string
}

export interface Store {
  id: string
  name: string
  market: CountryCode
  format: StoreFormat
  status: StoreStatus
  managerId: string
  /** ISO day the doors opened; null while the store is not open yet. */
  opened: string | null
  /** Pre-opening only: the planned opening day. */
  plannedOpening?: string
  /** FY26 net sales goal, USD; null when the store has none. */
  goal: number | null
  /** One entry per month from Nov 2024; null where the store did not trade. */
  months: (MonthTotals | null)[]
  searchText: string
}

// ── Calendar ──

/** Fieldline's fiscal year runs November to October. */
export const FY_LABEL = "FY26"
export const MONTH_COUNT = 24
/** FY26 starts at the 13th month, Nov 2025. */
export const FY_START = 12
export const LATEST_MONTH = MONTH_COUNT - 1
/** Fixed demo "today": the first working day after October closed. */
export const REPORT_DATE = "2026-11-02"

const MONTH_SHORT = [
  "Nov",
  "Dec",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
]

/** Short month name, "Oct". */
export const monthShort = (month: number) => MONTH_SHORT[month % 12]

/** Calendar year of a month index: Nov and Dec fall in the year before. */
export const yearOf = (month: number) => 2024 + Math.floor((month + 10) / 12)

/** "Oct 2026". */
export const monthLabel = (month: number) =>
  `${monthShort(month)} ${yearOf(month)}`

/** The FY26 months the picker and the trends show. */
export const FY_MONTHS = Array.from(
  { length: MONTH_COUNT - FY_START },
  (_, index) => FY_START + index
)

/** Each fiscal month's share of a year's sales, in percent; sums to 100. */
export const SEASON = [9.5, 12, 6.5, 6, 7.5, 8, 8.5, 8.5, 9, 8.5, 7.5, 8.5]

/** Average order lifts for gifting in December and drops in the January sale. */
const AOV_SEASON = [
  1.02, 1.07, 0.94, 0.97, 1, 1, 1.01, 1.02, 0.96, 0.98, 1, 1.01,
]

/** Gross margin points lost to markdowns in the winter and summer sales. */
const MARKDOWN = [0, -0.012, -0.034, -0.016, 0, 0, 0, 0, -0.024, -0.012, 0, 0]

// ── KPIs ──

export type KpiId =
  "netSales" | "orders" | "aov" | "margin" | "customers" | "upt" | "returnRate"

export type KpiUnit = "money" | "count" | "percent" | "ratio"

export interface KpiDef {
  id: KpiId
  label: string
  unit: KpiUnit
  /** Which way is good. */
  better: "up" | "down"
  /** Counts and money change in percent; rates change in points. */
  change: "pct" | "pts"
  /** A move inside this band is noise: the KPI holds steady. */
  noise: number
  /** The change that fills a change bar. */
  scale: number
}

export const KPIS: KpiDef[] = [
  {
    id: "netSales",
    label: "Net Sales",
    unit: "money",
    better: "up",
    change: "pct",
    noise: 1,
    scale: 30,
  },
  {
    id: "orders",
    label: "Orders",
    unit: "count",
    better: "up",
    change: "pct",
    noise: 1,
    scale: 40,
  },
  {
    id: "aov",
    label: "Avg Order",
    unit: "money",
    better: "up",
    change: "pct",
    noise: 1,
    scale: 12,
  },
  {
    id: "margin",
    label: "Gross Margin",
    unit: "percent",
    better: "up",
    change: "pts",
    noise: 0.3,
    scale: 4,
  },
  {
    id: "customers",
    label: "Customers",
    unit: "count",
    better: "up",
    change: "pct",
    noise: 1,
    scale: 40,
  },
  {
    id: "upt",
    label: "Units per Order",
    unit: "ratio",
    better: "up",
    change: "pct",
    noise: 1,
    scale: 10,
  },
  {
    id: "returnRate",
    label: "Return Rate",
    unit: "percent",
    better: "down",
    change: "pts",
    noise: 0.2,
    scale: 3,
  },
]

export const KPI_BY_ID = new Map(KPIS.map((kpi) => [kpi.id, kpi]))

/** Return rate levels: at or under Healthy, at or under Watch, else High. */
export const RETURN_LEVELS = { healthy: 0.065, watch: 0.09 }

// ── Places ──

export const REGION_ORDER: Region[] = ["americas", "emea", "apac"]

export const REGION_LABEL: Record<Region, string> = {
  americas: "Americas",
  emea: "EMEA",
  apac: "APAC",
}

export const COUNTRY_ORDER: CountryCode[] = [
  "US",
  "CA",
  "MX",
  "BR",
  "GB",
  "DE",
  "FR",
  "ES",
  "JP",
  "AU",
]

export const COUNTRY_NAME: Record<CountryCode, string> = {
  US: "United States",
  CA: "Canada",
  MX: "Mexico",
  BR: "Brazil",
  GB: "United Kingdom",
  DE: "Germany",
  FR: "France",
  ES: "Spain",
  JP: "Japan",
  AU: "Australia",
}

export const COUNTRY_REGION: Record<CountryCode, Region> = {
  US: "americas",
  CA: "americas",
  MX: "americas",
  BR: "americas",
  GB: "emea",
  DE: "emea",
  FR: "emea",
  ES: "emea",
  JP: "apac",
  AU: "apac",
}

export const FORMAT_ORDER: StoreFormat[] = ["Flagship", "Standard", "Outlet"]

export const STATUS_ORDER: StoreStatus[] = ["Trading", "Refit", "Pre-opening"]

// ── People ──

export const MANAGERS: StoreManager[] = [
  {
    id: "mgr_ms",
    name: "Mira Stone",
    avatar:
      "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=96&h=96&dpr=2&q=80",
    initials: "MS",
    role: "Area manager, US West",
  },
  {
    id: "mgr_aj",
    name: "Alex Johnson",
    avatar:
      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=96&h=96&dpr=2&q=80",
    initials: "AJ",
    role: "Area manager, US South",
  },
  {
    id: "mgr_tp",
    name: "Theo Park",
    avatar:
      "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=96&h=96&dpr=2&q=80",
    initials: "TP",
    role: "Area manager, Canada",
  },
  {
    id: "mgr_ns",
    name: "Nina Santos",
    avatar:
      "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=96&h=96&dpr=2&q=80",
    initials: "NS",
    role: "Area manager, Latin America",
  },
  {
    id: "mgr_ew",
    name: "Emma Wilson",
    avatar:
      "https://images.unsplash.com/photo-1485893086445-ed75865251e0?w=96&h=96&dpr=2&q=80",
    initials: "EW",
    role: "Area manager, UK",
  },
  {
    id: "mgr_lg",
    name: "Leo Grant",
    avatar:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&dpr=2&q=80",
    initials: "LG",
    role: "Area manager, Germany",
  },
  {
    id: "mgr_nv",
    name: "Nora Vale",
    avatar:
      "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=96&h=96&dpr=2&q=80",
    initials: "NV",
    role: "Area manager, France",
  },
  {
    id: "mgr_lo",
    name: "Lucia Ortega",
    initials: "LO",
    role: "Area manager, Spain",
  },
  {
    id: "mgr_dk",
    name: "David Kim",
    avatar:
      "https://images.unsplash.com/photo-1607990281513-2c110a25bd8c?w=96&h=96&dpr=2&q=80",
    initials: "DK",
    role: "Area manager, Japan",
  },
  {
    id: "mgr_sc",
    name: "Sarah Chen",
    avatar:
      "https://images.unsplash.com/photo-1519699047748-de8e457a634e?w=96&h=96&dpr=2&q=80",
    initials: "SC",
    role: "Area manager, Australia",
  },
]

export const MANAGER_BY_ID = new Map(
  MANAGERS.map((manager) => [manager.id, manager])
)

// ── Stores ──

// 36^5 ids; the multiplier shares no factor with 2 or 3, so ids never repeat.
const ID_SPACE = 36 ** 5
export const storeId = (index: number) =>
  `stk_${(ID_SPACE + ((index * 7_919_993 + 104_729) % ID_SPACE)).toString(36).slice(1)}`

/** Accent-free lowercase, so "sao" finds São Paulo. */
export const foldText = (value: string) =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

export function searchTextOf(
  store: Pick<Store, "id" | "name" | "market" | "managerId" | "format">
) {
  return foldText(
    [
      store.name,
      store.id,
      store.format,
      COUNTRY_NAME[store.market],
      store.market,
      REGION_LABEL[COUNTRY_REGION[store.market]],
      MANAGER_BY_ID.get(store.managerId)?.name ?? "",
    ].join(" ")
  )
}

interface StoreSeed {
  name: string
  market: CountryCode
  format: StoreFormat
  status: StoreStatus
  managerId: string
  opened: string | null
  plannedOpening?: string
  /** FY26 net sales at full trade, USD; FY25 is this over 1 + growth. */
  annual: number
  growth: number
  aov: number
  /** Orders per customer in a month. */
  opc: number
  upt: number
  margin: number
  returns: number
  /** FY26 goal over the full-trade year. */
  goalFactor: number
  /** Sales multipliers by month index: refits, a slipping flagship. */
  events?: Record<number, number>
  /** Return rate added per month from Apr 2026, for a rising problem. */
  returnsTrend?: number
}

// prettier-ignore
const STORE_SEEDS: StoreSeed[] = [
  { name: "Portland Pearl", market: "US", format: "Flagship", status: "Trading", managerId: "mgr_ms", opened: "2014-05-17", annual: 12_600_000, growth: 0.077, aov: 152, opc: 1.24, upt: 2.2, margin: 0.556, returns: 0.052, goalFactor: 0.98 },
  { name: "Seattle Ballard", market: "US", format: "Standard", status: "Trading", managerId: "mgr_ms", opened: "2017-03-04", annual: 4_920_000, growth: 0.067, aov: 121, opc: 1.18, upt: 1.9, margin: 0.528, returns: 0.058, goalFactor: 1.01 },
  { name: "Miami Wynwood", market: "US", format: "Standard", status: "Refit", managerId: "mgr_aj", opened: "2015-09-12", annual: 4_100_000, growth: -0.04, aov: 114, opc: 1.15, upt: 1.8, margin: 0.514, returns: 0.064, goalFactor: 1.02, events: { 21: 0.64, 22: 0.55, 23: 0.42 } },
  { name: "Austin Eastside", market: "US", format: "Standard", status: "Trading", managerId: "mgr_aj", opened: "2021-10-02", annual: 4_050_000, growth: 0.15, aov: 117, opc: 1.21, upt: 2, margin: 0.531, returns: 0.049, goalFactor: 0.94 },
  { name: "Woodburn Outlet", market: "US", format: "Outlet", status: "Trading", managerId: "mgr_ms", opened: "2018-06-23", annual: 2_940_000, growth: -0.045, aov: 84, opc: 1.12, upt: 2.4, margin: 0.392, returns: 0.088, goalFactor: 1.04 },
  { name: "Vancouver Gastown", market: "CA", format: "Flagship", status: "Trading", managerId: "mgr_tp", opened: "2015-11-07", annual: 9_840_000, growth: 0.068, aov: 146, opc: 1.22, upt: 2.1, margin: 0.548, returns: 0.054, goalFactor: 0.99 },
  { name: "Calgary Kensington", market: "CA", format: "Standard", status: "Trading", managerId: "mgr_tp", opened: "2019-04-13", annual: 3_120_000, growth: 0.058, aov: 119, opc: 1.17, upt: 1.9, margin: 0.522, returns: 0.061, goalFactor: 1 },
  { name: "Toronto Queen West", market: "CA", format: "Standard", status: "Trading", managerId: "mgr_tp", opened: "2020-02-08", annual: 3_660_000, growth: -0.013, aov: 112, opc: 1.16, upt: 1.8, margin: 0.518, returns: 0.071, goalFactor: 1.06 },
  { name: "Mexico City Roma", market: "MX", format: "Standard", status: "Trading", managerId: "mgr_ns", opened: "2024-11-16", annual: 2_480_000, growth: 0.62, aov: 96, opc: 1.27, upt: 2.2, margin: 0.503, returns: 0.047, goalFactor: 0.92 },
  { name: "Monterrey Valle", market: "MX", format: "Standard", status: "Trading", managerId: "mgr_ns", opened: "2026-03-14", annual: 1_680_000, growth: 0, aov: 94, opc: 1.25, upt: 2.1, margin: 0.497, returns: 0.044, goalFactor: 0.66 },
  { name: "São Paulo Pinheiros", market: "BR", format: "Standard", status: "Trading", managerId: "mgr_ns", opened: "2022-08-20", annual: 2_860_000, growth: 0.126, aov: 101, opc: 1.23, upt: 2.3, margin: 0.487, returns: 0.056, goalFactor: 0.97 },
  { name: "London Seven Dials", market: "GB", format: "Flagship", status: "Trading", managerId: "mgr_ew", opened: "2019-09-28", annual: 11_400_000, growth: -0.02, aov: 149, opc: 1.2, upt: 2, margin: 0.552, returns: 0.062, goalFactor: 1.05, events: { 21: 0.93, 22: 0.9, 23: 0.86 } },
  { name: "Manchester Ancoats", market: "GB", format: "Standard", status: "Trading", managerId: "mgr_ew", opened: "2018-03-10", annual: 3_940_000, growth: 0.077, aov: 116, opc: 1.19, upt: 1.9, margin: 0.526, returns: 0.059, goalFactor: 0.99 },
  { name: "Edinburgh Old Town", market: "GB", format: "Standard", status: "Trading", managerId: "mgr_ew", opened: "2017-07-15", annual: 2_710_000, growth: -0.029, aov: 109, opc: 1.14, upt: 1.8, margin: 0.519, returns: 0.067, goalFactor: 1.03 },
  { name: "Swindon Outlet", market: "GB", format: "Outlet", status: "Trading", managerId: "mgr_ew", opened: "2020-10-24", annual: 2_180_000, growth: 0.058, aov: 79, opc: 1.13, upt: 2.5, margin: 0.371, returns: 0.082, goalFactor: 0.97, returnsTrend: 0.0035 },
  { name: "Munich Glockenbach", market: "DE", format: "Flagship", status: "Trading", managerId: "mgr_lg", opened: "2017-05-20", annual: 8_720_000, growth: 0.07, aov: 143, opc: 1.21, upt: 2.1, margin: 0.546, returns: 0.069, goalFactor: 1.02 },
  { name: "Hamburg Schanze", market: "DE", format: "Standard", status: "Refit", managerId: "mgr_lg", opened: "2015-04-04", annual: 3_840_000, growth: 0.01, aov: 113, opc: 1.16, upt: 1.9, margin: 0.497, returns: 0.073, goalFactor: 1, events: { 22: 0.52, 23: 0.34 } },
  { name: "Paris Marais", market: "FR", format: "Standard", status: "Trading", managerId: "mgr_nv", opened: "2019-11-09", annual: 4_360_000, growth: 0.058, aov: 128, opc: 1.17, upt: 1.8, margin: 0.538, returns: 0.063, goalFactor: 0.98 },
  { name: "Lyon Presqu'île", market: "FR", format: "Standard", status: "Trading", managerId: "mgr_nv", opened: "2021-05-29", annual: 2_630_000, growth: 0.105, aov: 118, opc: 1.18, upt: 1.9, margin: 0.524, returns: 0.057, goalFactor: 0.96 },
  { name: "Chamonix Centre", market: "FR", format: "Standard", status: "Trading", managerId: "mgr_nv", opened: "2015-12-12", annual: 3_480_000, growth: 0.091, aov: 137, opc: 1.15, upt: 1.7, margin: 0.561, returns: 0.051, goalFactor: 0.99 },
  { name: "Madrid Malasaña", market: "ES", format: "Standard", status: "Trading", managerId: "mgr_lo", opened: "2020-06-13", annual: 2_940_000, growth: 0.085, aov: 104, opc: 1.2, upt: 2, margin: 0.509, returns: 0.06, goalFactor: 1 },
  { name: "Barcelona Gràcia", market: "ES", format: "Standard", status: "Pre-opening", managerId: "mgr_lo", opened: null, plannedOpening: "2026-11-14", annual: 0, growth: 0, aov: 104, opc: 1.2, upt: 2, margin: 0.51, returns: 0.06, goalFactor: 0 },
  { name: "Tokyo Shibuya", market: "JP", format: "Flagship", status: "Trading", managerId: "mgr_dk", opened: "2018-10-06", annual: 11_400_000, growth: 0.1, aov: 156, opc: 1.26, upt: 2.2, margin: 0.567, returns: 0.041, goalFactor: 0.95 },
  { name: "Osaka Umeda", market: "JP", format: "Standard", status: "Trading", managerId: "mgr_dk", opened: "2020-09-19", annual: 4_480_000, growth: 0.074, aov: 124, opc: 1.22, upt: 2, margin: 0.541, returns: 0.045, goalFactor: 0.99 },
  { name: "Gotemba Outlet", market: "JP", format: "Outlet", status: "Trading", managerId: "mgr_dk", opened: "2019-07-27", annual: 3_020_000, growth: 0.052, aov: 88, opc: 1.14, upt: 2.6, margin: 0.388, returns: 0.079, goalFactor: 1.01 },
  { name: "Melbourne Fitzroy", market: "AU", format: "Standard", status: "Trading", managerId: "mgr_sc", opened: "2017-08-12", annual: 3_840_000, growth: 0.073, aov: 122, opc: 1.19, upt: 1.9, margin: 0.529, returns: 0.058, goalFactor: 0.98 },
  { name: "Sydney Surry Hills", market: "AU", format: "Standard", status: "Trading", managerId: "mgr_sc", opened: "2022-03-05", annual: 2_360_000, growth: -0.096, aov: 115, opc: 1.15, upt: 1.8, margin: 0.508, returns: 0.064, goalFactor: 1.08, returnsTrend: 0.0068 },
  { name: "Hobart Salamanca", market: "AU", format: "Standard", status: "Trading", managerId: "mgr_sc", opened: "2024-04-13", annual: 1_840_000, growth: 0.21, aov: 110, opc: 1.24, upt: 2, margin: 0.536, returns: 0.048, goalFactor: 0.95 },
]

/** A seeded generator: the same store spreads the same months every load. */
function seeded(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let next = state
    next = Math.imul(next ^ (next >>> 15), next | 1)
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61)
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296
  }
}

/** Month index of an ISO day: 0 is Nov 2024. */
export function monthIndexOf(day: string) {
  const [year, month] = day.split("-").map(Number)
  return (year - 2024) * 12 + (month - 1) - 10
}

const RETURNS_TREND_FROM = 17

function monthsOf(seed: StoreSeed, index: number): (MonthTotals | null)[] {
  const random = seeded(index * 7919 + 13)
  const wobble = (size: number) => 1 + (random() - 0.5) * size
  const openMonth = seed.opened ? monthIndexOf(seed.opened) : MONTH_COUNT
  return Array.from({ length: MONTH_COUNT }, (_, month) => {
    // Draw every month so a store's later months never depend on its opening.
    const noise = [wobble(0.12), wobble(0.06), wobble(0.05), wobble(0.06)]
    const spread = (random() - 0.5) * 0.012
    const returnNoise = (random() - 0.5) * 0.012
    if (month < openMonth || seed.annual === 0) return null
    const fiscal = month % 12
    const year =
      month < FY_START ? seed.annual / (1 + seed.growth) : seed.annual
    // The opening month trades about half of it.
    const opening = month === openMonth ? 0.5 : 1
    const sales =
      ((year * SEASON[fiscal]) / 100) *
      noise[0] *
      opening *
      (seed.events?.[month] ?? 1)
    const orders = Math.max(
      1,
      Math.round(sales / (seed.aov * AOV_SEASON[fiscal] * noise[1]))
    )
    const customers = Math.max(1, Math.round(orders / (seed.opc * noise[2])))
    const units = Math.round(orders * seed.upt * noise[3])
    const margin = seed.margin + MARKDOWN[fiscal] + spread
    const drift =
      seed.returnsTrend && month >= RETURNS_TREND_FROM
        ? seed.returnsTrend * (month - RETURNS_TREND_FROM + 1)
        : 0
    const returnRate = Math.max(0.01, seed.returns + drift + returnNoise)
    return {
      sales: Math.round(sales),
      orders,
      customers,
      units,
      grossProfit: Math.round(sales * margin),
      returnedUnits: Math.round(units * returnRate),
    }
  })
}

/** Further stores, each a format's typical shape with a seeded lean. */
// prettier-ignore
const MORE_STORES: [string, CountryCode, StoreFormat, string, number, string][] = [
  ["Denver LoDo", "US", "Flagship", "mgr_ms", 9_800_000, "2015-08-15"],
  ["Chicago West Loop", "US", "Flagship", "mgr_aj", 10_400_000, "2018-04-21"],
  ["Boulder Pearl Street", "US", "Standard", "mgr_ms", 3_420_000, "2019-06-08"],
  ["Salt Lake Sugar House", "US", "Standard", "mgr_ms", 2_960_000, "2020-03-14"],
  ["Minneapolis North Loop", "US", "Standard", "mgr_aj", 3_180_000, "2018-10-06"],
  ["Atlanta Inman Park", "US", "Standard", "mgr_aj", 2_840_000, "2021-05-22"],
  ["Boston Seaport", "US", "Standard", "mgr_aj", 3_760_000, "2017-09-30"],
  ["Park City Outlet", "US", "Outlet", "mgr_ms", 2_420_000, "2019-11-16"],
  ["Orlando Vineland Outlet", "US", "Outlet", "mgr_aj", 2_710_000, "2018-02-24"],
  ["Camarillo Outlet", "US", "Outlet", "mgr_ms", 2_260_000, "2020-07-11"],
  ["Toronto Yorkville", "CA", "Flagship", "mgr_tp", 8_650_000, "2017-05-13"],
  ["Montreal Plateau", "CA", "Flagship", "mgr_tp", 7_920_000, "2018-09-08"],
  ["Banff Avenue", "CA", "Standard", "mgr_tp", 3_540_000, "2015-06-20"],
  ["Whistler Village", "CA", "Standard", "mgr_tp", 3_280_000, "2017-11-25"],
  ["Ottawa ByWard", "CA", "Standard", "mgr_tp", 2_640_000, "2020-04-04"],
  ["Halifax Waterfront", "CA", "Standard", "mgr_tp", 2_180_000, "2021-08-21"],
  ["Guadalajara Chapultepec", "MX", "Standard", "mgr_ns", 2_120_000, "2023-02-18"],
  ["Querétaro Centro", "MX", "Standard", "mgr_ns", 1_760_000, "2023-09-09"],
  ["Punta Norte Outlet", "MX", "Outlet", "mgr_ns", 1_580_000, "2022-05-14"],
  ["Monterrey Fundidora Outlet", "MX", "Outlet", "mgr_ns", 1_420_000, "2023-11-11"],
  ["Guadalajara Sur Outlet", "MX", "Outlet", "mgr_ns", 1_310_000, "2024-03-23"],
  ["Rio Leblon", "BR", "Standard", "mgr_ns", 2_540_000, "2022-11-05"],
  ["Curitiba Batel", "BR", "Standard", "mgr_ns", 1_980_000, "2023-04-15"],
  ["Porto Alegre Moinhos", "BR", "Standard", "mgr_ns", 1_840_000, "2023-10-21"],
  ["Glasgow Buchanan", "GB", "Flagship", "mgr_ew", 7_640_000, "2018-05-26"],
  ["Bristol Cabot", "GB", "Flagship", "mgr_ew", 7_180_000, "2019-03-30"],
  ["Leeds Victoria", "GB", "Standard", "mgr_ew", 3_120_000, "2017-10-14"],
  ["Keswick Main Street", "GB", "Standard", "mgr_ew", 2_460_000, "2015-04-11"],
  ["Cardiff Morgan Arcade", "GB", "Standard", "mgr_ew", 2_380_000, "2020-09-19"],
  ["Liverpool Bold Street", "GB", "Standard", "mgr_ew", 2_720_000, "2019-12-07"],
  ["Bicester Village Outlet", "GB", "Outlet", "mgr_ew", 2_940_000, "2018-08-18"],
  ["Cheshire Oaks Outlet", "GB", "Outlet", "mgr_ew", 2_310_000, "2021-02-27"],
  ["Berlin Mitte", "DE", "Flagship", "mgr_lg", 9_240_000, "2017-11-18"],
  ["Frankfurt Zeil", "DE", "Flagship", "mgr_lg", 8_120_000, "2019-06-29"],
  ["Cologne Ehrenfeld", "DE", "Standard", "mgr_lg", 2_980_000, "2018-03-17"],
  ["Stuttgart Mitte", "DE", "Standard", "mgr_lg", 3_240_000, "2017-07-08"],
  ["Leipzig Südvorstadt", "DE", "Standard", "mgr_lg", 2_160_000, "2021-04-24"],
  ["Freiburg Altstadt", "DE", "Standard", "mgr_lg", 2_520_000, "2015-10-03"],
  ["Düsseldorf Flingern", "DE", "Standard", "mgr_lg", 2_870_000, "2019-09-14"],
  ["Paris Saint-Germain", "FR", "Standard", "mgr_nv", 4_120_000, "2018-02-10"],
  ["Annecy Vieille Ville", "FR", "Standard", "mgr_nv", 2_960_000, "2015-05-23"],
  ["Grenoble Centre", "FR", "Standard", "mgr_nv", 2_440_000, "2019-10-12"],
  ["Bordeaux Chartrons", "FR", "Standard", "mgr_nv", 2_680_000, "2020-06-27"],
  ["Marseille Vieux-Port", "FR", "Standard", "mgr_nv", 2_580_000, "2021-03-13"],
  ["La Vallée Village Outlet", "FR", "Outlet", "mgr_nv", 2_820_000, "2018-07-07"],
  ["Roppenheim Outlet", "FR", "Outlet", "mgr_nv", 2_140_000, "2020-11-21"],
  ["Miramas Outlet", "FR", "Outlet", "mgr_nv", 1_960_000, "2022-04-09"],
  ["Valencia Ruzafa", "ES", "Standard", "mgr_lo", 2_360_000, "2021-06-05"],
  ["Bilbao Abando", "ES", "Standard", "mgr_lo", 2_480_000, "2019-11-30"],
  ["Sevilla Triana", "ES", "Standard", "mgr_lo", 2_140_000, "2022-02-26"],
  ["Granada Albaicín", "ES", "Standard", "mgr_lo", 1_880_000, "2023-05-20"],
  ["Osaka Shinsaibashi", "JP", "Flagship", "mgr_dk", 9_860_000, "2019-04-13"],
  ["Sapporo Odori", "JP", "Flagship", "mgr_dk", 7_340_000, "2020-10-24"],
  ["Kyoto Shijo", "JP", "Standard", "mgr_dk", 3_960_000, "2018-12-01"],
  ["Nagoya Sakae", "JP", "Standard", "mgr_dk", 3_580_000, "2019-08-17"],
  ["Fukuoka Tenjin", "JP", "Standard", "mgr_dk", 3_220_000, "2021-01-23"],
  ["Yokohama Minatomirai", "JP", "Standard", "mgr_dk", 3_740_000, "2020-05-16"],
  ["Sendai Ichibancho", "JP", "Standard", "mgr_dk", 2_580_000, "2022-07-02"],
  ["Rinku Outlet", "JP", "Outlet", "mgr_dk", 2_760_000, "2020-02-15"],
  ["Karuizawa Outlet", "JP", "Outlet", "mgr_dk", 2_940_000, "2018-06-30"],
  ["Sydney Pitt Street", "AU", "Flagship", "mgr_sc", 8_420_000, "2018-11-10"],
  ["Melbourne Bourke Street", "AU", "Flagship", "mgr_sc", 7_960_000, "2019-05-04"],
  ["Brisbane Queen Street", "AU", "Flagship", "mgr_sc", 6_880_000, "2020-08-29"],
  ["Brisbane Fortitude Valley", "AU", "Standard", "mgr_sc", 2_640_000, "2021-10-16"],
  ["Perth Leederville", "AU", "Standard", "mgr_sc", 2_380_000, "2022-03-19"],
  ["Adelaide Rundle", "AU", "Standard", "mgr_sc", 2_160_000, "2022-09-24"],
]

/** A format's typical basket and margin, leaned per store by its index. */
const FORMAT_SHAPE: Record<
  StoreFormat,
  { aov: number; opc: number; upt: number; margin: number; returns: number }
> = {
  Flagship: { aov: 146, opc: 1.22, upt: 2.1, margin: 0.55, returns: 0.054 },
  Standard: { aov: 116, opc: 1.18, upt: 1.9, margin: 0.524, returns: 0.059 },
  Outlet: { aov: 84, opc: 1.13, upt: 2.4, margin: 0.388, returns: 0.084 },
}

const moreSeedOf = (
  [
    name,
    market,
    format,
    managerId,
    annual,
    opened,
  ]: (typeof MORE_STORES)[number],
  index: number
): StoreSeed => {
  const shape = FORMAT_SHAPE[format]
  const lean = ((index * 37) % 19) - 9
  return {
    name,
    market,
    format,
    status: "Trading",
    managerId,
    opened,
    annual,
    growth: lean / 100 + 0.03,
    aov: Math.round(shape.aov * (1 + lean / 200)),
    opc: shape.opc,
    upt: shape.upt,
    margin: shape.margin + lean / 1000,
    returns: shape.returns + ((index * 11) % 7) / 1000 - 0.003,
    goalFactor: 0.95 + ((index * 13) % 12) / 100,
  }
}

const ALL_SEEDS = [...STORE_SEEDS, ...MORE_STORES.map(moreSeedOf)]

export const STORES: Store[] = ALL_SEEDS.map((seed, index) => {
  const id = storeId(index)
  const store = {
    id,
    name: seed.name,
    market: seed.market,
    format: seed.format,
    status: seed.status,
    managerId: seed.managerId,
    opened: seed.opened,
    plannedOpening: seed.plannedOpening,
    goal:
      seed.goalFactor > 0
        ? Math.round((seed.annual * seed.goalFactor) / 10_000) * 10_000
        : null,
    months: monthsOf(seed, index),
  }
  return { ...store, searchText: searchTextOf(store) }
})

// ── Create and edit ──

/** What the form edits; the goal stays text so an emptied input never snaps to 0. */
export interface StoreDraft {
  name: string
  market: CountryCode
  format: StoreFormat
  status: StoreStatus
  managerId: string
  /** USD; empty is no goal. */
  goal: string
}

export const NEW_STORE_DRAFT: StoreDraft = {
  name: "",
  market: "US",
  format: "Standard",
  status: "Pre-opening",
  managerId: "mgr_ms",
  goal: "",
}

export const draftOf = (store: Store): StoreDraft => ({
  name: store.name,
  market: store.market,
  format: store.format,
  status: store.status,
  managerId: store.managerId,
  goal: store.goal === null ? "" : String(store.goal),
})

/** The edited fields on a record; closed months are never rewritten. */
export function applyDraft(store: Store, draft: StoreDraft): Store {
  const goal = draft.goal.trim()
  const next = {
    ...store,
    name: draft.name.trim(),
    market: draft.market,
    format: draft.format,
    status: draft.status,
    managerId: draft.managerId,
    goal: goal ? Number(goal) : null,
  }
  return { ...next, searchText: searchTextOf(next) }
}

/** A store added from the form has not traded: every month is empty. */
export function storeFromDraft(draft: StoreDraft, index: number): Store {
  const blank: Store = {
    id: storeId(index),
    name: "",
    market: draft.market,
    format: draft.format,
    status: draft.status,
    managerId: draft.managerId,
    opened: null,
    goal: null,
    months: Array.from({ length: MONTH_COUNT }, () => null),
    searchText: "",
  }
  return applyDraft(blank, draft)
}