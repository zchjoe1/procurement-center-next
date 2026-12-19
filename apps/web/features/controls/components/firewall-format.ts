const TIME = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
})

const HOUR_MINUTE = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

const DATE = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
})

const INTEGER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })

const COMPACT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
})

/** "14:16:36" */
export const formatTime = (ms: number) => TIME.format(new Date(ms))

/** "13:20" */
export const formatHourMinute = (ms: number) => HOUR_MINUTE.format(new Date(ms))

/** "Nov 4, 2026, 14:12:40 UTC" */
export const formatFull = (ms: number) =>
  `${DATE.format(new Date(ms))}, ${formatTime(ms)} UTC`

/** Relative to `now`, the demo clock: "12s ago", "7m ago". */
export function formatAgo(ms: number, now: number) {
  const seconds = Math.floor((now - ms) / 1000)
  if (seconds < 5) return "just now"
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

/** "in 22h", "in 3d"; an expiry already behind the clock reads "expired". */
export function formatIn(ms: number, now: number) {
  const minutes = Math.floor((ms - now) / 60_000)
  if (minutes < 1) return "expired"
  if (minutes < 60) return `in ${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `in ${hours}h`
  return `in ${Math.floor(hours / 24)}d`
}

/** The time an expiry has left, for a compact chip: "6d", "22h", "45m". */
export const formatLeft = (ms: number, now: number) =>
  formatIn(ms, now).replace(/^in /, "")

export const formatCount = (value: number) => INTEGER.format(value)

const MONEY = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})

/** "$25,000": whole US dollars. */
export const formatMoney = (value: number) => MONEY.format(value)

/** What an action moves; a read, a grant or a sync moves none. */
export const formatAmount = (value: number) =>
  value > 0 ? formatMoney(value) : "None"

/** The status line a verdict answered with. */
export const RESPONSE_TEXT: Record<number, string> = {
  200: "200 OK",
  202: "202 Held for approval",
  403: "403 Forbidden",
}

/** "1.1M", "61.2K" for the readout's headline numbers. */
export const formatCompact = (value: number) => COMPACT.format(value)

/** Two decimals under 1%, one above: "0.85%", "3.3%". */
export function formatShare(part: number, total: number) {
  if (total === 0) return "0%"
  const value = (part / total) * 100
  return `${value < 1 ? value.toFixed(2) : value.toFixed(1)}%`
}

/** "Anika" from "Anika Rao", for tight meta lines. */
export const firstName = (name: string) => name.split(" ")[0]

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatCount(count)} ${count === 1 ? one : many}`

const quote = (value: string) => `"${value.replace(/"/g, '""')}"`

export function toCsv(header: string[], rows: string[][]) {
  return [header, ...rows].map((row) => row.map(quote).join(",")).join("\n")
}

/** Saves text as a file; throws when the browser refuses the download. */
export function downloadFile(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  // Revoked a tick later: revoking at once races the browser starting the save.
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
