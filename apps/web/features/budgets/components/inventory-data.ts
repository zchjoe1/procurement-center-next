import type { InventoryLine } from "./inventory-lines-stub"

/**
 * 库存页真数据契约：从采购中心行级接口裁成库存表 10 列需要的字段。
 *
 * 数据源（服务端代理 `/api/inventory-rows?kind=...`）：
 * - 产品 `/api/inventory` → 1922 条，有 spec/batch/min_prod/out_month
 * - 原材料 `/api/raw-materials` → 496 条，只有 eoq，无 spec/batch/out_month
 *
 * 老接口没有的字段一律留空字符串 / 0（老板 2026-11-28「没有的数据就留空」），
 * 不用假数据补、不猜。状态 6 档与老版同义：out/low/warn/watch/ok/na。
 */

export type InventoryStatus = "out" | "low" | "warn" | "watch" | "ok" | "na"

export interface InventoryRow {
  id: number
  code: string
  name: string
  spec: string
  category: string
  /** 现存量（吨） */
  qty: number
  /** 安全库存（吨） */
  safety: number
  /** 缺口（吨） */
  gap: number
  /** 批量（吨）：产品=min_prod，材料=eoq */
  batch: number
  /** 批号：老接口没有的留空 */
  lot: string
  /** 本月出库（吨）：原材料由 NC 桥 /outbound 回填；产品取桥值；无数据留 0 */
  outQty: number
  /** 上月出库（吨）：同上，供本月/上月对比；无数据留 0 */
  outPrevMonth: number
  /** 到货待检：首值（供汇总），多批号展示串见 pendingText */
  pending: number
  /** 到货待检展示串：多批号用「、」拼接，与 lot 一一对应 */
  pendingText?: string
  /** 到货待检合计：该物料所有有效批号待检量之和（顶部统计卡用），无桥数据时 0 */
  pendingTotal?: number
  status: InventoryStatus
}

/** 四卡汇总（从全量行算，不受翻页影响）。没有的字段为 0。 */
export interface InventorySummary {
  total: number
  stockQty: number
  safetyQty: number
  outCount: number
  lowCount: number
  gapTotal: number
  /** 到货待检：老接口没有，恒 0（老板「没有的数据留空」）。 */
  pendingQty: number
  /** 本月出库数量（吨）：原材料由 NC 桥 /outbound 回填。 */
  outQty: number
  /** 上月出库数量（吨）：原材料由 NC 桥 /outbound 回填，供对比。 */
  outPrevMonth: number
  /**
   * 较昨日现存量变化（吨，带符号）；复用首页 inventoryDayTotal 日总量快照。
   * 与首页同口径：qtyTotalKg 含留货，与卡面 qtyKg（不含留货）不是同一口径。
   * 无快照时为 0。
   */
  stockDelta: number
  /** 比较基准的快照日（YYYY-MM-DD）；无快照时为 null。 */
  stockBaseDate: string | null
  /**
   * 现存量每日总量趋势（吨，按 snapDate 升序的最近 10 日序列）。
   * 来自 inventoryDayTotal 快照表，与 stockDelta 同口径（qtyTotalKg 含留货）。
   * 无快照时为空数组，不拿假数据补位。
   */
  stockTrend: number[]
  /** 趋势最早那天的 snapDate（YYYY-MM-DD），用于柱图 title；无快照时为 null。 */
  stockTrendBase: string | null
}

/** 服务端筛选/排序参数：筛选与分页都在同一份全量行上做。 */
export interface InventoryQuery {
  status?: string | null
  category?: string | null
  search?: string | null
  sort?: string | null
  dir?: "asc" | "desc" | null
}

export interface InventoryRowsPayload {
  rows: InventoryRow[]
  total: number
  page: number
  pageSize: number
  pages: number
  /** 全量行的分类去重，供工具栏下拉使用（不受当前筛选影响）。 */
  categories: string[]
  summary: InventorySummary
  /** 库存快照日 */
  updatedAt: string | null
  fetchedAt: string
}


/**
 * 把行级库存数据转成表格吃的 Line 结构。plan/actual/left 用 fixed 承载吨数，
 * 让排序、合计这些已有算式照常工作；`inv` 是各 cell 读的影子字段。
 * 版型、cell、列定义一行不动，只换数据源。
 */
export function rowsToLines(rows: InventoryRow[]): InventoryLine[] {
  return rows.map((row) => ({
    id: `inv-${row.id}`,
    name: row.name,
    workstream: "discovery",
    vendorId: "kestrel",
    ownerId: null,
    status: "inProgress",
    start: "2026-11-01",
    end: "2026-11-30",
    plan: { hours: 0, rate: 1, qty: 0, unit: "seats", price: 1, fixed: row.safety },
    actual: { hours: 0, qty: 0, fixed: row.qty },
    left: { hours: 0, qty: 0, fixed: row.batch },
    inv: {
      code: row.code,
      spec: row.spec,
      category: row.category,
      qty: row.qty,
      safety: row.safety,
      gap: row.gap,
      batch: row.batch,
      outQty: row.outQty,
      outPrevMonth: row.outPrevMonth,
      lot: row.lot,
      pending: row.pending,
      pendingText: row.pendingText,
      pendingTotal: row.pendingTotal,
      status: row.status,
    },
  }))
}
