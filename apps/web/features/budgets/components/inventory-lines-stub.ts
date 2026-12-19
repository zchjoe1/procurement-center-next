import { type Line } from "./data"

/**
 * 库存表的假数据（老板 2026-11-28「你适配一下 我看看」）。
 *
 * 全库共用同一条 `Line` 形状：plan/actual/left 用 fixed 承载「吨数」，
 * 让排序、合计、分组摘要这些已有算式照常工作；`inv` 是库存影子字段，
 * 各 cell 优先读它显示中文库存文案，没有 inv 时仍走原财务 demo 路径。
 * 版型、列宽、图元、工具栏一律没动。接真数据时换这份种子即可。
 */
export interface InvFields {
  /** 物料编码。 */
  code: string
  /** 规格 / 型号。 */
  spec: string
  /** 中文分类名，替代 Workstream/Vendor 分组。 */
  category: string
  /** 现存量 / 安全库存 / 缺口 / 批量（吨）。 */
  qty: number
  safety: number
  gap: number
  /** 最小生产量（产品）或经济批量（材料），吨。 */
  batch: number
  /** 本月出库数量，吨。 */
  outQty: number
  /** 上月出库数量，吨（demo 数据无此字段，真数据路径才填）。 */
  outPrevMonth?: number
  /** 批号。 */
  lot: string
  /** 到货待检数量，吨。多批号时取首值，供汇总行用。 */
  pending: number
  /** 到货待检的展示串：多批号用「、」拼接（如「35、12」），与 lot 列一一对应。 */
  pendingText?: string
  /** 到货待检合计：该物料所有有效批号待检量之和；0 = 无有效批号（单元格显示「—」）。 */
  pendingTotal?: number
  /** 6 档状态：out/low/warn/watch/ok/na。 */
  status: "out" | "low" | "warn" | "watch" | "ok" | "na"
}

export type InventoryLine = Line & { inv: InvFields }

type Seed = Omit<InvFields, never> & { name: string }

const SEEDS: Seed[] = [
  { code: "11010301803002", name: "电焊条CHS022R", spec: "3.2mm", category: "不锈钢焊条", qty: 0, safety: 15, gap: 15, batch: 18, outQty: 12, lot: "LOT-2611-001", pending: 18, status: "out" },
  { code: "11010301803005", name: "电焊条J422", spec: "4.0mm", category: "碳钢焊条", qty: 8, safety: 20, gap: 12, batch: 25, outQty: 9, lot: "LOT-2611-002", pending: 0, status: "low" },
  { code: "11020101001001", name: "碳钢盘条 H08A", spec: "Φ6.5", category: "碳钢盘条", qty: 620, safety: 500, gap: 0, batch: 100, outQty: 430, lot: "LOT-2611-003", pending: 0, status: "warn" },
  { code: "11020101001007", name: "碳钢盘条 Q235", spec: "Φ8.0", category: "碳钢盘条", qty: 910, safety: 500, gap: 0, batch: 100, outQty: 520, lot: "LOT-2611-004", pending: 60, status: "ok" },
  { code: "11030102003001", name: "中碳锰铁", spec: "FeMn65C2", category: "铁合金", qty: 42, safety: 60, gap: 18, batch: 10, outQty: 35, lot: "LOT-2611-005", pending: 0, status: "low" },
  { code: "11030102003009", name: "金属铬", spec: "Cr99", category: "铁合金", qty: 75, safety: 50, gap: 0, batch: 5, outQty: 28, lot: "LOT-2611-006", pending: 0, status: "watch" },
  { code: "11040101008002", name: "铝矾土 80", spec: "Al2O3≥80%", category: "矿石", qty: 380, safety: 300, gap: 0, batch: 50, outQty: 210, lot: "LOT-2611-007", pending: 0, status: "warn" },
  { code: "11040101008006", name: "萤石", spec: "CaF2≥97%", category: "矿石", qty: 120, safety: 200, gap: 80, batch: 30, outQty: 96, lot: "LOT-2611-008", pending: 30, status: "low" },
  { code: "11050103004001", name: "不锈钢丝 304", spec: "Φ1.2", category: "不锈钢丝", qty: 260, safety: 150, gap: 0, batch: 20, outQty: 150, lot: "LOT-2611-009", pending: 0, status: "ok" },
  { code: "11050103004004", name: "不锈钢丝 316L", spec: "Φ0.8", category: "不锈钢丝", qty: 0, safety: 40, gap: 40, batch: 10, outQty: 6, lot: "LOT-2611-010", pending: 40, status: "out" },
  { code: "11060101001012", name: "混合粉 XF-3", spec: "常规", category: "混合粉", qty: 65, safety: 80, gap: 15, batch: 20, outQty: 48, lot: "LOT-2611-011", pending: 0, status: "low" },
  { code: "11070101000003", name: "钢带 Q195", spec: "0.5×100", category: "钢带", qty: 210, safety: 100, gap: 0, batch: 25, outQty: 120, lot: "LOT-2611-012", pending: 0, status: "ok" },
]

/** 分类下拉的选项（按种子里首次出现排序，稳定）。 */
export const INVENTORY_CATEGORIES = [
  ...new Set(SEEDS.map((seed) => seed.category)),
]

const idOf = (index: number) => `L-${101 + index}`

/**
 * plan.fixed = 安全库存，actual.fixed = 现存量，left.fixed = 批量，
 * rate/price 设 1，使 budgetOf/actualOf/forecastOf 直接等于吨数。
 */
export const INVENTORY_LINES: InventoryLine[] = SEEDS.map((seed, index) => ({
  id: idOf(index),
  name: seed.name,
  workstream: "discovery",
  vendorId: "kestrel",
  ownerId: null,
  status: "inProgress",
  start: "2026-11-01",
  end: "2026-11-30",
  plan: { hours: 0, rate: 1, qty: 0, unit: "seats", price: 1, fixed: seed.safety },
  actual: { hours: 0, qty: 0, fixed: seed.qty },
  left: { hours: 0, qty: 0, fixed: seed.batch },
  inv: {
    code: seed.code,
    spec: seed.spec,
    category: seed.category,
    qty: seed.qty,
    safety: seed.safety,
    gap: seed.gap,
    batch: seed.batch,
    outQty: seed.outQty,
    lot: seed.lot,
    pending: seed.pending,
    status: seed.status,
  },
}))
