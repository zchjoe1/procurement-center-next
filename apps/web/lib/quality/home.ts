/**
 * 质量分析 · 首页「本月亮点」质量摘要（getHomeQualitySummary 等）。
 * 自 lib/quality-data.ts 拆出（2026-12-21）。
 */
import { prisma } from "../db"
import {
  batchKey,
  categoryOf,
  isExternalBatch,
  verdictOf,
} from "./aggregate"
import {
  categoryLookup,
  globalCache,
  groupVerdicts,
  snapshotRows,
  summarize,
  type SnapshotRow,
} from "./snapshot"

/**
 * 首页「本月亮点」真数据。复用本文件同一套快照口径（stale_at 过滤、
 * S 尾实验批剔除、一票否决、NC 品类映射），不另写 SQL、不改质量分析页口径。
 *
 * 采购额环比 mom/momPartial 由调用方从 getHomeKpi() 带入 —— 那是库存/采购
 * 口径，与质量无关，避免这里重复查一遍库。
 */
export type HomeQualitySummary = {
  period: string
  prevPeriod: string
  /** 无已判定批次时为 null，不显示 0%（跨年首月/无数据月防误报）。 */
  rate: number | null
  prevRate: number | null
  /** 任一侧无已判定批次时为 null。 */
  diff: number | null
  pass: number
  fail: number
  batches: number
  /** 最新月口径：按批次数取前四品类，与上方 batches 同月。 */
  categories: { name: string; batches: number; rate: number }[]
  categoryTotalBatches: number
  /** 最新月合格率最低的品类（至少 MIN_LOWEST_BATCHES 批，避免小样本噪声）。 */
  lowest: { name: string; batches: number; rate: number } | null
  /** 最新月 verdict=不合格 的批次明细（按检验日期倒序，最多取 6 批给首页展示）。 */
  failBatches: { no: string; material: string; failItems: string }[]
  fetchedAt: string
}

/** 「最低品类」的最小批次门槛：低于此数不参评，避免 1 批不合格就垫底。 */
const MIN_LOWEST_BATCHES = 5

/** 首页不合格批次列表的一条：批次号 / 材料名 / 不合格项（已去重）。 */
export type HomeFailBatch = {
  no: string
  material: string
  failItems: string
}

type FailBatchSourceRow = {
  entrustNo: string
  sampleName: string
  testDate: string
  failItems: string
  labVerdict: string
}

/**
 * 从某个月的原始检测行归并出「不合格批次」列表：与首页 KPI 同口径——
 * batchKey 归并、S 尾实验批剔除、一票否决（fail 优先于 conc/pass）。
 * 不合格项按项拆分后保序去重，用「；」拼回去；同批没填项返回空串。
 */
function collectFailBatches(rows: FailBatchSourceRow[]): HomeFailBatch[] {
  const byBatch = new Map<
    string,
    {
      no: string
      material: string
      firstOrder: number
      date: string
      failed: boolean
      items: string[]
    }
  >()
  rows.forEach((row, index) => {
    const no = String(row.entrustNo ?? "").trim()
    if (!no || isExternalBatch(no)) return
    const key = batchKey(no)
    if (!key) return
    const cur = byBatch.get(key) ?? {
      no: key,
      material: String(row.sampleName || "未命名"),
      firstOrder: index,
      date: "",
      failed: false,
      items: [],
    }
    if (row.testDate && row.testDate > cur.date) cur.date = row.testDate
    if (verdictOf(row.labVerdict) === "fail") {
      cur.failed = true
      for (const item of String(row.failItems ?? "")
        .split(/[；;，,]/)
        .map((s) => s.trim())
        .filter(Boolean)) {
        if (!cur.items.includes(item)) cur.items.push(item)
      }
    }
    byBatch.set(key, cur)
  })
  return [...byBatch.values()]
    .filter((b) => b.failed)
    .sort((a, b) =>
      a.date === b.date
        ? a.firstOrder - b.firstOrder
        : a.date < b.date
          ? 1
          : -1
    )
    .slice(0, 6)
    .map((b) => ({
      no: b.no,
      material: b.material,
      failItems: b.items.join("；"),
    }))
}

/** 全量扫描的旧版，口径基准，仅供对账测试用；线上不要再调（冷启 4s）。 */
export async function getHomeQualitySummaryBaseline(): Promise<HomeQualitySummary> {
  const [all, nameToCategory] = await Promise.all([
    snapshotRows(),
    categoryLookup(),
  ])

  // 按检验月份分桶（month 由同步任务按检验日期写好）。
  const byMonth = new Map<string, SnapshotRow[]>()
  for (const row of all) {
    if (!row.month) continue
    const list = byMonth.get(row.month) ?? []
    list.push(row)
    byMonth.set(row.month, list)
  }
  const monthKeys = [...byMonth.keys()].sort()
  const period = monthKeys[monthKeys.length - 1] ?? ""
  const prevPeriod = monthKeys[monthKeys.length - 2] ?? ""

  const kpiOf = (key: string) => {
    const rows = key ? byMonth.get(key) ?? [] : []
    const s = summarize(groupVerdicts(rows), rows.length)
    return {
      batches: s.batches,
      pass: s.pass,
      fail: s.fail,
      rate: s.rate,
    }
  }
  const cur = kpiOf(period)
  const pre = kpiOf(prevPeriod)

  // 品类与最低品类同主指标口径：只取最新月，按批去重，品类按 NC 映射，未命中留「未分类」不猜。
  const periodRows = byMonth.get(period) ?? []
  const groups = groupVerdicts(periodRows)
  const batchCategory = new Map<string, string>()
  for (const row of periodRows) {
    const key = batchKey(row.entrustNo)
    if (!key || batchCategory.has(key)) continue
    const name = row.sampleName || "未命名"
    batchCategory.set(key, categoryOf(name, nameToCategory))
  }
  const catStats = new Map<
    string,
    { pass: number; fail: number; batches: number; rate: number }
  >()
  for (const [key, verdicts] of groups) {
    const name = batchCategory.get(key) ?? "未分类"
    const stat = catStats.get(name) ?? { pass: 0, fail: 0, batches: 0, rate: 0 }
    // 与 summarize 一致：一票否决，conc/未判定不进合格率分子分母。
    if (verdicts.includes("fail")) stat.fail++
    else if (!verdicts.includes("conc") && verdicts.includes("pass")) stat.pass++
    stat.batches = stat.pass + stat.fail
    stat.rate = stat.batches
      ? +((stat.pass / stat.batches) * 100).toFixed(1)
      : 0
    catStats.set(name, stat)
  }
  const ranked = [...catStats.entries()]
    .map(([name, stat]) => ({ name, batches: stat.batches, rate: stat.rate }))
    .sort((a, b) => b.batches - a.batches)
  const categoryTotalBatches = ranked.reduce((sum, c) => sum + c.batches, 0)
  const worst = ranked
    .filter((c) => c.batches >= MIN_LOWEST_BATCHES)
    .sort((a, b) => a.rate - b.rate)[0]

  return {
    period,
    prevPeriod,
    rate: cur.rate,
    prevRate: pre.rate,
    diff:
      cur.rate != null && pre.rate != null
        ? +(cur.rate - pre.rate).toFixed(1)
        : null,
    pass: cur.pass,
    fail: cur.fail,
    batches: cur.batches,
    categories: ranked.slice(0, 4),
    categoryTotalBatches,
    lowest: worst
      ? { name: worst.name, batches: worst.batches, rate: worst.rate }
      : null,
    failBatches: collectFailBatches(byMonth.get(period) ?? []),
    fetchedAt: new Date().toISOString(),
  }
}

/** SQL 批级预聚合的一行：entrust_no×sample_name×month，含三类判定计数。 */
type HomeBatchRow = {
  entrustNo: string
  sampleName: string
  month: string
  /** 该 (entrust_no, sample_name, month) 组的最小 rowid，用来复刻旧版
   *  findMany 的自然顺序：品类归属取每个 batch 第一次出现的 sampleName。 */
  firstRow: number | bigint
  concN: number | bigint
  failN: number | bigint
  passN: number | bigint
}

/** 单批判定的三态：fail > conc > pass > null（与 verdictOf + summarize 一致）。 */
function batchVerdict(f: { fail: boolean; conc: boolean; pass: boolean }) {
  if (f.fail) return "fail" as const
  if (f.conc) return "conc" as const
  if (f.pass) return "pass" as const
  return null
}

/**
 * 首页「本月亮点」快版：SQL 把 23 万行预聚合成 4 万「批级」行（~0.5s，旧版
 * 全量拉行 3.2s），再在 JS 里用与旧版**逐字相同**的 batchKey / 一票否决 /
 * 品类映射算指标。口径两处差异必须保留：月度 batches 含 conc、品类不含。
 * ⛔ 任何口径改动都要跑 home-quality-summary 对账测试比对 baseline。
 */
const HOME_QUALITY_TTL_MS = 60 * 1000

/** 首页摘要 60s 服务端缓存：首页高频 SSR，4 万行 SQL 聚合没必要每次重算。 */
export async function getHomeQualitySummary(): Promise<HomeQualitySummary> {
  const cached = globalCache.__homeQualityCache
  if (cached && Date.now() - cached.at < HOME_QUALITY_TTL_MS) {
    return { ...cached.data, fetchedAt: new Date().toISOString() }
  }
  const data = await computeHomeQualitySummary()
  globalCache.__homeQualityCache = { at: Date.now(), data }
  return data
}

async function computeHomeQualitySummary(): Promise<HomeQualitySummary> {
  const [rows, nameToCategory] = await Promise.all([
    prisma.$queryRawUnsafe<HomeBatchRow[]>(`
      SELECT entrust_no AS entrustNo,
             sample_name AS sampleName,
             month,
             MIN(rowid) AS firstRow,
             SUM(CASE WHEN lab_verdict LIKE '%让步%' OR lab_verdict LIKE '%特采%'
                           OR lab_verdict LIKE '%降级%' OR lab_verdict LIKE '%放行使用%'
                      THEN 1 ELSE 0 END) AS concN,
             SUM(CASE WHEN NOT (lab_verdict LIKE '%让步%' OR lab_verdict LIKE '%特采%'
                                 OR lab_verdict LIKE '%降级%' OR lab_verdict LIKE '%放行使用%')
                           AND (lab_verdict LIKE '%不合格%' OR lab_verdict LIKE '%不符合%'
                                OR lab_verdict LIKE '%判退%' OR lab_verdict LIKE '%拒收%'
                                OR lab_verdict LIKE '%退货%')
                      THEN 1 ELSE 0 END) AS failN,
             SUM(CASE WHEN NOT (lab_verdict LIKE '%让步%' OR lab_verdict LIKE '%特采%'
                                 OR lab_verdict LIKE '%降级%' OR lab_verdict LIKE '%放行使用%')
                           AND NOT (lab_verdict LIKE '%不合格%' OR lab_verdict LIKE '%不符合%'
                                    OR lab_verdict LIKE '%判退%' OR lab_verdict LIKE '%拒收%'
                                    OR lab_verdict LIKE '%退货%')
                           AND (lab_verdict LIKE '%合格%' OR lab_verdict LIKE '%符合%'
                                OR lab_verdict LIKE '%通过%' OR lab_verdict LIKE '%正常%')
                      THEN 1 ELSE 0 END) AS passN
        FROM quality_tests
       WHERE stale_at IS NULL AND month <> ''
       GROUP BY entrust_no, sample_name, month
       ORDER BY firstRow`),
    categoryLookup(),
  ])

  // 月度桶与品类桶统一按 (month, batchKey) 归并，品类只取最新月；
  // 与旧版 groupVerdicts(byMonth[period]) 一一对应，首行 sampleName 决定品类归属。
  const byMonthBatch = new Map<
    string,
    { fail: boolean; conc: boolean; pass: boolean; sampleName: string }
  >()
  const months = new Set<string>()
  for (const row of rows) {
    const no = String(row.entrustNo ?? "").trim()
    if (!no || isExternalBatch(no)) continue
    const key = batchKey(no)
    if (!key) continue
    const flags = {
      fail: Number(row.failN) > 0,
      conc: Number(row.concN) > 0,
      pass: Number(row.passN) > 0,
    }
    const month = String(row.month ?? "")
    if (month) months.add(month)
    const mk = `${month}\u0001${key}`
    const m = byMonthBatch.get(mk) ?? {
      fail: false,
      conc: false,
      pass: false,
      sampleName: String(row.sampleName || "未命名"),
    }
    m.fail ||= flags.fail
    m.conc ||= flags.conc
    m.pass ||= flags.pass
    byMonthBatch.set(mk, m)
  }

  const monthKeys = [...months].sort()
  const period = monthKeys[monthKeys.length - 1] ?? ""
  const prevPeriod = monthKeys[monthKeys.length - 2] ?? ""
  const kpiOf = (month: string) => {
    let pass = 0
    let fail = 0
    let conc = 0
    for (const [key, flags] of byMonthBatch) {
      if (!key.startsWith(`${month}\u0001`)) continue
      const verdict = batchVerdict(flags)
      if (verdict === "fail") fail++
      else if (verdict === "conc") conc++
      else if (verdict === "pass") pass++
    }
    const batches = pass + fail + conc // ⚠️ 旧版 summarize 把 conc 算进分母
    return {
      batches,
      pass,
      fail,
      rate: batches ? +((pass / batches) * 100).toFixed(1) : null,
    }
  }
  const cur = kpiOf(period)
  const pre = kpiOf(prevPeriod)

  const catStats = new Map<
    string,
    { pass: number; fail: number; batches: number; rate: number }
  >()
  for (const [mk, flags] of byMonthBatch) {
    if (!mk.startsWith(`${period}\u0001`)) continue
    const name = categoryOf(flags.sampleName, nameToCategory)
    const stat = catStats.get(name) ?? { pass: 0, fail: 0, batches: 0, rate: 0 }
    const verdict = batchVerdict(flags)
    if (verdict === "fail") stat.fail++
    // ⚠️ 旧版品类口径：conc 存在就阻止 pass 计数，且 batches 不含 conc。
    else if (verdict === "pass") stat.pass++
    stat.batches = stat.pass + stat.fail
    stat.rate = stat.batches
      ? +((stat.pass / stat.batches) * 100).toFixed(1)
      : 0
    catStats.set(name, stat)
  }
  const ranked = [...catStats.entries()]
    .map(([name, stat]) => ({ name, batches: stat.batches, rate: stat.rate }))
    .sort((a, b) => b.batches - a.batches)
  const categoryTotalBatches = ranked.reduce((sum, c) => sum + c.batches, 0)
  const worst = ranked
    .filter((c) => c.batches >= MIN_LOWEST_BATCHES)
    .sort((a, b) => a.rate - b.rate)[0]

  const periodRows = period
    ? await prisma.qualityTest.findMany({
        where: { month: period, staleAt: null },
        select: {
          entrustNo: true,
          sampleName: true,
          testDate: true,
          failItems: true,
          labVerdict: true,
        },
        orderBy: { id: "asc" },
      })
    : []

  return {
    period,
    prevPeriod,
    rate: cur.rate,
    prevRate: pre.rate,
    diff:
      cur.rate != null && pre.rate != null
        ? +(cur.rate - pre.rate).toFixed(1)
        : null,
    pass: cur.pass,
    fail: cur.fail,
    batches: cur.batches,
    categories: ranked.slice(0, 4),
    categoryTotalBatches,
    lowest: worst
      ? { name: worst.name, batches: worst.batches, rate: worst.rate }
      : null,
    failBatches: collectFailBatches(periodRows),
    fetchedAt: new Date().toISOString(),
  }
}
