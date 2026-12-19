export const DAY_MS = 86_400_000
/** The demo clock: today's revenue counts up to this instant. */
export const AS_OF = Date.parse("2026-10-16T14:20:00Z")
/** Midnight UTC of the open day, the last day of every range. */
const TODAY = AS_OF - (AS_OF % DAY_MS)
/** The share of today already booked. */
export const TODAY_SHARE = (AS_OF - TODAY) / DAY_MS
const FIRST_DAY = Date.UTC(2024, 10, 1)

// ── Types ──

/** One day of revenue in dollars; the last day is still open. */
export type DayRevenue = {
  time: number
  subscriptions: number
  oneTime: number
  orders: number
}

export type RangeKey = "7d" | "30d" | "90d" | "12m"
export type CompareKey = "previous" | "lastYear"
/** Each bucket on its own, or the running total across the range. */
export type Mode = "period" | "cumulative"
export type SeriesKey = "net" | "subscriptions" | "oneTime" | "compare"

export type ViewState = {
  range: RangeKey
  compare: CompareKey
  mode: Mode
  shown: SeriesKey[]
}

// ── Catalog maps ──

export const RANGES = [
  { key: "7d", label: "7D", caption: "last 7 days", unit: "day", count: 7 },
  { key: "30d", label: "30D", caption: "last 30 days", unit: "day", count: 30 },
  { key: "90d", label: "90D", caption: "last 90 days", unit: "day", count: 90 },
  {
    key: "12m",
    label: "12M",
    caption: "last 12 months",
    unit: "month",
    count: 12,
  },
] as const satisfies readonly {
  key: RangeKey
  label: string
  caption: string
  unit: "day" | "month"
  count: number
}[]

type Range = (typeof RANGES)[number]

export const rangeOf = (key: RangeKey): Range =>
  RANGES.find((range) => range.key === key) ?? RANGES[1]

export const COMPARES = [
  {
    value: "previous",
    label: "Previous period",
    phrase: "the previous period",
  },
  { value: "lastYear", label: "Last year", phrase: "last year" },
] as const satisfies readonly {
  value: CompareKey
  label: string
  phrase: string
}[]

export const compareMeta = (key: CompareKey) =>
  COMPARES.find((item) => item.value === key) ?? COMPARES[0]

/** Legend order; the baseline is last because it follows net revenue. */
export const SERIES_ORDER: SeriesKey[] = [
  "net",
  "subscriptions",
  "oneTime",
  "compare",
]

export const DEFAULT_VIEW: ViewState = {
  range: "30d",
  compare: "previous",
  mode: "period",
  shown: SERIES_ORDER,
}

// ── Data ──

/** A seeded generator, so every load draws the same two years. */
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

// One-time sales by weekday (Sunday first) and by month.
const WEEKDAY_SHARE = [0.42, 1.12, 1.18, 1.16, 1.1, 0.96, 0.48]
const MONTH_SHARE = [
  0.94, 0.98, 1.08, 1.02, 1, 1.04, 0.92, 0.88, 1.06, 1.08, 1.12, 0.8,
]

/** Subscriptions grow steadily and bunch on the 1st, when invoices go out;
 *  one-time sales follow the work week, the season and the odd large deal. */
function buildDays(): DayRevenue[] {
  const random = seeded(2214)
  const wobble = () => random() + random() - 1
  const days: DayRevenue[] = []
  for (let time = FIRST_DAY; time <= TODAY; time += DAY_MS) {
    const date = new Date(time)
    const years = (time - FIRST_DAY) / (365 * DAY_MS)
    const dayOfMonth = date.getUTCDate()
    const renewals = dayOfMonth === 1 ? 1.75 : dayOfMonth === 2 ? 1.2 : 0.965
    const deal = random() < 0.04 ? 2.4 : 1
    const subscriptions =
      8000 * 1.29 ** years * renewals * (1 + 0.04 * wobble())
    const oneTime =
      4100 *
      1.15 ** years *
      WEEKDAY_SHARE[date.getUTCDay()] *
      MONTH_SHARE[date.getUTCMonth()] *
      deal *
      (1 + 0.24 * wobble())
    const orders = subscriptions / 290 + (oneTime / 610) * (1 + 0.12 * wobble())
    // Today holds only what has landed by the demo clock.
    const booked = time === TODAY ? TODAY_SHARE : 1
    days.push({
      time,
      subscriptions: Math.round(subscriptions * booked),
      oneTime: Math.round(oneTime * booked),
      orders: Math.round(orders * booked),
    })
  }
  return days
}

export const DAYS = buildDays()