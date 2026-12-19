/** 首页「本月亮点」质量口径，由 /api/quality-summary 提供。 */
export interface QualitySummaryPayload {
  /** 最新月，YYYY-MM。 */
  period: string
  /** 上一月，YYYY-MM。 */
  prevPeriod: string
  /** 本月 / 上月合格率（百分数，如 94.5）。 */
  rate: number
  prevRate: number
  /** 本月 - 上月，百分点。 */
  diff: number
  /** 本月合格 / 不合格 / 总批。 */
  pass: number
  fail: number
  batches: number
  /** 最新月采购额环比及其是否未完月。 */
  mom: number
  momPartial: boolean
  /** 累计口径的品类合格率，按批次量取前四。 */
  categories: { name: string; batches: number; rate: number }[]
  /** 品类占比的分母（全量批次数）。 */
  categoryTotalBatches: number
  /** 全量品类中合格率最低者（批次总数另给，名字不再拼「（N批）」）。 */
  lowest: { name: string; batches: number; rate: number } | null
  /** 最新月不合格批次明细：批次号 / 材料 / 不合格项（已去重，最多 6 条）。 */
  failBatches: { no: string; material: string; failItems: string }[]
  fetchedAt: string
}
