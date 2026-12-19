/**
 * 采购趋势的数据契约：`/api/procurement-trend` 产出、首页双曲线消费。
 * 单独成文件，前端组件与 route handler 共用同一份类型，避免两边漂移。
 */

export interface TrendMonth {
  /** 1-12 */
  m: number
  label: string
  /** 本年该月采购额（万元），无数据为 null */
  cur: number | null
  /** 去年该月采购额（万元），无数据为 null */
  prev: number | null
  /** 同比百分比，缺一侧为 null */
  yoy: number | null
}

export interface TrendKpi {
  /** 本年已发生月份累计（万元） */
  curTotal: number
  /** 去年同期累计，只算本年已发生的月份 */
  prevTotal: number
  yoyPct: number | null
  peakMonth: string | null
  peakValue: number | null
  monthCount: number
  /** 本年已发生月份的月均（万元） */
  avg: number
}

export interface TrendPayload {
  year: number
  years: number[]
  months: TrendMonth[]
  kpi: TrendKpi
  fetchedAt: string
}
