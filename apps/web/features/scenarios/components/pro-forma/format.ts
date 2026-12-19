const wholeNumber = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
})

const compactMoney = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
})

/** Ledger style: whole dollars, negatives in parentheses. */
export function formatAmount(value: number) {
  const whole = Math.round(value)
  if (whole === 0) return "0"
  const text = wholeNumber.format(Math.abs(whole))
  return whole < 0 ? `(${text})` : text
}

export function formatPercent(fraction: number, digits = 1) {
  return `${(fraction * 100).toFixed(digits)}%`
}

export function formatCompactMoney(value: number) {
  // ICU 版本差异：Node 22 的 compact currency 给 "$322.0K"，旧版给 "$322K"。
  // 统一抹掉整数金额后的 ".0"，金额文案才不会随运行时版本跳变
  // （0.5K 这类真小数照旧保留）。
  return compactMoney.format(value).replace(/\.0(?=[KMBT])/, "")
}

/** Digits, one dot and money or ledger marks only: "1e5" or "12abc" reject. */
const NUMBER_TEXT = /^\s*[-(]?\s*\$?\s*[\d,]*\.?\d*\s*%?\s*\)?\s*$/

/** Reads "4,680", "$4,680" or "(320)" back into a number. */
export function parseAmount(text: string) {
  if (!NUMBER_TEXT.test(text) || !/\d/.test(text)) return null
  const negative = /^\s*\(.*\)\s*$/.test(text) || text.trim().startsWith("-")
  const value = Number(text.replace(/[^0-9.]/g, ""))
  if (!Number.isFinite(value)) return null
  return negative ? -value : value
}
