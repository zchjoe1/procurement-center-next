const thousands = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })
const millions = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** A grid figure in $k, ledger style: "4,212", a negative "(412)". */
export function formatK(value: number) {
  const text = thousands.format(Math.abs(Math.round(value)))
  return value < -0.5 ? `(${text})` : text
}

/** A figure for readouts: "$4.21M" from a million up, "$412K" below. */
export function formatMoney(value: number) {
  const sign = value < -0.5 ? "-" : ""
  const size = Math.abs(value)
  if (size >= 1000) return `${sign}$${millions.format(size / 1000)}M`
  return `${sign}$${thousands.format(Math.round(size))}K`
}

/** A signed change in money: "+$412K", "-$1.20M". */
export function formatMoneyChange(value: number) {
  if (Math.round(value) === 0) return "$0K"
  const text = formatMoney(Math.abs(value))
  return value > 0 ? `+${text}` : `-${text}`
}

/** A signed share: "+2.4%", "-3.1%", "0.0%". */
export function formatPct(value: number | null, digits = 1) {
  if (value === null) return "New"
  const text = Math.abs(value).toFixed(digits)
  if (Number(text) === 0) return `${(0).toFixed(digits)}%`
  return `${value > 0 ? "+" : "-"}${text}%`
}

/** An unsigned share: "53.2%". */
export const formatShare = (value: number | null, digits = 1) =>
  value === null ? "-" : `${value.toFixed(digits)}%`

/** Digits, one dot and money or ledger marks only: "1e5" or "12abc" reject. */
const NUMBER_TEXT = /^\s*[-(]?\s*\$?\s*[\d,]*\.?\d*\s*[kK]?\s*\)?\s*$/

/** Reads "4,380", "$412", "4380k" or "(412)" back into a number. */
export function parseAmount(text: string) {
  if (!NUMBER_TEXT.test(text) || !/\d/.test(text)) return null
  const negative = /^\s*\(.*\)\s*$/.test(text) || text.trim().startsWith("-")
  const value = Number(text.replace(/[^0-9.]/g, ""))
  if (!Number.isFinite(value)) return null
  return negative ? -value : value
}
