import { KPI_BY_ID, type KpiId } from "./data"

const INTEGER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })
const MONEY = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})

export const formatInteger = (value: number) => INTEGER.format(value)

export const formatMoney = (value: number) => MONEY.format(value)

/** $412.6k, $1.18M: three significant figures, so columns stay narrow. A
 *  value that rounds up to 1,000k reads as millions. */
export function formatCompactMoney(value: number) {
  const size = Math.abs(value)
  if (size >= 999_500) {
    const millions = value / 1_000_000
    return `$${millions.toFixed(Math.abs(millions) >= 9.995 ? 1 : 2)}M`
  }
  if (size >= 1_000) {
    const thousands = value / 1_000
    return `$${thousands.toFixed(Math.abs(thousands) >= 99.95 ? 0 : 1)}k`
  }
  return `$${Math.round(value)}`
}

/** One KPI value in its unit; compact money for sales sized figures. */
export function formatKpi(id: KpiId, value: number | null) {
  if (value === null) return ""
  const kpi = KPI_BY_ID.get(id)
  switch (kpi?.unit) {
    case "money":
      return value >= 1_000 ? formatCompactMoney(value) : formatMoney(value)
    case "percent":
      return `${(value * 100).toFixed(1)}%`
    case "ratio":
      return value.toFixed(2)
    default:
      return formatInteger(value)
  }
}

/** A signed change: percent for money and counts, points for rates. */
export function formatChange(id: KpiId, change: number | null) {
  if (change === null) return ""
  const kpi = KPI_BY_ID.get(id)
  const size = Math.abs(change).toFixed(1)
  // The sign follows the shown figure, so a shown zero carries no sign.
  const sign = Number(size) === 0 ? "" : change > 0 ? "+" : "-"
  return kpi?.change === "pts" ? `${sign}${size} pts` : `${sign}${size}%`
}

export const formatPace = (pace: number) => `${Math.round(pace)}%`

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatInteger(count)} ${count === 1 ? one : many}`

export function formatDate(day: string) {
  const [year, month, date] = day.split("-").map(Number)
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.UTC(year, month - 1, date))
}