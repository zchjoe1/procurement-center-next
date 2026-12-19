import {
  REFERENCE_DATE,
  TIME_RANGES,
  type AuditEvent,
  type TimeRange,
} from "./data"

export const REFERENCE_NOW = Date.parse(REFERENCE_DATE)

const pad = (value: number) => String(value).padStart(2, "0")

/** 全站日期只允许两种写法：`2026-12-07` 与 `2026-12-07 14:12`（UTC）。 */
function utcParts(ms: number) {
  const date = new Date(ms)
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    second: date.getUTCSeconds(),
    weekday: date.getUTCDay(),
  }
}

const dayOf = (ms: number) => {
  const p = utcParts(ms)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}
const clockOf = (ms: number) => {
  const p = utcParts(ms)
  return `${pad(p.hour)}:${pad(p.minute)}`
}
const WEEKDAY_CN = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"]

const DAY_MS = 86_400_000

/** "2026-09-29 14:12" */
export const formatTime = (iso: string) => {
  const ms = Date.parse(iso)
  return `${dayOf(ms)} ${clockOf(ms)}`
}

/** "2026-09-29 14:12:08" */
export const formatFull = (iso: string) => {
  const ms = Date.parse(iso)
  return `${dayOf(ms)} ${clockOf(ms)}:${pad(utcParts(ms).second)}`
}

/** "2026-09-29 08:02" */
export const formatMinute = (iso: string) => {
  const ms = Date.parse(iso)
  return `${dayOf(ms)} ${clockOf(ms)}`
}

/** "42s", "5m 54s", "1h 05m", "3d 4h": the two largest units of a span. */
export function formatSpan(ms: number) {
  const seconds = Math.round(Math.abs(ms) / 1000)
  if (seconds < 60) return `${seconds} 秒`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60)
    return `${minutes} 分 ${String(seconds % 60).padStart(2, "0")} 秒`
  const hours = Math.floor(minutes / 60)
  if (hours < 24)
    return `${hours} 小时 ${String(minutes % 60).padStart(2, "0")} 分`
  return `${Math.floor(hours / 24)} 天 ${hours % 24} 小时`
}

/** "5m 54s before", "2m 03s after": a step's distance from the open event. */
export const formatOffset = (ms: number) =>
  Math.round(Math.abs(ms) / 1000) === 0
    ? "同一时刻"
    : `${ms < 0 ? "早于" : "晚于"} ${formatSpan(ms)}`

/** "8m ago", "2h ago", "3d ago" against the demo clock. */
export function formatAgo(iso: string) {
  const minutes = Math.floor((REFERENCE_NOW - Date.parse(iso)) / 60_000)
  if (minutes < 1) return "刚刚"
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  return `${Math.floor(hours / 24)} 天前`
}

/** "Sep 29, 12:00 to 18:00 UTC", "Tue, Sep 29 UTC" or "Sep 26 to Sep 28 UTC". */
export function formatWindow(start: number, end: number) {
  if (start % DAY_MS === 0 && end % DAY_MS === 0) {
    const lastDay = end - DAY_MS
    return lastDay === start
      ? `${WEEKDAY_CN[utcParts(start).weekday]} UTC`
      : `${dayOf(start)} 至 ${dayOf(lastDay)} UTC`
  }
  // A window that ends at midnight still belongs to the day it started on.
  if (Math.floor(start / DAY_MS) === Math.floor((end - 1) / DAY_MS))
    return `${dayOf(start)} ${clockOf(start)} 至 ${clockOf(end)} UTC`
  return `${dayOf(start)} ${clockOf(start)} 至 ${dayOf(end)} ${clockOf(end)} UTC`
}

/** "+23% vs prior 7d", or "3.5x vs prior 24h" once the window doubles. */
export function formatChange(current: number, prior: number, range: TimeRange) {
  const ratio = current / prior
  const percent = Math.round((ratio - 1) * 100)
  const change =
    ratio >= 2
      ? `${Number(ratio.toFixed(1))}x`
      : `${percent > 0 ? "+" : ""}${percent}%`
  return `${change} · 较上期 ${range}`
}

/** "6.3%": one decimal by default, so a small rate never rounds to zero. */
export const formatShare = (part: number, whole: number, digits = 1) =>
  `${whole === 0 ? 0 : Number(((part / whole) * 100).toFixed(digits))}%`

/** Axis ticks: clock times inside a day, dates beyond one. */
export function formatTick(key: string, range: TimeRange) {
  const ms = Date.parse(key)
  return TIME_RANGES[range].minutes <= 1440 ? clockOf(ms) : dayOf(ms)
}

/** "4bf92f35…0e4736": enough of a trace id to match it in a log. */
export const maskMiddle = (value: string) =>
  `${value.slice(0, 8)}…${value.slice(-6)}`

/** The one address the trail has never seen before today. */
export const isNewNetwork = (ip: string) => ip === "203.0.113.57"

export function ipLabel(ip: string) {
  if (isNewNetwork(ip)) return "今日首次出现的网络"
  if (ip.startsWith("203.0.113.")) return "公司 VPN"
  if (ip === "198.51.100.42") return "Stripe 回调"
  if (ip === "198.51.100.14") return "PayPal 结算接口"
  if (ip === "198.51.100.8") return "n8n 工作节点（美东）"
  return "未知网络"
}

const SERVICE_AGENTS: Record<string, string> = {
  n8n: "n8n/1.64.2 (schedule-trigger)",
  paypal: "paypal-payouts/2.4.0",
  stripe: "Stripe/1.0 (+https://stripe.com/docs/webhooks)",
}

export function userAgentOf(event: AuditEvent) {
  if (event.source === "web" || event.source === "import")
    return "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/537.36 Chrome/129.0.0.0 Safari/537.36"
  if (event.source === "mobile") return "MarginMobile/4.2.0 (iOS 18.1; iPhone)"
  if (event.source === "stripe") return SERVICE_AGENTS.stripe
  return SERVICE_AGENTS[event.actorId] ?? "margin-api-client/1.4.0"
}
