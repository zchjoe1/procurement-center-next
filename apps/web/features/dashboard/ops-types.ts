/**
 * 首页运营区（缺货补货队列 / 供应商资质）的取数契约。
 *
 * 两块的字段都从采购中心现有接口裁出来，不做二次计算：
 * - 缺货 `/api/inventory?kind=raw&status=alert`（inventory 表，原材料口径）
 * - 资质 `/api/cert-alerts`
 *
 * ⚠️ 这一版走的是**老系统代理**，数量单位是**吨**（浮点）。新后端
 * `@pcn/contracts` 的 `StockoutRow` 是 kg 整数，字段名也不一样
 * （`qtyKg` / `safetyStockKg` / `gapKg`）。接新后端时把这份类型整体换掉，
 * 并用 `formatKgAsTons()` 换算，别直接套——套上去数字会大 1000 倍。
 *
 * 状态枚举两端完全同义，所以不从本文件另抄一份，直接用 contracts 的。
 */

import type { StockoutStatus } from "@pcn/contracts"

export type { StockoutStatus }

export interface StockoutRow {
  id: number
  code: string
  name: string
  spec: string
  category: string
  unit: string
  /** 现存量（吨） */
  qty: number
  /** 安全库存（吨） */
  safety: number
  /** 缺口（吨）= 安全库存 − 现存量 */
  gap: number
  /** 建议采购量（吨） */
  suggest: number
  /** 库存可支撑天数 */
  invDays: number | null
  /** 本月出库（吨） */
  outMonth: number
  /** 本月入库（吨） */
  inMonth: number
  status: StockoutStatus
}

export interface StockoutPayload {
  rows: StockoutRow[]
  /** 待补总数（缺货 + 不足） */
  total: number
  outCount: number
  lowCount: number
  /** 缺口合计（吨） */
  gapTotal: number
  /** 数据日期（采购中心的库存快照日） */
  updatedAt: string | null
  fetchedAt: string
}

export interface CertRow {
  id: number
  supplier: string
  /** 资质类型，如 ISO9001 */
  type: string
  /** 资质名称 */
  name: string
  expiryDate: string
  /** 距到期天数，负数即已过期 */
  daysLeft: number
  designated: string
}

export interface CertPayload {
  rows: CertRow[]
  count: number
  /** 已过期数量 */
  expiredCount: number
  /** 7 天内到期数量 */
  urgentCount: number
  fetchedAt: string
}
