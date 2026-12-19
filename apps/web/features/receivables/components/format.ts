import { CURRENCIES, TODAY, type CurrencyCode } from "./data"

const MONTHS = [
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

/** Days since the epoch for an ISO day, so day sums stay whole. */
export const dayNumber = (iso: string) =>
  Date.UTC(
    Number(iso.slice(0, 4)),
    Number(iso.slice(5, 7)) - 1,
    Number(iso.slice(8, 10))
  ) / 86_400_000

const isoOf = (day: number) =>
  new Date(day * 86_400_000).toISOString().slice(0, 10)

export const addDays = (iso: string, days: number) =>
  isoOf(dayNumber(iso) + days)

export const daysBetween = (from: string, to: string) =>
  dayNumber(to) - dayNumber(from)

export const monthOf = (iso: string) => MONTHS[Number(iso.slice(5, 7)) - 1]

/** "Oct 29"; a day from another year carries it, "Jul 23, 2025". */
export const formatDay = (iso: string) =>
  iso.slice(0, 4) === TODAY.slice(0, 4) ? shortDay(iso) : formatDayYear(iso)

const shortDay = (iso: string) => `${monthOf(iso)} ${Number(iso.slice(8, 10))}`

/** "Oct 29, 2026". */
export const formatDayYear = (iso: string) =>
  `${shortDay(iso)}, ${iso.slice(0, 4)}`

const GROUPED = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })

/** "€17,350", "CA$3,700": the invoice's own currency, whole units. */
export const formatMoney = (amount: number, currency: CurrencyCode = "USD") =>
  `${amount < 0 ? "-" : ""}${CURRENCIES[currency].symbol}${GROUPED.format(Math.abs(amount))}`

export const plural = (count: number, word: string, many = `${word}s`) =>
  `${GROUPED.format(count)} ${count === 1 ? word : many}`

/** "today", "tomorrow", "in 5 days", "3 days ago". */
export function relativeDay(days: number) {
  if (days === 0) return "today"
  if (days === 1) return "tomorrow"
  if (days === -1) return "yesterday"
  return days > 0 ? `in ${days} days` : `${-days} days ago`
}

/** "3 days late", "2 days early", "on time". */
export function delayText(days: number) {
  if (days === 0) return "on time"
  return days > 0
    ? `${plural(days, "day")} late`
    : `${plural(-days, "day")} early`
}
