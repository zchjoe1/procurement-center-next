/** 首页「本月亮点」质量口径，由 /api/quality-summary 提供。 */
export interface QualitySummaryPayload {
  /** 最新月，YYYY-MM。 */
  period: string
  /** 上一月，YYYY-MM。 */
  prevPeriod: string
  /** 本月 / 上月合格率（百分数，如 94.5）；无已判定批次时为 null。 */
  rate: number | null
  prevRate: number | null
  /** 本月 - 上月，百分点；任一侧无已判定批次时为 null。 */
  diff: number | null
  /** 本月合格 / 不合格 / 总批。 */
  pass: number
  fail: number
  batches: number
  /** 最新月采购额环比及其是否未完月。 */
  mom: number
  momPartial: boolean
  /** 最新月口径的品类合格率，按批次量取前四，与 batches 同月。 */
  categories: { name: string; batches: number; rate: number }[]
  /** 最新月品类批次合计（与 batches 同月）。 */
  categoryTotalBatches: number
  /** 最新月品类中合格率最低者（至少 5 批；名字不再拼「（N批）」）。 */
  lowest: { name: string; batches: number; rate: number } | null
  /** 最新月不合格批次明细：批次号 / 材料 / 不合格项（已去重，最多 6 条）。 */
  failBatches: { no: string; material: string; failItems: string }[]
  fetchedAt: string
}
