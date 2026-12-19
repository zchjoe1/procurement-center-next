import {
  INFLOW_ITEMS,
  MONTHS,
  OPENING_BALANCE,
  OUTFLOW_GROUPS,
  OUTFLOW_ITEMS,
  RANGES,
  RESERVE_FLOOR,
  type Granularity,
  type InflowKey,
  type MonthRow,
  type OutflowKey,
  type Range,
  type RangeKey,
} from "./data"

const MONTH_NAMES = [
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
  "Nov",
  "Dec",
]

/** One plotted column: a month or a quarter. Outflow is negative so the bars
 *  hang below zero; the balance is the cash on hand when the period closes. */
export type Period = {
  key: string
  label: string
  caption: string
  inflow: number
  outflow: number
  net: number
  balance: number
  inflows: Record<InflowKey, number>
  outflows: Record<OutflowKey, number>
}

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0)
const sumOf = (record: Record<string, number>) => sum(Object.values(record))

function monthParts(key: string) {
  const [year, month] = key.split("-").map(Number)
  return { year, month: month - 1 }
}

// Every month as a period, with the balance carried forward from the opening.
const MONTH_PERIODS: Period[] = (() => {
  let balance = OPENING_BALANCE
  return MONTHS.map((row: MonthRow) => {
    const { year, month } = monthParts(row.key)
    const inflow = sumOf(row.inflows)
    const outflow = sumOf(row.outflows)
    balance += inflow - outflow
    return {
      key: row.key,
      label: MONTH_NAMES[month],
      caption: `${MONTH_NAMES[month]} ${year}`,
      inflow,
      outflow: -outflow,
      net: inflow - outflow,
      balance,
      inflows: row.inflows,
      outflows: row.outflows,
    }
  })
})()

export const rangeOf = (key: RangeKey): Range =>
  RANGES.find((range) => range.value === key) ?? RANGES[RANGES.length - 1]

/** The months a range keeps, the months it is compared with, and the cash on
 *  hand the day it opens. */
function windowOf(key: RangeKey) {
  const range = rangeOf(key)
  const start = MONTH_PERIODS.length - range.months
  const priorStart = start - range.back
  return {
    months: MONTH_PERIODS.slice(start),
    prior: MONTH_PERIODS.slice(priorStart, priorStart + range.months),
    opening: start > 0 ? MONTH_PERIODS[start - 1].balance : OPENING_BALANCE,
  }
}

function addRecords<K extends string>(
  a: Record<K, number>,
  b: Record<K, number>
) {
  const total = { ...a }
  for (const key of Object.keys(b) as K[]) total[key] = a[key] + b[key]
  return total
}

/** The plotted periods: the window's months, or its calendar quarters. */
export function periodsOf(key: RangeKey, granularity: Granularity): Period[] {
  const { months } = windowOf(key)
  if (granularity === "month") return months
  const quarters = new Map<string, Period>()
  for (const month of months) {
    const { year, month: index } = monthParts(month.key)
    const quarterKey = `Q${Math.floor(index / 3) + 1} ${year}`
    const current = quarters.get(quarterKey)
    quarters.set(
      quarterKey,
      current
        ? {
            ...current,
            inflow: current.inflow + month.inflow,
            outflow: current.outflow + month.outflow,
            net: current.net + month.net,
            balance: month.balance,
            inflows: addRecords(current.inflows, month.inflows),
            outflows: addRecords(current.outflows, month.outflows),
          }
        : {
            ...month,
            key: quarterKey,
            label: `${quarterKey.slice(0, 2)} ${String(year).slice(2)}`,
            caption: quarterKey,
          }
    )
  }
  return [...quarters.values()]
}

/** One waterfall column on an axis indexed to the window's opening: a period's
 *  net flow floating between two cumulative changes, or the closing column. */
export type BridgeStep = {
  key: string
  label: string
  caption: string
  kind: "step" | "close"
  /** The bar as change since the window opened, low end first. */
  range: [number, number]
  /** The change since opening where the column ends; the connector runs on it. */
  level: number
  /** Real balances before and after, for the tooltip. */
  from: number
  to: number
}

/** The cash bridge for a range: every period's net flow, then the net change. */
export function bridgeOf(key: RangeKey, granularity: Granularity) {
  const { opening } = windowOf(key)
  const periods = periodsOf(key, granularity)
  const closing = periods[periods.length - 1].balance
  const column = (
    step: Omit<BridgeStep, "range" | "level">,
    start: number
  ): BridgeStep => {
    const end = step.to - opening
    return {
      ...step,
      range: [Math.min(start, end), Math.max(start, end)],
      level: end,
    }
  }
  const steps = periods.map((period) => {
    const from = period.balance - period.net
    return column(
      {
        key: period.key,
        label: period.label,
        caption: period.caption,
        kind: "step",
        from,
        to: period.balance,
      },
      from - opening
    )
  })
  const close = column(
    {
      key: "close",
      label: "Close",
      caption: `Closing, ${periods[periods.length - 1].caption}`,
      kind: "close",
      from: opening,
      to: closing,
    },
    0
  )
  return { opening, steps: [...steps, close] }
}

/** "Oct 2025 to Sep 2026", or "Apr to Sep 2026" inside one year. */
export function windowCaption(key: RangeKey) {
  const { months } = windowOf(key)
  const first = monthParts(months[0].key)
  const last = monthParts(months[months.length - 1].key)
  const from =
    first.year === last.year
      ? MONTH_NAMES[first.month]
      : `${MONTH_NAMES[first.month]} ${first.year}`
  return `${from} to ${MONTH_NAMES[last.month]} ${last.year}`
}

/** The KPI strip's figures for a range, each against its prior window. */
export function statsOf(key: RangeKey) {
  const { months, prior, opening } = windowOf(key)
  const first = monthParts(months[0].key)
  const closing = months[months.length - 1].balance
  const cashIn = sum(months.map((month) => month.inflow))
  const cashOut = -sum(months.map((month) => month.outflow))
  const net = cashIn - cashOut
  const priorNet = sum(prior.map((month) => month.net))
  const burn = cashOut / months.length
  const priorBurn = -sum(prior.map((month) => month.outflow)) / prior.length
  // Cover is read at the latest month's burn, as the Dashboard's Cash Runway
  // reads it, so the two pages give one figure for the same month.
  const latestBurn = -months[months.length - 1].outflow
  const lowMonth = months.reduce((lowest, month) =>
    month.balance < lowest.balance ? month : lowest
  )
  const openedOn = `${MONTH_NAMES[first.month]} 1, ${first.year}`
  // The opening counts too, so the low never reads above where the window began.
  const low =
    opening < lowMonth.balance
      ? { balance: opening, when: openedOn }
      : { balance: lowMonth.balance, when: lowMonth.caption }
  return {
    opening,
    openedOn,
    closing,
    closingChange: ((closing - opening) / opening) * 100,
    cashIn,
    cashOut,
    net,
    priorNet,
    netDelta: net - priorNet,
    burn,
    burnChange: ((burn - priorBurn) / priorBurn) * 100,
    latestBurn,
    cover: closing / latestBurn,
    low,
    headroom: low.balance - RESERVE_FLOOR,
  }
}

export type CashflowStats = ReturnType<typeof statsOf>

export type BreakdownLine = { key: string; label: string; amount: number }

/** Each side over the window, largest first: inflow items, outflow groups. */
export function breakdownOf(key: RangeKey) {
  const { months } = windowOf(key)
  const lines = (
    rows: { key: string; label: string; of: (month: Period) => number }[]
  ): BreakdownLine[] =>
    rows
      .map((row) => ({
        key: row.key,
        label: row.label,
        amount: sum(months.map(row.of)),
      }))
      .sort((a, b) => b.amount - a.amount)
  return {
    inflows: lines(
      INFLOW_ITEMS.map((item) => ({
        ...item,
        of: (month) => month.inflows[item.key],
      }))
    ),
    outflows: lines(
      OUTFLOW_GROUPS.map((group) => ({
        key: group.key,
        label: group.label,
        of: (month) => sum(group.items.map((item) => month.outflows[item])),
      }))
    ),
  }
}

// ── Formatting ──

// A true minus sign: wider than a hyphen, so it never reads as a dot.
const MINUS = "\u2212"

/** $2.14M, $552K or $640; a negative amount leads with a minus. */
export function formatMoney(value: number) {
  const sign = value < 0 ? MINUS : ""
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}K`
  return `${sign}$${Math.round(abs)}`
}

/** A change: a plus on gains, the minus of formatMoney on losses. */
export const formatSigned = (value: number) =>
  value > 0 ? `+${formatMoney(value)}` : formatMoney(value)

/** Axis ticks drop trailing zeros: $800K, -$400K, $2M, $1.5M. */
export function formatTick(value: number) {
  const sign = value < 0 ? MINUS : ""
  const abs = Math.abs(value)
  if (abs >= 1_000_000)
    return `${sign}$${Number((abs / 1_000_000).toFixed(1))}M`
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}K`
  return `$${abs}`
}

/** "$98K over" or "$40K under", for a balance against the reserve floor. */
export const reserveGap = (headroom: number) =>
  `${formatMoney(Math.abs(headroom))} ${headroom >= 0 ? "over" : "under"}`

/** A change since opening on the waterfall axis: +$200K, 0, -$200K. */
export const formatChange = (value: number) =>
  value > 0 ? `+${formatTick(value)}` : value < 0 ? formatTick(value) : "0"

export const formatPercent = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? MINUS : ""}${Math.abs(value).toFixed(1)}%`

// ── Exports ──

const TABLE_HEAD = [
  "period",
  ...INFLOW_ITEMS.map((item) => item.key),
  "cash_in",
  ...OUTFLOW_ITEMS.map((item) => item.key),
  "cash_out",
  "net_flow",
  "closing_balance",
]

/** Every period in view with its line items, comma or tab separated. */
export function tableOf(periods: Period[], separator: "," | "\t") {
  const rows = periods.map((period) =>
    [
      period.caption,
      ...INFLOW_ITEMS.map((item) => period.inflows[item.key]),
      period.inflow,
      ...OUTFLOW_ITEMS.map((item) => period.outflows[item.key]),
      -period.outflow,
      period.net,
      period.balance,
    ].join(separator)
  )
  return [TABLE_HEAD.join(separator), ...rows].join("\n")
}

/** A plain sentence summary of the window for a chat or a status update. */
export function summaryOf(key: RangeKey) {
  const range = rangeOf(key)
  const stats = statsOf(key)
  return [
    `Cash flow, ${range.label.toLowerCase()} (${windowCaption(key)}):`,
    `${formatMoney(stats.cashIn)} in, ${formatMoney(stats.cashOut)} out,`,
    `net ${formatSigned(stats.net)} against ${formatSigned(stats.priorNet)} ${range.prior}.`,
    `Closing cash ${formatMoney(stats.closing)}, gross burn ${formatMoney(stats.burn)} a month`,
    `on average (${stats.cover.toFixed(1)} months of cover at the latest`,
    `month's ${formatMoney(stats.latestBurn)}).`,
    `Low point ${formatMoney(stats.low.balance)} on ${stats.low.when},`,
    `${reserveGap(stats.headroom)} the ${formatTick(RESERVE_FLOOR)} reserve.`,
  ].join(" ")
}
