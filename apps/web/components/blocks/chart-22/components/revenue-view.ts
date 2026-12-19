import {
  DAY_MS,
  DAYS,
  rangeOf,
  TODAY_SHARE,
  type CompareKey,
  type Mode,
  type RangeKey,
  type ViewState,
} from "./data"
import { changeOf } from "./format"

export type Totals = {
  net: number
  subscriptions: number
  oneTime: number
  orders: number
}

/** One plotted bucket, a day or a calendar month, beside its baseline. */
export type Point = {
  key: string
  start: number
  unit: "day" | "month"
  /** The bucket holding today, booked only up to the demo clock. */
  open: boolean
  period: Totals
  running: Totals
  compareStart: number
  /** The baseline bucket, cut to the same elapsed time when this one is open. */
  compare: Totals
  compareRunning: Totals
}

export type PlotRow = {
  key: string
  net: number
  subscriptions: number
  oneTime: number
  compare: number
  point: Point
}

const ZERO: Totals = { net: 0, subscriptions: 0, oneTime: 0, orders: 0 }
const LAST = DAYS.length - 1
const indexOf = (time: number) => Math.round((time - DAYS[0].time) / DAY_MS)

/** Day indexes, inclusive, and the bucket's first day. */
type Span = { start: number; from: number; to: number }

/** DAYS[from..to] summed; the last day counts only `lastShare` of itself. */
function sumDays(from: number, to: number, lastShare = 1): Totals {
  let subscriptions = 0
  let oneTime = 0
  let orders = 0
  // Days before the ledger starts count as zero, so a short history reads as
  // a new baseline instead of failing.
  for (let index = Math.max(0, from); index <= to; index += 1) {
    const day = DAYS[index]
    const weight = index === to ? lastShare : 1
    subscriptions += day.subscriptions * weight
    oneTime += day.oneTime * weight
    orders += day.orders * weight
  }
  return { net: subscriptions + oneTime, subscriptions, oneTime, orders }
}

const add = (a: Totals, b: Totals): Totals => ({
  net: a.net + b.net,
  subscriptions: a.subscriptions + b.subscriptions,
  oneTime: a.oneTime + b.oneTime,
  orders: a.orders + b.orders,
})

function spansOf(range: RangeKey): Span[] {
  const { unit, count } = rangeOf(range)
  if (unit === "day") {
    return Array.from({ length: count }, (_, offset) => {
      const back = count - 1 - offset
      return {
        start: DAYS[LAST].time - back * DAY_MS,
        from: LAST - back,
        to: LAST - back,
      }
    })
  }
  const today = new Date(DAYS[LAST].time)
  const year = today.getUTCFullYear()
  const month = today.getUTCMonth()
  return Array.from({ length: count }, (_, offset) => {
    const start = Date.UTC(year, month - count + 1 + offset, 1)
    const next = Date.UTC(year, month - count + 2 + offset, 1)
    return {
      start,
      from: indexOf(start),
      to: Math.min(indexOf(next) - 1, LAST),
    }
  })
}

/** A day shifts back one range or 52 weeks, so weekdays line up; a month
 *  shifts back a year, which is also the previous 12 months. */
function baselineOf(span: Span, range: RangeKey, compare: CompareKey): Span {
  const { unit, count } = rangeOf(range)
  if (unit === "day") {
    const shift = compare === "lastYear" ? 364 : count
    return {
      start: span.start - shift * DAY_MS,
      from: span.from - shift,
      to: span.to - shift,
    }
  }
  const date = new Date(span.start)
  const start = Date.UTC(date.getUTCFullYear() - 1, date.getUTCMonth(), 1)
  const from = indexOf(start)
  const last =
    indexOf(Date.UTC(date.getUTCFullYear() - 1, date.getUTCMonth() + 1, 1)) - 1
  // The open month compares day for day, up to the same hour.
  const to =
    span.to === LAST ? Math.min(from + (span.to - span.from), last) : last
  return { start, from, to }
}

/** 12 months has one baseline; last year folds into the previous period. */
export const compareOf = (view: Pick<ViewState, "range" | "compare">) =>
  rangeOf(view.range).unit === "month" ? "previous" : view.compare

// Seven views at most, so each is built once and kept.
const POINTS = new Map<string, Point[]>()

/** One array per view, so the strip and the plot share it and a re-render
 *  never hands Recharts new data. */
export function pointsOf(range: RangeKey, compare: CompareKey): Point[] {
  const key = `${range}:${compare}`
  let points = POINTS.get(key)
  if (!points) {
    points = buildPoints(range, compare)
    POINTS.set(key, points)
  }
  return points
}

function buildPoints(range: RangeKey, compare: CompareKey): Point[] {
  const { unit } = rangeOf(range)
  let running = ZERO
  let compareRunning = ZERO
  return spansOf(range).map((span) => {
    const open = span.to === LAST
    const baseline = baselineOf(span, range, compare)
    const period = sumDays(span.from, span.to)
    const prior = sumDays(baseline.from, baseline.to, open ? TODAY_SHARE : 1)
    running = add(running, period)
    compareRunning = add(compareRunning, prior)
    return {
      key: new Date(span.start).toISOString().slice(0, unit === "day" ? 10 : 7),
      start: span.start,
      unit,
      open,
      period,
      running,
      compareStart: baseline.start,
      compare: prior,
      compareRunning,
    }
  })
}

/** The plotted values: each bucket, or the running total through it. */
export const rowsOf = (points: Point[], mode: Mode): PlotRow[] =>
  points.map((point) => {
    const value = mode === "cumulative" ? point.running : point.period
    const baseline =
      mode === "cumulative" ? point.compareRunning : point.compare
    return {
      key: point.key,
      net: value.net,
      subscriptions: value.subscriptions,
      oneTime: value.oneTime,
      compare: baseline.net,
      point,
    }
  })

export type Summary = {
  totals: Totals
  baseline: Totals
  change: Record<keyof Totals, number | null>
  /** The biggest one-time bucket in the range. */
  peak: Point
}

/** The range's totals against the baseline, which ends at the same hour. */
export function summaryOf(points: Point[]): Summary {
  const last = points[points.length - 1]
  const totals = last.running
  const baseline = last.compareRunning
  const peak = points.reduce((best, point) =>
    point.period.oneTime > best.period.oneTime ? point : best
  )
  return {
    totals,
    baseline,
    change: {
      net: changeOf(totals.net, baseline.net),
      subscriptions: changeOf(totals.subscriptions, baseline.subscriptions),
      oneTime: changeOf(totals.oneTime, baseline.oneTime),
      orders: changeOf(totals.orders, baseline.orders),
    },
    peak,
  }
}

/** Buckets between date labels, counted back from the last, so each range
 *  shows four to seven labels and they fit at 390px. */
const TICK_STEP: Record<RangeKey, number> = {
  "7d": 1,
  "30d": 7,
  "90d": 21,
  "12m": 2,
}

export const tickKeysOf = (points: Point[], range: RangeKey) =>
  points
    .filter((_, index) => (points.length - 1 - index) % TICK_STEP[range] === 0)
    .map((point) => point.key)