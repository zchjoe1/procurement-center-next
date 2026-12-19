import { RANGES, YEAR, type RangeKey } from "./data"

/** One plotted close: the balance, the benchmark rebased to the range's
 *  opening balance, and what the tooltip reads beside them. */
export type BalanceRow = {
  /** The category key: the close's ISO date. */
  key: string
  time: number
  balance: number
  benchmark: number
  /** The range's average close, the same on every row: a flat series that
   *  moves with the line when the range changes. */
  average: number
  /** Against the previous close; null on the first day of the year. */
  dayChange: number | null
  dayChangeRatio: number | null
  sinceStart: number
  sinceStartRatio: number
  marker: "high" | "low" | null
}

export type RangeStats = {
  open: number
  close: number
  change: number
  changeRatio: number
  benchmarkRatio: number
  high: { value: number; time: number }
  low: { value: number; time: number }
  average: number
  bestDay: { value: number; time: number } | null
  /** The deepest fall from a running peak, as a negative ratio. */
  drawdown: { ratio: number; peakTime: number; troughTime: number }
  days: number
}

export const rangeOf = (key: RangeKey) =>
  RANGES.find((range) => range.value === key) ?? RANGES[0]

/** The range's closes, today's at the latest quote. */
export function rangeRows(key: RangeKey, quote: number): BalanceRow[] {
  const from = rangeOf(key).from
  const first = YEAR.findIndex((day) => day.time >= from)
  const closes = YEAR.map((day, index) =>
    index === YEAR.length - 1 ? { ...day, balance: quote } : day
  )
  const days = closes.slice(first)
  const open = days[0]
  const balances = days.map((day) => day.balance)
  const high = balances.indexOf(Math.max(...balances))
  const low = balances.indexOf(Math.min(...balances))
  const average =
    balances.reduce((total, balance) => total + balance, 0) / balances.length
  return days.map((day, offset) => {
    const previous = closes[first + offset - 1]
    const dayChange = previous ? day.balance - previous.balance : null
    return {
      key: new Date(day.time).toISOString().slice(0, 10),
      time: day.time,
      balance: day.balance,
      benchmark:
        Math.round(open.balance * (day.benchmark / open.benchmark) * 100) / 100,
      average,
      dayChange,
      dayChangeRatio:
        previous && dayChange !== null ? dayChange / previous.balance : null,
      sinceStart: day.balance - open.balance,
      sinceStartRatio: day.balance / open.balance - 1,
      marker: offset === high ? "high" : offset === low ? "low" : null,
    }
  })
}

/** The figures the header and the stat strip read off the range. */
export function rangeStats(rows: BalanceRow[]): RangeStats {
  const open = rows[0]
  const close = rows[rows.length - 1]
  let high = open
  let low = open
  let best: BalanceRow | null = null
  let peak = open
  let drawdown = { ratio: 0, peakTime: open.time, troughTime: open.time }
  for (const row of rows) {
    if (row.balance > high.balance) high = row
    if (row.balance < low.balance) low = row
    if (row.balance > peak.balance) peak = row
    const fall = row.balance / peak.balance - 1
    if (fall < drawdown.ratio)
      drawdown = { ratio: fall, peakTime: peak.time, troughTime: row.time }
    if (
      row !== open &&
      row.dayChange !== null &&
      row.dayChange > (best?.dayChange ?? 0)
    )
      best = row
  }
  return {
    open: open.balance,
    close: close.balance,
    change: close.balance - open.balance,
    changeRatio: close.balance / open.balance - 1,
    benchmarkRatio: close.benchmark / open.benchmark - 1,
    high: { value: high.balance, time: high.time },
    low: { value: low.balance, time: low.time },
    average: open.average,
    bestDay:
      best?.dayChange != null
        ? { value: best.dayChange, time: best.time }
        : null,
    drawdown,
    days: rows.length,
  }
}

/** USD steps for the value axis, from the finest. */
const STEPS = [100, 200, 250, 500, 1000, 2000, 2500, 5000]
/** At most this many intervals, so the labels stay apart. */
const MAX_INTERVALS = 5

/** The tightest round ticks around the plotted values, with room above the
 *  high marker and below the low one for their labels. */
export function valueAxis(rows: BalanceRow[], withBenchmark: boolean) {
  const values = rows.flatMap((row) =>
    withBenchmark ? [row.balance, row.benchmark] : [row.balance]
  )
  const top = Math.max(...values)
  const bottom = Math.min(...values)
  // About a tenth of the plot each way: room for a marker label's line.
  const pad = Math.max((top - bottom) * 0.1, 50)
  let best: { low: number; high: number; step: number } | null = null
  for (const step of STEPS) {
    const low = Math.floor((bottom - pad) / step) * step
    const high = Math.ceil((top + pad) / step) * step
    if ((high - low) / step > MAX_INTERVALS) continue
    if (!best || high - low < best.high - best.low) best = { low, high, step }
  }
  const { low, high, step } = best ?? {
    low: Math.floor(bottom),
    high: Math.ceil(top),
    step: Math.ceil(top) - Math.floor(bottom),
  }
  const ticks: number[] = []
  for (let tick = low; tick <= high; tick += step) ticks.push(tick)
  const domain: [number, number] = [low, high]
  return { domain, ticks }
}

/** Date ticks: month starts on the long ranges, every few closes on the
 *  short ones, counted back from today so the last close is labelled. */
export function dateTicks(rows: BalanceRow[], key: RangeKey) {
  if (key === "ytd" || key === "1y") {
    return rows
      .filter(
        (row, index) =>
          index > 0 &&
          new Date(row.time).getUTCMonth() !==
            new Date(rows[index - 1].time).getUTCMonth()
      )
      .map((row) => row.key)
  }
  const every = key === "1m" ? 5 : 10
  return rows
    .filter((_, index) => (rows.length - 1 - index) % every === 0)
    .map((row) => row.key)
}