import type { ChartConfig } from "@/components/ui/chart"

/**
 * Margin's operating cash, in the shape ReUI chart-21 reads, on the
 * Dashboard's figures. The months run to October 2026, the last month closed
 * on the demo's Nov 04, 2026; November is under way, so it has no column.
 * From November 2025:
 * - cash in from subscriptions and services is the month's net revenue, as
 *   the KPI row books it (../../dashboard/components/kpi/data.ts), split as
 *   the revenue chart splits it (../../dashboard/components/revenue/data.tsx):
 *   Growth, Starter and Scale are subscriptions, Onboarding Pack and Advisory
 *   Retainer services. The chart's months are June to October; before June
 *   the split is its 29.6% services share. Past-due balances hold between
 *   $31K and $46K, so collection timing is left out;
 * - cash out is the KPI row's burn;
 * - each closing balance is the KPI row's cash, so its Cash Runway tile and
 *   this page read one set of figures.
 * Revenue runs close to burn, so the operating months net to a few thousand
 * either way; interest on the reserve keeps the year a little ahead.
 * cash-flow.test.tsx holds every tie.
 */

/** Cash on hand on Nov 1, 2024, before the first month below. */
export const OPENING_BALANCE = 2_494_850
/** The minimum cash the treasury policy keeps on hand. */
export const RESERVE_FLOOR = 2_200_000

export const INFLOW_ITEMS = [
  { key: "subscriptions", label: "Subscriptions" },
  { key: "services", label: "Services" },
  { key: "interest", label: "Interest" },
] as const

export const OUTFLOW_ITEMS = [
  { key: "payroll", label: "Payroll" },
  { key: "vendors", label: "Vendors" },
  { key: "office", label: "Rent and Office" },
  { key: "marketing", label: "Marketing" },
  { key: "taxes", label: "Taxes" },
] as const

export type InflowKey = (typeof INFLOW_ITEMS)[number]["key"]
export type OutflowKey = (typeof OUTFLOW_ITEMS)[number]["key"]

/** The breakdown folds the five outflow items into three categories; exports
 *  keep every item. */
export const OUTFLOW_GROUPS = [
  { key: "payroll", label: "Payroll", items: ["payroll"] },
  { key: "vendors", label: "Vendors", items: ["vendors"] },
  {
    key: "overhead",
    label: "Overhead and Tax",
    items: ["office", "marketing", "taxes"],
  },
] as const satisfies readonly {
  key: string
  label: string
  items: readonly OutflowKey[]
}[]

export type MonthRow = {
  /** ISO month, e.g. "2026-08". */
  key: string
  inflows: Record<InflowKey, number>
  outflows: Record<OutflowKey, number>
}

// $ thousands a month, in INFLOW_ITEMS then OUTFLOW_ITEMS order; revenue to
// the dollar, so up to two decimals.
// prettier-ignore
const MONTHLY: [string, number, number, number, number, number, number, number, number][] = [
  ["2024-11", 56.00, 24.00, 10, 62, 19, 8, 14, 0],
  ["2024-12", 58.80, 25.20, 10, 62, 19, 8, 15, 0],
  ["2025-01", 55.30, 23.70, 10, 64, 19, 8, 10, 5],
  ["2025-02", 57.40, 24.60, 10, 64, 19, 8, 15, 0],
  ["2025-03", 60.90, 26.10, 10, 64, 19, 8, 16, 0],
  ["2025-04", 64.40, 27.60, 10, 65, 20, 8, 11, 5],
  ["2025-05", 67.20, 28.80, 10, 66, 20, 8, 16, 0],
  ["2025-06", 69.30, 29.70, 10, 67, 20, 8, 12, 5],
  ["2025-07", 67.90, 29.10, 10, 68, 20, 8, 17, 0],
  ["2025-08", 68.60, 29.40, 10, 69, 21, 8, 17, 0],
  ["2025-09", 66.50, 28.50, 10, 70, 21, 8, 13, 5],
  ["2025-10", 64.40, 27.60, 10, 71, 21, 8, 19, 0],
  ["2025-11", 69.34, 29.16, 10, 73, 22, 8, 18, 0],
  ["2025-12", 73.36, 30.84, 10, 73, 22, 9, 18, 0],
  ["2026-01", 68.22, 28.68, 10, 74, 22, 9, 12, 7],
  ["2026-02", 71.32, 29.98, 10, 74, 22, 9, 19, 0],
  ["2026-03", 76.52, 32.18, 10, 75, 22, 9, 19, 0],
  ["2026-04", 82.65, 34.75, 10, 76, 23, 9, 11, 7],
  ["2026-05", 92.36, 38.84, 10, 76, 23, 9, 19, 0],
  ["2026-06", 96.73, 41.07, 10, 76, 23, 9, 12, 7],
  ["2026-07", 92.79, 39.21, 10, 77, 23, 9, 20, 0],
  ["2026-08", 93.21, 39.19, 10, 77, 23, 9, 20, 0],
  ["2026-09", 88.05, 36.85, 10, 78, 23, 9, 13, 7],
  ["2026-10", 80.37, 33.48, 10, 78, 23, 9, 20, 0],
]

/** $ thousands to whole dollars, so 137.8 is 137,800 and never 137,799.99. */
const dollars = (thousands: number) => Math.round(thousands * 1000)

export const MONTHS: MonthRow[] = MONTHLY.map(
  ([key, subscriptions, services, interest, ...out]) => ({
    key,
    inflows: {
      subscriptions: dollars(subscriptions),
      services: dollars(services),
      interest: dollars(interest),
    },
    outflows: {
      payroll: dollars(out[0]),
      vendors: dollars(out[1]),
      office: dollars(out[2]),
      marketing: dollars(out[3]),
      taxes: dollars(out[4]),
    },
  })
)

export type RangeKey = "6m" | "ytd" | "12m"

/** A window ending on the newest month; its prior window sits `back` months
 *  earlier, so year to date compares against the same months last year. */
export const RANGES = [
  {
    value: "6m",
    label: "Last 6 months",
    trigger: "6 months",
    months: 6,
    back: 6,
    prior: "in the prior 6 months",
  },
  {
    value: "ytd",
    label: "Year to date",
    trigger: "Year to date",
    months: 10,
    back: 12,
    prior: "a year earlier",
  },
  {
    value: "12m",
    label: "Last 12 months",
    trigger: "12 months",
    months: 12,
    back: 12,
    prior: "in the prior 12 months",
  },
] as const satisfies readonly {
  value: RangeKey
  label: string
  trigger: string
  months: number
  back: number
  prior: string
}[]

export type Range = (typeof RANGES)[number]

export type Granularity = "month" | "quarter"

export const GRANULARITIES = [
  { value: "month", label: "Monthly" },
  { value: "quarter", label: "Quarterly" },
] as const satisfies readonly { value: Granularity; label: string }[]

export type ViewKey = "flows" | "waterfall"

export const VIEWS = [
  { value: "flows", label: "Flows", detail: "In, out and balance" },
  { value: "waterfall", label: "Waterfall", detail: "Opening to closing" },
] as const satisfies readonly {
  value: ViewKey
  label: string
  detail: string
}[]

export type SeriesKey = "inflow" | "outflow" | "net" | "balance"
export type LayerKey = SeriesKey | "reserve"
export type Layers = Record<LayerKey, boolean>

export const LAYERS = [
  { key: "inflow", label: "Cash In" },
  { key: "outflow", label: "Cash Out" },
  { key: "net", label: "Net Flow" },
  { key: "balance", label: "Cash Balance" },
  { key: "reserve", label: "Reserve Floor" },
] as const satisfies readonly { key: LayerKey; label: string }[]

export const SERIES_KEYS: SeriesKey[] = ["inflow", "outflow", "net", "balance"]

/** The one layer the waterfall draws; the rest apply to Flows only. */
export const WATERFALL_LAYERS: LayerKey[] = ["reserve"]

/** The waterfall's own key: the steps by direction, then the net column. */
export const BRIDGE_KEYS = [
  { key: "rise", label: "Increase" },
  { key: "fall", label: "Decrease" },
  { key: "close", label: "Net Change" },
] as const satisfies readonly { key: string; label: string }[]

export const DEFAULT_VIEW: ViewKey = "flows"
export const DEFAULT_RANGE: RangeKey = "12m"
export const DEFAULT_GRANULARITY: Granularity = "month"
export const DEFAULT_LAYERS: Layers = {
  inflow: true,
  outflow: true,
  net: true,
  balance: true,
  reserve: true,
}

// Teal, rose and violet pass the palette checks in both modes; light's softer
// rose-400 leans on position and the legend for colour vision, dark keeps 500.
export const chartConfig = {
  inflow: {
    label: "Cash In",
    theme: { light: "var(--color-teal-500)", dark: "var(--color-teal-600)" },
  },
  outflow: {
    label: "Cash Out",
    theme: { light: "var(--color-rose-400)", dark: "var(--color-rose-500)" },
  },
  net: { label: "Net Flow", color: "var(--foreground)" },
  balance: {
    label: "Cash Balance",
    theme: {
      light: "var(--color-violet-500)",
      dark: "var(--color-violet-500)",
    },
  },
  rise: {
    label: "Increase",
    theme: { light: "var(--color-teal-500)", dark: "var(--color-teal-600)" },
  },
  fall: {
    label: "Decrease",
    theme: { light: "var(--color-rose-400)", dark: "var(--color-rose-500)" },
  },
} satisfies ChartConfig
