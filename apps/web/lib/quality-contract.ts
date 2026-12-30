/**
 * 质量分析页的数据契约：服务端取数与客户端组件共用。
 *
 * 口径全部来自老采购中心（`routes/quality.js` + `lib/report-builders-quality.js`）：
 * - 有效行 `stale_at IS NULL`，统计排除末位 S 的送样批；
 * - KPI/趋势来自 `/api/quality/monthly`，明细来自 `/api/quality/batch-list`；
 * - 构成来自 `/api/quality/period`（NC 品类 + 不合格原因）；
 * - 验收红线：`monthly.kpi.batches === batch-list.total`（同一年口径）。
 *
 * 本文件不取数、不碰环境变量，可被客户端组件直接 import。
 */

export type QualityMonth = {
  /** ISO 月份 "2026-11"，按检验日期所在月。 */
  key: string
  batches: number
  pass: number
  fail: number
  rate: number | null
}

export type QualityBatchRow = {
  entrust_no: string
  material: string
  origin: string
  /** 规格：同一委托整批一个值；在检队列库里没有此字段，留空显示「—」。 */
  spec?: string
  test_date: string
  sample_count: number
  verdict: "合格" | "不合格" | "未判定"
  state: "judged" | "testing"
  fail_items: string
  /** 在检快照行的 LIMS 原始状态（如「已批准」）；仅展示用，不进判定与合格率口径。 */
  limsStatus?: string
}

export type QualityKpi = {
  /** 数据窗口标签，来自老接口 `kpi.scopeLabel`。 */
  scopeLabel: string
  samples: number
  /** 已判定批次数，合格率分母。 */
  batches: number
  pass: number
  fail: number
  unknown: number
  rate: number | null
}

export type QualityLine = {
  key: string
  label: string
  amount: number
  /** 类别合格率（合格/(合格+不合格)×100），仅材料类别分项有；不合格原因分项无。 */
  rate?: number | null
  /** 类别总批次（合格+不合格），仅材料类别分项有。 */
  batches?: number
}

export type QualityBreakdown = {
  inflows: QualityLine[]
  outflows: QualityLine[]
}

export type QualityPayload = {
  /** 取数失败时为 false，组件必须显示「—」，不能回落 demo。 */
  available: boolean
  year: string
  months: QualityMonth[]
  kpi: QualityKpi
  breakdown: QualityBreakdown
  /** 瀑布视图的期初合格率：窗口前一月的真实合格率，没有则 null。 */
  openingRate: number | null
  batches: QualityBatchRow[]
  batchTotal: number
  /** 已判定批次数，红线只与它比；在检批次不进合格率分母。 */
  judgedTotal?: number
  batchPage: number
  batchPageSize: number
  /** 红线核对结果，便于页面与接口自检。 */
  redline: { monthly: number; batchList: number; matched: boolean }
  lastImported: string
  fetchedAt: string
  source: string | null
}

export const EMPTY_QUALITY_PAYLOAD: QualityPayload = {
  available: false,
  year: "",
  months: [],
  kpi: {
    scopeLabel: "",
    samples: 0,
    batches: 0,
    pass: 0,
    fail: 0,
    unknown: 0,
    rate: null,
  },
  breakdown: { inflows: [], outflows: [] },
  openingRate: null,
  batches: [],
  batchTotal: 0,
  batchPage: 1,
  batchPageSize: 20,
  redline: { monthly: 0, batchList: 0, matched: false },
  lastImported: "",
  fetchedAt: "",
  source: null,
}

/** 同步水位是 UTC ISO；按中国时区显示成 MM-DD HH:mm，SSR/CSR 同值。 */
export function qualityFreshnessLabel(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date)
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? ""
  return `${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`
}

/** 后端原始字段的最小形状，转换函数用它做单测，不需要网络。 */
export interface QualityMonthlyRaw {
  scope?: { monthsCovered?: string[] }
  kpi?: {
    scopeLabel?: string
    samples?: number
    batches?: number
    passBatches?: number
    failBatches?: number
    unknownBatches?: number
    rate?: number | null
  }
  trend?: {
    ym: string
    batches: number
    pass: number
    fail: number
    rate: number | null
  }[]
  lastImported?: string
}

export interface QualityBatchRawRow {
  entrust_no: string
  material: string
  origin: string
  test_date: string
  sample_count: number
  verdict: string
  state: string
  fail_items: string
}

export interface QualityBatchListRaw {
  ok?: boolean
  total?: number
  page?: number
  pageSize?: number
  totalPages?: number
  rows?: QualityBatchRawRow[]
}

export interface QualityPeriodRaw {
  cats?: {
    cat: string
    pass: number
    fail: number
    materials?: {
      origins?: {
        reasons?: { item: string; batches: number }[]
      }[]
    }[]
  }[]
}

const num = (value: unknown) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

/** 批次列表行 → 页面行；无字段留空，不编造。 */
export function toBatchRow(row: QualityBatchRawRow): QualityBatchRow {
  const verdict = row.verdict === "合格" || row.verdict === "不合格" ? row.verdict : "未判定"
  return {
    entrust_no: row.entrust_no ?? "",
    material: row.material ?? "",
    origin: row.origin ?? "",
    test_date: row.test_date ?? "",
    sample_count: num(row.sample_count),
    verdict,
    state: row.state === "testing" ? "testing" : "judged",
    fail_items: row.fail_items ?? "",
  }
}

/** 月度接口的 trend 含全部年份，这里只取指定年份的最后 12 个月。 */
export function toMonths(
  trend: QualityMonthlyRaw["trend"],
  year: string,
  limit = 12
): QualityMonth[] {
  return (trend ?? [])
    .filter((row) => row.ym?.startsWith(year))
    .slice(-limit)
    .map((row) => ({
      key: row.ym,
      batches: num(row.batches),
      pass: num(row.pass),
      fail: num(row.fail),
      rate: row.rate == null ? null : num(row.rate),
    }))
}

/** 不合格原因由 period 接口的品类 → 物料 → 产地 → reasons 汇总而来。 */
export function toBreakdown(period: QualityPeriodRaw): QualityBreakdown {
  const cats = (period.cats ?? [])
    .map((cat) => ({
      key: cat.cat,
      label: cat.cat,
      amount: num(cat.pass),
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)

  const reasons = new Map<string, number>()
  for (const cat of period.cats ?? []) {
    for (const material of cat.materials ?? []) {
      for (const origin of material.origins ?? []) {
        for (const reason of origin.reasons ?? []) {
          if (!reason.item) continue
          reasons.set(
            reason.item,
            (reasons.get(reason.item) ?? 0) + num(reason.batches)
          )
        }
      }
    }
  }
  const outflows = [...reasons.entries()]
    .map(([item, amount]) => ({ key: `reason:${item}`, label: item, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)

  // 保留版式的三行：没有真实分项的行显示「—」，不拿假数据补。
  const fill = (lines: QualityLine[]) => [
    ...lines,
    ...Array.from({ length: Math.max(0, 3 - lines.length) }, (_, index) => ({
      key: `empty-${index}`,
      label: "—",
      amount: 0,
    })),
  ]
  return { inflows: fill(cats), outflows: fill(outflows) }
}

/** 纯变换：三份真实接口响应 → 页面契约。供 SSR 与单测共用。 */
export function toQualityPayload(args: {
  monthly: QualityMonthlyRaw
  batchList: QualityBatchListRaw
  period: QualityPeriodRaw
  source: string | null
  fetchedAt?: string
}): QualityPayload {
  const { monthly, batchList, period, source } = args
  const covered = monthly.scope?.monthsCovered ?? []
  const year =
    covered.length > 0
      ? String(covered[covered.length - 1]).slice(0, 4)
      : ""
  const months = toMonths(monthly.trend, year)
  const batchTotal = num(batchList.total)
  const monthlyBatches = num(monthly.kpi?.batches)
  return {
    available: true,
    year,
    months,
    kpi: {
      scopeLabel: monthly.kpi?.scopeLabel ?? "",
      samples: num(monthly.kpi?.samples),
      batches: monthlyBatches,
      pass: num(monthly.kpi?.passBatches),
      fail: num(monthly.kpi?.failBatches),
      unknown: num(monthly.kpi?.unknownBatches),
      rate: monthly.kpi?.rate == null ? null : num(monthly.kpi.rate),
    },
    breakdown: toBreakdown(period),
    openingRate: null,
    batches: (batchList.rows ?? []).map(toBatchRow),
    batchTotal,
    batchPage: num(batchList.page) || 1,
    batchPageSize: num(batchList.pageSize) || 20,
    redline: {
      monthly: monthlyBatches,
      batchList: batchTotal,
      matched: monthlyBatches === batchTotal,
    },
    lastImported: String(monthly.lastImported ?? ""),
    fetchedAt: args.fetchedAt ?? new Date().toISOString(),
    source,
  }
}
