/**
 * 质量分析 · 本地快照读、年度聚合缓存与分页列表（server-only）。
 * 自 lib/quality-data.ts 拆出（2026-12-21）：qualitySnapshot / getQualityOverview /
 * getQualityBatches 等。口径铁律：读路径一律 `staleAt: null`。
 */
import { prisma } from "../db"
import {
  EMPTY_QUALITY_PAYLOAD,
  type QualityBatchRow,
  type QualityMonth,
  type QualityPayload,
} from "../quality-contract"
import type { HomeQualitySummary } from "./home"
import {
  batchKey,
  categoryOf,
  isExternalBatch,
  verdictOf,
  type Verdict,
} from "./aggregate"

// ── 本地快照（Prisma 直查）──────────────────────────────────────────────────
// 与 Nest 版 QualityService 一一对应：口径、分页、判定归一全部照搬，
// 否则页面数字会和删除前的生产后端对不上。

export type SnapshotRow = {
  month: string
  entrustNo: string
  origin: string
  sampleName: string
  spec: string
  testDate: string
  failItems: string
  labVerdict: string
}

const SNAPSHOT_TTL_MS = 5 * 60 * 1000
/**
 * 读批大小：Prisma findMany 一次最多拿 SNAPSHOT_PAGE 行，边读边收、批完弃引用。
 * ⛔ 不能全量 findMany：23 万行一次性进 JS 堆 + Prisma native 解析 buffer，
 *    峰值铺满 glibc arena 且不 trim，生产 RSS 实测从 198MB 冲到 993MB。
 *    游标分页从源头压低峰值（与 quality-sync.ts 的 SCAN_PAGE 同口径）。
 */
const SNAPSHOT_PAGE = 500

/**
 * 全量检测行缓存。
 *
 * quality_tests 有 23 万行，每次 SSR 都全表扫一遍会把首屏拖到秒级；
 * 同步任务本身 6 小时才跑一次，5 分钟的陈旧窗口完全可接受。
 * 缓存挂 globalThis：dev 热重载会重新求值模块，闭包变量留不住。
 */
export const globalCache = globalThis as unknown as {
  /** ⛔ 不再常驻 23.4 万行原始数组：改为缓存按年聚合结果（约 4 万批）。 */
  __qualityAggregateCache?: Map<string, { at: number; agg: YearAggregate }>
  __qualityCategoryCache?: { at: number; map: Map<string, string> }
  /** 轻量年度列表（几个字符串），供默认年份推断，避免为选年份拉全量行。 */
  __qualityYearsCache?: { at: number; years: string[] }
  /** 合并后的可筛选批次列表（已判定+在检，预排序、预归一搜索键），按年缓存。 */
  __qualityMergedCache?: Map<string, QualityMergedBatches>
  __homeQualityCache?: { at: number; data: HomeQualitySummary }
}

/**
 * 单次读（游标分页，批完弃引用），不再跨请求持有。
 * year 非空时只查该年月份，避免为一个年份的全表聚合反复读 23.8 万行；
 * 不传 year 的全量读只剩对账基准（测试用），线上质量页不再调用。
 */
export async function snapshotRows(year = ""): Promise<SnapshotRow[]> {
  const rows: SnapshotRow[] = []
  let cursor = 0
  const monthFilter = year
    ? { not: "", startsWith: year }
    : { not: "" }
  for (;;) {
    const page = await prisma.qualityTest.findMany({
      // ⛔ stale_at 非空 = 跨委托复制品/本轮未回传，任何统计都不能算进来。
      where: { id: { gt: cursor }, month: monthFilter, staleAt: null },
      select: {
        id: true,
        month: true,
        entrustNo: true,
        origin: true,
        sampleName: true,
        spec: true,
        testDate: true,
        failItems: true,
        labVerdict: true,
      },
      orderBy: { id: "asc" },
      take: SNAPSHOT_PAGE,
    })
    if (!page.length) break
    cursor = page[page.length - 1].id
    for (const row of page) {
      if (isExternalBatch(row.entrustNo)) continue
      rows.push({
        month: row.month,
        entrustNo: row.entrustNo,
        origin: row.origin,
        sampleName: row.sampleName,
        spec: row.spec,
        testDate: row.testDate,
        failItems: row.failItems,
        labVerdict: row.labVerdict,
      })
    }
  }
  return rows
}

export async function categoryLookup(): Promise<Map<string, string>> {
  const cached = globalCache.__qualityCategoryCache
  if (cached && Date.now() - cached.at < SNAPSHOT_TTL_MS) return cached.map
  const categories = await prisma.qualityCategory.findMany({
    select: { name: true, category: true },
  })
  const map = new Map<string, string>()
  for (const item of categories) {
    if (!item.name || !item.category) continue
    map.set(item.name, item.category)
    const base = item.name.split(/[（(]/)[0].trim()
    if (base) map.set(base, item.category)
  }
  globalCache.__qualityCategoryCache = { at: Date.now(), map }
  return map
}

/**
 * 默认年份：SQL 只取 DISTINCT 年份（几行），不拉 23.4 万原始行。
 * ⛔ 只纳入「有已判定批次」的年份：判定关键词与 verdictOf / 首页快版 SQL 一致。
 *    跨年后新一年若只有未判定批（如元旦 LIMS 尚无结果），不能把整页 KPI 与
 *    趋势切到空年，否则合格率归零、图表空白、出现虚假的「最低点」告警。
 */
async function defaultQualityYear(): Promise<string> {
  const cached = globalCache.__qualityYearsCache
  if (cached && Date.now() - cached.at < SNAPSHOT_TTL_MS) {
    return pickYear(cached.years)
  }
  const found = await prisma.$queryRawUnsafe<{ ym: string }[]>(
    `SELECT DISTINCT substr(month, 1, 4) AS ym FROM quality_tests
      WHERE month <> '' AND stale_at IS NULL
        AND (lab_verdict LIKE '%让步%' OR lab_verdict LIKE '%特采%'
             OR lab_verdict LIKE '%降级%' OR lab_verdict LIKE '%放行使用%'
             OR lab_verdict LIKE '%不合格%' OR lab_verdict LIKE '%不符合%'
             OR lab_verdict LIKE '%判退%' OR lab_verdict LIKE '%拒收%'
             OR lab_verdict LIKE '%退货%' OR lab_verdict LIKE '%合格%'
             OR lab_verdict LIKE '%符合%' OR lab_verdict LIKE '%通过%'
             OR lab_verdict LIKE '%正常%')
      ORDER BY ym`
  )
  const years = found.map((row) => row.ym)
  globalCache.__qualityYearsCache = { at: Date.now(), years }
  return pickYear(years)
}

/** years 已限定有已判定批次：当前年有判定数据才切当年，否则取最近一个有效年。 */
export function pickYear(years: string[]): string {
  const current = String(new Date().getFullYear())
  if (years.includes(current)) return current
  return years.reduce((max, y) => (y > max ? y : max), "")
}

export function groupVerdicts(rows: SnapshotRow[]): Map<string, Verdict[]> {
  const groups = new Map<string, Verdict[]>()
  for (const row of rows) {
    const key = batchKey(row.entrustNo)
    if (!key) continue
    const verdicts = groups.get(key) ?? []
    verdicts.push(verdictOf(row.labVerdict))
    groups.set(key, verdicts)
  }
  return groups
}

/** 一票否决：一批里只要有一条不合格，整批不合格。 */
export function summarize(groups: Map<string, Verdict[]>, samples: number) {
  let pass = 0
  let fail = 0
  let conc = 0
  let unknown = 0
  for (const verdicts of groups.values()) {
    if (verdicts.includes("fail")) fail++
    else if (verdicts.includes("conc")) conc++
    else if (verdicts.includes("pass")) pass++
    else unknown++
  }
  const batches = pass + fail + conc
  return {
    batches,
    pass,
    fail,
    conc,
    unknown,
    samples,
    rate: batches ? +((pass / batches) * 100).toFixed(1) : null,
  }
}

/**
 * 按年预聚合结果：质量页唯一常驻缓存（约 4 万批，而非 23.4 万原始行）。
 * 翻页/筛选/testing 追加都是在这份结构上的轻量派生，不再碰原始行。
 */
type YearAggregate = {
  kpi: ReturnType<typeof summarize>
  months: QualityMonth[]
  judgedList: QualityBatchRow[]
  categoryPass: Map<string, number>
  /** 每类别已判定批次总数（合格+不合格+让步），用于算类别合格率。 */
  categoryTotal: Map<string, number>
  reasonFail: Map<string, number>
}

type BatchAgg = {
  entrustNo: string
  material: string
  origin: string
  spec: string
  testDate: string
  samples: number
  verdicts: Verdict[]
  failItems: string[]
}

function aggregateBatches(rows: SnapshotRow[]): BatchAgg[] {
  const groups = new Map<string, BatchAgg>()
  for (const row of rows) {
    const key = batchKey(row.entrustNo) || "未编号"
    let group = groups.get(key)
    if (!group) {
      group = {
        entrustNo: key,
        material: "",
        origin: "",
        spec: "",
        testDate: "",
        samples: 0,
        verdicts: [],
        failItems: [],
      }
      groups.set(key, group)
    }
    group.samples++
    const verdict = verdictOf(row.labVerdict)
    group.verdicts.push(verdict)
    if (row.labVerdict && verdict === "fail" && row.failItems) {
      group.failItems.push(row.failItems)
    }
    if (row.testDate > group.testDate) group.testDate = row.testDate
    if (!group.material && row.sampleName) group.material = row.sampleName
    if (!group.origin && row.origin) group.origin = row.origin
    if (!group.spec && row.spec) group.spec = row.spec
  }
  return [...groups.values()]
}

/**
 * 从原始行构建某年的聚合结果。口径逐字沿用原 qualitySnapshot：
 * kpi/months 用 groupVerdicts+summarize，批次用 aggregateBatches，
 * categories/reasons 用同样的 verdictOf 过滤——不改任何统计语义。
 */
async function buildYearAggregate(
  all: SnapshotRow[],
  year: string,
  categories: Map<string, string>
): Promise<YearAggregate> {
  const yearRows = all.filter((row) => row.month.startsWith(year))
  const kpi = summarize(groupVerdicts(yearRows), yearRows.length)

  // 批次聚合只算一次：月度趋势、表格行、类别构成都从同一批批次出发。
  // ⛔ 不能按单月行桶各自 groupVerdicts：跨月批次（同 batchKey 分布两个月）会被
  //    重复计入，导致 months 合计 > kpi.batches（2026 多计 152 批）。
  //    按批次归属月（最晚检验日期所在月，与 batch-list 的 test_date 一致）分桶，
  //    使 months 的 batches/pass/fail 合计严格等于全年 kpi。
  const batchAggs = aggregateBatches(yearRows)
  const byMonth = new Map<string, Map<string, Verdict[]>>()
  const samplesByMonth = new Map<string, number>()
  for (const agg of batchAggs) {
    const key = agg.testDate.slice(0, 7)
    if (!key) continue
    const groups = byMonth.get(key) ?? new Map<string, Verdict[]>()
    groups.set(agg.entrustNo, agg.verdicts)
    byMonth.set(key, groups)
    samplesByMonth.set(key, (samplesByMonth.get(key) ?? 0) + agg.samples)
  }
  const months: QualityMonth[] = [...byMonth.keys()]
    .sort()
    .map((key) => {
      const counts = summarize(byMonth.get(key) ?? new Map(), samplesByMonth.get(key) ?? 0)
      return {
        key,
        batches: counts.batches,
        pass: counts.pass,
        fail: counts.fail,
        rate: counts.rate,
      }
    })
  const judgedList: QualityBatchRow[] = batchAggs.map((group) => {
    const verdict: QualityBatchRow["verdict"] = group.verdicts.includes("fail")
      ? "不合格"
      : group.verdicts.includes("pass")
        ? "合格"
        : "未判定"
    return {
      entrust_no: group.entrustNo,
      material: group.material || "未命名",
      origin: group.origin || "—",
      spec: group.spec || "",
      test_date: group.testDate,
      sample_count: group.samples,
      verdict,
      state: group.verdicts.every((v) => v != null) ? "judged" : "testing",
      fail_items: group.failItems.join("；"),
    }
  })

  // 与 summarize 完全同口径：一批一票否决；让步/特采进分母但不进分子；未判定不计。
  const batchVerdictOf = (group: BatchAgg): Verdict =>
    group.verdicts.includes("fail")
      ? "fail"
      : group.verdicts.includes("conc")
        ? "conc"
        : group.verdicts.includes("pass")
          ? "pass"
          : null
  const categoryPass = new Map<string, number>()
  const categoryTotal = new Map<string, number>()
  for (const group of batchAggs) {
    const verdict = batchVerdictOf(group)
    if (!verdict) continue
    const key = categoryOf(group.material || "未命名", categories)
    categoryTotal.set(key, (categoryTotal.get(key) ?? 0) + 1)
    if (verdict !== "pass") continue
    categoryPass.set(key, (categoryPass.get(key) ?? 0) + 1)
  }
  const reasonFail = new Map<string, number>()
  for (const row of yearRows) {
    if (verdictOf(row.labVerdict) !== "fail" || !row.failItems) continue
    for (const item of row.failItems
      .split(/[；;，,]/)
      .map((s) => s.trim())
      .filter(Boolean)) {
      reasonFail.set(item, (reasonFail.get(item) ?? 0) + 1)
    }
  }

  return { kpi, months, judgedList, categoryPass, categoryTotal, reasonFail }
}

/** 按年取聚合结果，命中 TTL 直接返回；过期项当场清掉，不再持有 23.4 万原始行。 */
async function yearAggregate(year: string): Promise<YearAggregate> {
  const store = (globalCache.__qualityAggregateCache ??= new Map())
  const now = Date.now()
  // TTL 过期就删，而不是等第 9 个年份才淘汰；否则旧聚合会一直占着 V8 堆。
  for (const [key, value] of store) {
    if (now - value.at >= SNAPSHOT_TTL_MS) store.delete(key)
  }
  const hit = store.get(year)
  if (hit && now - hit.at < SNAPSHOT_TTL_MS) return hit.agg
  const [all, categories] = await Promise.all([
    // ⛔ 只读该年月份：单次分配从 23.8 万行降到约 1.4–1.9 万行。
    snapshotRows(year),
    categoryLookup(),
  ])
  const agg = await buildYearAggregate(all, year, categories)
  // TTL 过期项清理：只保留最近 8 个年份的聚合，避免无界增长。
  if (store.size >= 8) {
    const oldest = [...store.entries()]
      .sort((a, b) => a[1].at - b[1].at)[0]
    if (oldest) store.delete(oldest[0])
  }
  store.set(year, { at: Date.now(), agg })
  return agg
}

/** 批次列表可排序字段白名单（与质量分析表格 6 列一一对应）。 */
export const QUALITY_SORT_FIELDS = [
  "entrust_no",
  "material",
  "origin",
  "spec",
  "test_date",
  "status",
] as const
export type QualitySortBy = (typeof QUALITY_SORT_FIELDS)[number]

export type QualitySnapshotQuery = {
  year?: string
  page?: number
  pageSize?: number
  search?: string
  verdict?: string
  status?: string
  sortBy?: QualitySortBy
  sortDir?: "asc" | "desc"
}

/**
 * 质量分析快照：批次行 + 分页 + KPI/趋势/构成。
 *
 * `judgedTotal` 必须在追加在检行之前取 —— 它只统计已判定批次，
 * 在检队列不进合格率分母。
 */
/**
 * 合并后的可筛选批次列表缓存（已判定 + 在检，按 test_date 降序）。
 *
 * 原来每个搜索/翻页请求都要：复制 4 万批、全表查在检队列、O(N×M) 去重、
 * 4 万行 localeCompare 排序。现在只在缓存未命中时做一次，请求内只做
 * 过滤 + 切片（性能审计 P1-2）。搜索键预转大写，避免每请求逐行 toUpperCase。
 */
type QualityMergedBatches = {
  at: number
  rows: QualityBatchRow[]
  /** 与 rows 同序：`委托编号\t物料名` 大写，供 contains 搜索。 */
  searchText: string[]
  /** 红线对比用：追加在检行之前的已判定批次数。 */
  judgedTotal: number
}

const MERGED_MAX_YEARS = 8

async function mergedBatches(year: string): Promise<QualityMergedBatches> {
  const store = (globalCache.__qualityMergedCache ??= new Map())
  const now = Date.now()
  for (const [key, value] of store) {
    if (now - value.at >= SNAPSHOT_TTL_MS) store.delete(key)
  }
  const hit = store.get(year)
  if (hit) return hit

  const { judgedList } = await yearAggregate(year)
  // judgedList 是缓存对象，追加在检/筛选前必须复制，绝不原地改缓存。
  const rows: QualityBatchRow[] = [...judgedList]
  // 红线只跟已判定批次比；在检队列是另一口径，不进合格率分母。
  const judgedTotal = rows.length
  // 去重改用 Set（O(1)），原来是 list.some 的 O(N×M)。
  const seen = new Set(rows.map((row) => row.entrust_no))

  const testingRows = await prisma.qualityTesting.findMany({
    orderBy: { seq: "asc" },
  })
  for (const item of testingRows) {
    if (seen.has(item.entrustNo)) continue
    let columns: string[]
    let values: unknown[]
    try {
      columns = JSON.parse(item.zhColumns) as string[]
      values = JSON.parse(item.rowData) as unknown[]
    } catch {
      // 坏 JSON 只丢这一行，不能把整页打挂。
      continue
    }
    const field = (name: string) =>
      String(values[columns.indexOf(name)] ?? "").trim()
    seen.add(item.entrustNo)
    rows.push({
      entrust_no: item.entrustNo,
      material: field("样品名称") || "未命名",
      origin: field("产地") || "—",
      spec: field("规格"),
      test_date: field("送样日期") || field("批准日期") || "",
      sample_count: Number(field("件数")) || 1,
      verdict: "未判定",
      state: "testing",
      fail_items: "",
      limsStatus: field("状态") || undefined,
    })
  }
  rows.sort((a, b) => String(b.test_date).localeCompare(String(a.test_date)))
  const searchText = rows.map((row) =>
    `${row.entrust_no}\t${row.material}`.toUpperCase()
  )

  if (store.size >= MERGED_MAX_YEARS) {
    const oldest = [...store.entries()].sort((a, b) => a[1].at - b[1].at)[0]
    if (oldest) store.delete(oldest[0])
  }
  const entry: QualityMergedBatches = { at: Date.now(), rows, searchText, judgedTotal }
  store.set(year, entry)
  return entry
}

export async function qualitySnapshot(
  query: QualitySnapshotQuery = {}
): Promise<QualityPayload> {
  // 按年聚合与合并列表都走缓存（约 4 万批），不再每次从 23.4 万原始行派生。
  const year = query.year || await defaultQualityYear()
  const { kpi, months, categoryPass, categoryTotal, reasonFail } =
    await yearAggregate(year)
  const merged = await mergedBatches(year)
  // 红线只跟已判定批次比；在检队列是另一口径，不进合格率分母。
  const judgedTotal = merged.judgedTotal

  // 请求内只做过滤 + 切片；排序与搜索键归一已在 mergedBatches 里做过一次。
  let list = merged.rows
  const search = query.search?.trim().toUpperCase()
  if (search) {
    list = list.filter((_, i) => merged.searchText[i].includes(search))
  }
  if (query.verdict && query.verdict !== "all") {
    list = list.filter((row) => row.verdict === query.verdict)
  }
  if (query.status === "judged" || query.status === "testing") {
    list = list.filter((row) => row.state === query.status)
  }

  // 显式排序：先复制，绝不原地改 merged.rows（年度缓存按检验日期降序共享）。
  // 不传 sortBy 时沿用缓存默认顺序，零额外开销。
  if (query.sortBy) {
    const sortBy = query.sortBy
    const dir = query.sortDir === "asc" ? 1 : -1
    const valueOf = (row: QualityBatchRow): string => {
      switch (sortBy) {
        case "entrust_no":
          return row.entrust_no || ""
        case "material":
          return row.material || ""
        case "origin":
          return row.origin || ""
        case "spec":
          return row.spec || ""
        case "status":
          return row.limsStatus === "已批准"
            ? "已批准"
            : row.state === "testing"
              ? "检测中"
              : row.verdict
        case "test_date":
        default:
          return row.test_date || ""
      }
    }
    list = [...list].sort(
      (a, b) => dir * valueOf(a).localeCompare(valueOf(b), "zh-CN")
    )
  }

  const pageSize = Math.max(1, Math.min(200, Number(query.pageSize) || 20))
  const page = Math.max(1, Number(query.page) || 1)
  const total = list.length
  const batches = list.slice((page - 1) * pageSize, page * pageSize)

  const toLines = (map: Map<string, number>) =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, amount]) => ({ key: label, label, amount }))
  // 材料类别分项带合格率：合格批 / (合格+不合格+让步批)，未判定不计入。
  // 排序按批次量（合格+不合格）降序；同量再按合格率降序、名字升序稳定。
  // ⚠️ 不按率排：小类别 3 个样品 100% 顶到第一没有业务意义。
  // ⚠️ amount 仍是合格批数：顶部合计与色带宽度表达「量」，不拿率加权。
  const categoryLines = () =>
    [...categoryPass.entries()]
      .map(([label, pass]) => {
        const batches = categoryTotal.get(label) ?? pass
        return {
          key: label,
          label,
          amount: pass,
          batches,
          rate: batches ? +((pass / batches) * 100).toFixed(1) : null,
        }
      })
      .sort(
        (a, b) =>
          b.batches - a.batches ||
          (b.rate ?? -1) - (a.rate ?? -1) ||
          a.label.localeCompare(b.label)
      )
      .slice(0, 6)

  // 最后同步时间统一读通用状态表；质量专属表只留租约和水位，不再记状态。
  const sync = await prisma.jobState.findUnique({
    where: { name: "quality-sync" },
    select: { lastOkAt: true, lastAt: true },
  })
  const openingRate = months.length > 1 ? months[0].rate : null

  return {
    available: true,
    year,
    months,
    kpi: {
      scopeLabel: `${year} 全年`,
      samples: kpi.samples,
      batches: kpi.batches,
      pass: kpi.pass,
      fail: kpi.fail,
      unknown: kpi.unknown,
      rate: kpi.rate,
    },
    breakdown: { inflows: categoryLines(), outflows: toLines(reasonFail) },
    openingRate,
    batches,
    batchTotal: total,
    judgedTotal,
    batchPage: page,
    batchPageSize: pageSize,
    redline: {
      monthly: kpi.batches,
      batchList: judgedTotal,
      matched: kpi.batches === judgedTotal,
    },
    lastImported: sync?.lastOkAt ?? sync?.lastAt ?? "",
    fetchedAt: new Date().toISOString(),
    source: "local-snapshot",
  }
}

/**
 * 同步刚落库就把 5 分钟缓存作废。
 *
 * 否则「点同步 → 刷新页面」还会看到旧数字，用户会以为同步没生效。
 * 走 globalThis 是为了跨 route chunk 生效（dev/Turbopack 下各路由是独立模块实例）。
 */
export function invalidateQualitySnapshot() {
  delete globalCache.__qualityAggregateCache
  delete globalCache.__qualityCategoryCache
  delete globalCache.__qualityYearsCache
  delete globalCache.__qualityMergedCache
  delete globalCache.__homeQualityCache
}

/** 首屏取数：本地检测快照（默认年份、第一页）。 */
export async function getQualityOverview(): Promise<QualityPayload> {
  // 与表格组件默认值对齐：pageSize=5、默认 tab=actuals（status=testing）。
  // SSR 首屏和 hydrate 后必须是同一份查询，否则行内容会整批跳变。
  // 只有 batches 行数/筛选受影响；KPI/months/breakdown 是按年聚合的全量统计。
  return qualitySnapshot({ page: 1, pageSize: 5, status: "testing" })
}

/** 取数失败占位：组件显示「—」，绝不回落演示数据。 */
export function qualityUnavailable(): QualityPayload {
  return { ...EMPTY_QUALITY_PAYLOAD, source: "local-snapshot" }
}

export type QualityBatchQuery = {
  /** 四位年份；不传或非法值走默认年份（与首屏同口径）。 */
  year?: string
  page?: number
  pageSize?: number
  status?: "all" | "judged" | "testing"
  search?: string
  verdict?: "合格" | "不合格" | "未判定"
  sortBy?: QualitySortBy
  sortDir?: "asc" | "desc"
}

export type QualityBatchPage = {
  ok: boolean
  rows: QualityBatchRow[]
  total: number
  page: number
  pageSize: number
  pages: number
}

/** 客户端翻页/筛选：同一份快照，口径与首屏完全一致。 */
export async function getQualityBatches(
  query: QualityBatchQuery = {}
): Promise<QualityBatchPage> {
  const year =
    typeof query.year === "string" && /^\d{4}$/.test(query.year) ? query.year : undefined
  const data = await qualitySnapshot({
    year,
    page: Math.max(1, Math.trunc(query.page ?? 1) || 1),
    pageSize: Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 20) || 20)),
    search: query.search,
    verdict: query.verdict,
    status: query.status === "judged" || query.status === "testing" ? query.status : undefined,
    sortBy: query.sortBy,
    sortDir: query.sortDir,
  })
  return {
    ok: true,
    rows: data.batches,
    total: data.batchTotal,
    page: data.batchPage,
    pageSize: data.batchPageSize,
    pages: Math.max(1, Math.ceil(data.batchTotal / data.batchPageSize)),
  }
}
