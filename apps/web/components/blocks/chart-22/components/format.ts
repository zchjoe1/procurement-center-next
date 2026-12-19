import { AS_OF } from "./data"

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})

const usdCompact = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
})

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })

const dayMonth = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})

const weekdayDay = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})

const weekdayDayYear = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

const weekday = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
})

const monthShort = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
})

const monthYear = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})

const pad = (value: number) => String(value).padStart(2, "0")

const formatUsd = (value: number) => usd.format(Math.round(value))

/** "$540.2K": for headline totals and the value axis. */
export const formatUsdCompact = (value: number) => usdCompact.format(value)

/** Whole dollars below $100K, compact above, so readout columns stay short. */
export const formatMoney = (value: number) =>
  Math.abs(value) < 100_000 ? formatUsd(value) : formatUsdCompact(value)

/** One face for a set of figures, picked by the largest, so a column never
 *  mixes "$188.3K" over "$96,850". */
export const moneyFormatFor = (largest: number) =>
  Math.abs(largest) < 100_000 ? formatUsd : formatUsdCompact

export const formatCount = (value: number) => whole.format(Math.round(value))

/** "+7.4%", "-2.4%" or "0.0%", signed so the direction reads without color. */
export function formatChange(ratio: number) {
  const percent = Math.round(ratio * 1000) / 10
  if (percent === 0) return "0.0%"
  return `${percent > 0 ? "+" : "-"}${Math.abs(percent).toFixed(1)}%`
}

/** "71%"; a sliver too small to round up still reads as present. */
export function formatShare(part: number, total: number) {
  if (part <= 0 || total <= 0) return "0%"
  const percent = (part / total) * 100
  return percent < 1 ? "<1%" : `${Math.round(percent)}%`
}

/** The change from a baseline, or null when there is no baseline. */
export const changeOf = (value: number, baseline: number) =>
  baseline > 0 ? value / baseline - 1 : null

export const formatDayMonth = (time: number) => dayMonth.format(time)

/** "Aug 18 to Sep 16", or "Nov 2024 to Oct 2025" by month; a day window
 *  outside the demo year names its year once. */
export function formatWindow(from: number, to: number, unit: "day" | "month") {
  const year = (time: number) => new Date(time).getUTCFullYear()
  if (unit === "month")
    return `${monthShort.format(from)} ${year(from)} to ${monthShort.format(to)} ${year(to)}`
  const suffix = year(to) === year(AS_OF) ? "" : `, ${year(to)}`
  return `${dayMonth.format(from)} to ${dayMonth.format(to)}${suffix}`
}

export const formatWeekday = (time: number) => weekday.format(time)

export const formatMonthShort = (time: number) => monthShort.format(time)

export const formatMonthYear = (time: number) => monthYear.format(time)

/** "Fri, Oct 16", with the year once it is not the demo year. */
export function formatDay(time: number) {
  const sameYear =
    new Date(time).getUTCFullYear() === new Date(AS_OF).getUTCFullYear()
  return (sameYear ? weekdayDay : weekdayDayYear).format(time)
}

/** "14:20" in UTC. */
export function formatClock(time: number) {
  const date = new Date(time)
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`
}

/** Round ticks from zero with a little air above the highest point. */
export function niceTicks(max: number) {
  if (max <= 0) return [0, 1]
  const rough = max / 4
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const factor = [1, 2, 2.5, 5].find((item) => item * magnitude >= rough)
  const step = (factor ?? 10) * magnitude
  const high = Math.ceil((max * 1.04) / step) * step
  return Array.from(
    { length: Math.round(high / step) + 1 },
    (_, index) => index * step
  )
}