import { formatTime } from "./audit-format"

/** supplier.created_at（ISO）→ "YYYY-MM-DD HH:mm"（UTC）；空/非法值统一「未记录」。 */
export function supplierDateText(value: string | null | undefined): string {
  const text = (value ?? "").trim()
  if (!text) return "未记录"
  const ms = Date.parse(text)
  if (Number.isNaN(ms)) return "未记录"
  return formatTime(new Date(ms).toISOString())
}

/** supplier.created_at（ISO）→ "YYYY-MM-DD"（UTC）；空/非法值统一「未记录」。 */
export function supplierDateOnly(value: string | null | undefined): string {
  const text = (value ?? "").trim()
  if (!text) return "未记录"
  const ms = Date.parse(text)
  if (Number.isNaN(ms)) return "未记录"
  return new Date(ms).toISOString().slice(0, 10)
}

/** 排序键：真实建档时间（毫秒）；缺失/非法值排在末尾（不产生 NaN）。 */
export function supplierDateMs(value: string | null | undefined): number {
  const text = (value ?? "").trim()
  if (!text) return Number.NEGATIVE_INFINITY
  const ms = Date.parse(text)
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms
}
