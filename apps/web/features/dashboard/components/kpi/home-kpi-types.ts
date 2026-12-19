/**
 * 首页四卡的业务汇总口径。
 *
 * 数据源是老系统 `/api/stats` 的 `kpi` + `monthly`：
 * - `stockQty / red / yellow / monthPurchase` 对齐老版工作台四卡；
 * - 数量单位为吨/项，采购额单位为万元，不做 kg/元换算。
 */
export interface HomeKpiPayload {
  /** 原材料现存量（吨） */
  stockQty: number
  /** 较昨日库存变化（吨） */
  stockDelta: number
  stockBaseDate: string | null
  sku: number
  zeroStock: number

  /** 需补货项数（out + low） */
  replenish: number
  /** 缺口合计（吨） */
  gapTotal: number
  outCount: number
  lowCount: number

  /** 接近安全项数（warn） */
  nearSafety: number
  /** 偏低关注项数（watch） */
  lowConcern: number
  /** 偏低关注在库量（吨） */
  watchQty: number

  /** 最新月采购额（万元） */
  monthPurchase: number
  /** 采购额环比（%） */
  mom: number
  /** 部分月份，环比不能当完整月结论 */
  momPartial: boolean
  /** 今年累计采购额（万元） */
  yearTotal: number
  /** 月均采购额（万元） */
  monthAvg: number

  fetchedAt: string
}
