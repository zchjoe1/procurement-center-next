import {
  EMPTY_QUALITY_PAYLOAD,
  type QualityBatchRow,
  type QualityBreakdown,
  type QualityLine,
  type QualityMonth,
  type QualityPayload,
} from "./quality-contract"
import { prisma } from "./db"
import { ROOT_CLASS_NAMES } from "./material-classes"
import { qualityBridgeGet } from "./quality-bridge"

/**
 * 质量分析取数。
 *
 * 2026-11-29 起不再经 HTTP 打 Nest 后端，改为本进程直查 Prisma 的本地快照
 * （quality_tests / quality_test_items / quality_testing），只有明细页的
 * 「库里没有这条委托」才去问 LIMS 桥。原因：同步早已落在同一张 SQLite，
 * 页面再绕一跳 HTTP 只会多一层超时和一份 env 依赖。
 *
 * 口径铁律：所有展示/统计读路径都必须带 `staleAt: null` —— 跨委托复制品
 * 与「本轮未回传」的行不参与任何统计。
 */

type LimsListPayload = { rows?: string[][]; count?: number }
type LimsIntestPayload = { rows?: string[][] }
type RawmatPayload = { rows?: string[][] }
type LimsDetail = {
  items?: { name: string; standard: string }[]
  samples?: { id: string; values: string[] }[]
  remark?: string
  note_other?: string
  note_check?: string
  result?: string
}
type LimsBatchPayloads = { detail?: LimsDetail }[]

const ENTITY = /&(nbsp|amp|lt|gt|quot|#\d+);/i
/** 老项目 lib/limsync/land.js:106-130 的清洗口径：解码实体、按空白切分取首值。 */
export function cleanLimsValue(value: unknown) {
  const raw = String(value ?? "")
  if (!ENTITY.test(raw)) return raw.trim()
  const decoded = raw
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
  const parts = decoded
    .split(/[\s、,，]+/)
    .map((x) => x.trim())
    .filter(Boolean)
  return parts.length ? parts[0] : decoded.trim()
}

/** 老项目 lib/batch-no.js 的 SUFFIX_RE：F/N/D/Z/B/X 派批归并到家族根；S 刻意不剥。 */
const SUFFIX_RE = /^(.{3,}?)[-\s]?(F\d{0,2}|N\d{0,2}|D\d{0,2}|Z|B|X)$/i
export function batchKey(entrustNo: string) {
  let cur = String(entrustNo ?? "").trim()
  for (let depth = 0; depth < 8; depth++) {
    const matched = SUFFIX_RE.exec(cur)
    if (!matched) break
    cur = matched[1]
  }
  return cur
}

/** 送样编码 S：只剔数字后紧跟 S 的批（老 report-builders-quality.js:72）。 */
export function isExternalBatch(batch: string) {
  return /\dS\d*$/.test(String(batch ?? ""))
}

/** 判定归一：不合格优先，多值拼接自然归一（老 quality-rate.js verdictOf）。 */
export function verdictOfResult(result: unknown): "合格" | "不合格" | "未判定" {
  const text = String(result ?? "")
  if (text.includes("不合格")) return "不合格"
  if (text.includes("合格")) return "合格"
  return "未判定"
}

/** 样品号登记名：去掉末尾 -序号（老 attribution.js sampleStem）。 */
export function sampleStem(sampleNo: string) {
  return String(sampleNo ?? "")
    .trim()
    .replace(/-\d+$/, "")
}

/** 最长前缀归属（老 attribution.js pickOwner）：判不出返回空串，绝不动。 */
export function pickOwner(sampleNo: string, owners: Set<string>) {
  const stem = sampleStem(sampleNo)
  for (let size = stem.length; size >= 3; size--) {
    const owner = stem.slice(0, size)
    if (owners.has(owner)) return owner
  }
  return ""
}

/** 标准区间解析（老 judge.js parseStdRange 的最小实现）。 */
function stdRange(standard: string) {
  const text = String(standard ?? "").replace(/\s+/g, "")
  const between = text.match(/([\d.]+)[~～-]([\d.]+)/)
  if (between) return { lo: Number(between[1]), hi: Number(between[2]) }
  const ge = text.match(/[≥>]=?\s*([\d.]+)/)
  if (ge) return { lo: Number(ge[1]), hi: null }
  const le = text.match(/[≤<]=?\s*([\d.]+)/)
  if (le) return { lo: null, hi: Number(le[1]) }
  return null
}

/** 实测 vs 标准，判得出的才列原因，判不出不猜。 */
export function reasonsOfDetail(detail: LimsDetail | undefined) {
  const reasons = new Set<string>()
  const items = detail?.items ?? []
  const standards = items.map((item) => stdRange(item.standard))
  for (const sample of detail?.samples ?? []) {
    items.forEach((item, index) => {
      const range = standards[index]
      const raw = String(sample.values?.[index] ?? "")
      if (!range || !raw.trim()) return
      const value = Number(raw.replace(/[^\d.-]/g, ""))
      if (!Number.isFinite(value)) return
      if (
        (range.lo != null && value < range.lo) ||
        (range.hi != null && value > range.hi)
      ) {
        reasons.add(item.name)
      }
    })
  }
  // 粒度/外观这类非元素项在备注里（老 report-builders-quality.js:610-637）
  const note = String(detail?.note_other || detail?.remark || "")
  if (/粒度[^\n；;]*不合格|粒度结论\s*[:：]\s*不合格/.test(note))
    reasons.add("粒度")
  if (/外观[^\n；;]*不合格/.test(note)) reasons.add("外观")
  if (!reasons.size && /不合格/.test(note) && !/^d+#样抽/.test(note))
    reasons.add("其他")
  return [...reasons]
}

type AggregatedBatch = QualityBatchRow & { month: string; reasons: string[] }

/** 名称 → NC 品类：/rawmat 的 NAME2(物料) → NAME0(品类)。 */
function categoryMap(rawmat: RawmatPayload) {
  const map = new Map<string, string>()
  const rows = rawmat.rows ?? []
  for (const row of rows) {
    const category = String(row[1] ?? "").trim()
    const material = String(row[3] ?? "").trim()
    if (!category || !material) continue
    map.set(material, category)
    const base = material.split("/")[0].trim()
    if (base) map.set(base, category)
  }
  return map
}

const num = (value: unknown) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

export function toQualityKpi(
  rows: AggregatedBatch[],
  samples: number,
  scopeLabel: string
) {
  const judged = rows.filter((row) => row.state === "judged")
  const pass = judged.filter((row) => row.verdict === "合格").length
  const fail = judged.filter((row) => row.verdict === "不合格").length
  const unknown = judged.length - pass - fail
  const batches = pass + fail
  return {
    scopeLabel,
    samples,
    batches,
    pass,
    fail,
    unknown,
    rate: batches ? +((pass / batches) * 100).toFixed(1) : null,
  }
}

export function toMonthlyTrend(rows: AggregatedBatch[]): QualityMonth[] {
  const buckets = new Map<string, AggregatedBatch[]>()
  for (const row of rows) {
    if (row.state !== "judged" || !row.month) continue
    const group = buckets.get(row.month) ?? []
    group.push(row)
    buckets.set(row.month, group)
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, group]) => {
      const pass = group.filter((row) => row.verdict === "合格").length
      const fail = group.filter((row) => row.verdict === "不合格").length
      const batches = pass + fail
      return {
        key,
        batches,
        pass,
        fail,
        rate: batches ? +((pass / batches) * 100).toFixed(1) : null,
      }
    })
}

/** 构成区保留三行版式，没有真实分项显示「—」。 */
export function fillBreakdown(lines: QualityLine[]): QualityLine[] {
  return [
    ...lines,
    ...Array.from({ length: Math.max(0, 3 - lines.length) }, (_, index) => ({
      key: `empty-${index}`,
      label: "—",
      amount: 0,
    })),
  ].slice(0, 3)
}

/**
 * 纯聚合：桥的清单 + 明细 + 在检 + 物料档案 → 页面数据契约。
 *
 * 保留这个函数只为钉住「桥聚合时代」的口径单测（quality-data.test.ts）；
 * 线上读路径已改为下面的本地快照，不要再拿它取数。
 */
export function aggregateQuality(args: {
  year: string
  source: string | null
  list: LimsListPayload
  details: LimsBatchPayloads
  intest: LimsIntestPayload
  rawmat: RawmatPayload
}): { payload: QualityPayload; allRows: AggregatedBatch[] } {
  const { year, list, details, intest, rawmat } = args
  const BATCH_RE = /^[A-Za-z0-9()（）]{1,20}$/
  const owners = new Set<string>()
  for (const row of list.rows ?? []) {
    const batch = String(row[0] ?? "").trim()
    if (batch) owners.add(batch)
  }

  type Family = {
    root: string
    month: string
    testDate: string
    material: string
    origin: string
    verdict: QualityBatchRow["verdict"]
    samples: number
    reasons: Set<string>
  }
  const families = new Map<string, Family>()
  let sampleRows = 0

  for (const row of list.rows ?? []) {
    const rawBatch = String(row[0] ?? "").trim()
    if (!BATCH_RE.test(rawBatch) || isExternalBatch(rawBatch)) continue
    const customer = String(row[8] ?? "").trim()
    if (customer && customer !== "品管中心") continue
    const material = cleanLimsValue(row[1])
    if (material === "焊剂回用粉") continue
    const testDate = cleanLimsValue(row[4]).slice(0, 10)
    const month = testDate.slice(0, 7)
    if (!month.startsWith(year)) continue
    const verdict = verdictOfResult(cleanLimsValue(row[5]))
    const root = batchKey(rawBatch)
    if (!root) continue
    sampleRows++
    const existing = families.get(root)
    if (!existing) {
      families.set(root, {
        root,
        month,
        testDate,
        material,
        origin: cleanLimsValue(row[3]),
        verdict,
        samples: 1,
        reasons: new Set(),
      })
    } else {
      existing.samples++
      if (testDate > existing.testDate) {
        existing.testDate = testDate
        existing.month = month
      }
      if (verdict === "不合格") existing.verdict = "不合格"
      else if (verdict === "合格" && existing.verdict === "未判定")
        existing.verdict = "合格"
      if (!existing.material) existing.material = material
      if (!existing.origin) existing.origin = cleanLimsValue(row[3])
    }
  }

  // 明细：归属对账（摘跨家族复制品）+ 不合格原因。
  let detailIndex = 0
  for (const family of families.values()) {
    const detail = details[detailIndex++]?.detail
    if (!detail) continue
    const validSamples = (detail.samples ?? []).filter((sample) => {
      const owner = pickOwner(sample.id, owners)
      return !owner || batchKey(owner) === family.root
    })
    // 整批都是别家的复制品 ⇒ 不参与统计（等价 stale_at IS NULL）
    if ((detail.samples?.length ?? 0) > 0 && validSamples.length === 0) {
      families.delete(family.root)
      continue
    }
    if (family.verdict === "不合格") {
      for (const reason of reasonsOfDetail(detail)) family.reasons.add(reason)
    }
  }

  const allRows: AggregatedBatch[] = [...families.values()]
    .map((family) => ({
      entrust_no: family.root,
      material: family.material || "—",
      origin: family.origin || "—",
      test_date: family.testDate || "—",
      sample_count: family.samples,
      verdict: family.verdict,
      state: "judged" as const,
      fail_items: [...family.reasons].join("；"),
      month: family.month,
      reasons: [...family.reasons],
    }))
    .sort((a, b) => String(b.test_date).localeCompare(String(a.test_date)))

  // 在检批次：老桥在检表没有判定日期，检验日期留「—」，不用送样日期顶替。
  for (const row of intest.rows ?? []) {
    const rawBatch = String(row[0] ?? "").trim()
    if (!BATCH_RE.test(rawBatch) || isExternalBatch(rawBatch)) continue
    const customer = String(row[6] ?? "").trim()
    if (customer && customer !== "品管中心") continue
    allRows.push({
      entrust_no: rawBatch,
      material: cleanLimsValue(row[2]) || "—",
      origin: cleanLimsValue(row[3]) || "—",
      test_date: "—",
      sample_count: num(row[4]) || 1,
      verdict: "未判定",
      state: "testing",
      fail_items: "",
      month: "",
      reasons: [],
    })
  }

  const judgedRows = allRows.filter((row) => row.state === "judged")
  const kpi = toQualityKpi(judgedRows, sampleRows, `${year} 全年（桥检测）`)
  const months = toMonthlyTrend(judgedRows)
  const cats = categoryMap(rawmat)
  const catTotals = new Map<string, { pass: number; fail: number }>()
  const reasonTotals = new Map<string, number>()
  for (const row of judgedRows) {
    const category = categoryOf(row.material, cats)
    const total = catTotals.get(category) ?? { pass: 0, fail: 0 }
    if (row.verdict === "合格") total.pass++
    else if (row.verdict === "不合格") total.fail++
    catTotals.set(category, total)
    if (row.verdict !== "不合格") continue
    for (const reason of row.reasons) {
      reasonTotals.set(reason, (reasonTotals.get(reason) ?? 0) + 1)
    }
  }
  const inflows = [...catTotals.entries()]
    .map(([label, total]) => ({
      key: `cat:${label}`,
      label,
      amount: total.pass,
      batches: total.pass + total.fail,
      rate: total.pass + total.fail
        ? +((total.pass / (total.pass + total.fail)) * 100).toFixed(1)
        : null,
    }))
    // 按批次量（合格+不合格）降序排量；同量再按合格率，最后按名字稳定。
    // ⚠️ 不按率排：3 个样品的塑料制品 100% 顶到第一没有业务意义。
    .sort(
      (a, b) =>
        b.batches - a.batches ||
        (b.rate ?? -1) - (a.rate ?? -1) ||
        a.label.localeCompare(b.label)
    )
    .slice(0, 3)
  const outflows = [...reasonTotals.entries()]
    .map(([label, amount]) => ({ key: `reason:${label}`, label, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)
  const breakdown: QualityBreakdown = {
    inflows: fillBreakdown(inflows),
    outflows: fillBreakdown(outflows),
  }

  const firstMonth = months[0]?.key ?? ""
  const opening = months.find((month) => month.key > firstMonth)
  const openingRate = opening?.rate ?? null

  const payload: QualityPayload = {
    available: true,
    year,
    months,
    kpi,
    breakdown,
    openingRate,
    batches: judgedRows.slice(0, 20),
    batchTotal: judgedRows.length,
    batchPage: 1,
    batchPageSize: 20,
    redline: {
      monthly: kpi.batches,
      batchList: judgedRows.length,
      matched: kpi.batches === judgedRows.length,
    },
    lastImported: "",
    fetchedAt: new Date().toISOString(),
    source: args.source,
  }
  return { payload, allRows }
}

// ── 本地快照（Prisma 直查）──────────────────────────────────────────────────
// 与 Nest 版 QualityService 一一对应：口径、分页、判定归一全部照搬，
// 否则页面数字会和删除前的生产后端对不上。

type SnapshotRow = {
  month: string
  entrustNo: string
  origin: string
  sampleName: string
  spec: string
  testDate: string
  failItems: string
  labVerdict: string
}

/** 判定三分：让步/特采单列 conc，不混进合格率分子分母（与 Nest 一致）。 */
type Verdict = "pass" | "fail" | "conc" | null

function verdictOf(value: string | null | undefined): Verdict {
  const text = String(value ?? "").trim()
  if (!text) return null
  if (/让步|特采|降级|放行使用/.test(text)) return "conc"
  if (/不合格|不符合|判退|拒收|退货/.test(text)) return "fail"
  if (/合格|符合|通过|正常/.test(text)) return "pass"
  return null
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
const globalCache = globalThis as unknown as {
  /** ⛔ 不再常驻 23.4 万行原始数组：改为缓存按年聚合结果（约 4 万批）。 */
  __qualityAggregateCache?: Map<string, { at: number; agg: YearAggregate }>
  __qualityCategoryCache?: { at: number; map: Map<string, string> }
  /** 轻量年度列表（几个字符串），供默认年份推断，避免为选年份拉全量行。 */
  __qualityYearsCache?: { at: number; years: string[] }
  __homeQualityCache?: { at: number; data: HomeQualitySummary }
}

/**
 * 单次读（游标分页，批完弃引用），不再跨请求持有。
 * year 非空时只查该年月份，避免为一个年份的全表聚合反复读 23.8 万行；
 * 不传 year 的全量读只剩对账基准（测试用），线上质量页不再调用。
 */
async function snapshotRows(year = ""): Promise<SnapshotRow[]> {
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

/**
 * 检测样品名 → NC 品类，全局唯一的匹配入口（三处聚合都走这里）。
 *
 * LIMS 检测委托的样品名没有物料编码，命名习惯与 NC 库存档案不同（如
 * "不锈钢丝H00Cr21Ni10T"、"盘条H08G"）。匹配按顺序：
 *   1. 精确名 / 括号基础名（NC 主数据在 categoryLookup 里已展开）
 *   2. 前缀：样品名以某个 NC 物料名开头（老项目 catmap.js 的 LIKE 前缀等价）
 *   3. 特例关键词兜底（老项目 catmap.js REBUILD_SQL 的同款规则）
 * ⛔ 展示层统一用 NC 二级细类：命中 ROOT_CLASS_NAMES（钢材/焊接材料/钛系列…）
 *    说明映射停在了一级，必须继续降级，不能让「钢材」和「碳钢盘条」并列。
 * 全部落空才「未分类」——不猜品类，但把能确定的命名变体收回来。
 */
const CATEGORY_KEYWORDS: [RegExp, string][] = [
  [/钢带/, "钢带"],
  [/焊带/, "焊带"],
  [/水玻璃|硅钛酸钾/, "化工粉料"],
  [/还原铁粉|硼铁/, "铁合金粉"],
  [/锌锭|锡锭|钨条|镍板|阴极铜/, "有色金属块"],
  [/绢云母|金红石/, "矿石粉"],
  [/盘条/, "碳钢盘条"],
  [/不锈钢丝/, "不锈钢丝"],
  [/药芯焊丝/, "药芯焊丝"],
  [/钛/, "钛系列粉"],
  [/纸箱|瓦楞/, "纸箱"],
  [/打包带/, "塑料制品"],
]

export function categoryOf(name: string, map: Map<string, string>): string {
  const raw = String(name ?? "").trim()
  if (!raw) return "未分类"
  const base = raw.split(/[（(]/)[0].trim()
  const exact = map.get(raw) ?? (base ? map.get(base) : undefined)
  if (exact && !ROOT_CLASS_NAMES.has(exact)) return exact
  // 前缀匹配：只认够长的 NC 物料名，避免短名误伤。
  let best = ""
  let bestCategory = ""
  for (const [key, category] of map) {
    if (
      key.length >= 3 &&
      raw.startsWith(key) &&
      key.length > best.length &&
      !ROOT_CLASS_NAMES.has(category)
    ) {
      best = key
      bestCategory = category
    }
  }
  if (bestCategory) return bestCategory
  for (const [pattern, category] of CATEGORY_KEYWORDS) {
    if (pattern.test(raw)) return category
  }
  return "未分类"
}

/** 名称 → NC 品类，取迁移过来的物料主数据；未命中的留「未分类」，不猜。 */
async function categoryLookup(): Promise<Map<string, string>> {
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

/** 默认年份：SQL 只取 DISTINCT 月份（几行），不拉 23.4 万原始行。 */
async function defaultQualityYear(): Promise<string> {
  const cached = globalCache.__qualityYearsCache
  if (cached && Date.now() - cached.at < SNAPSHOT_TTL_MS) {
    return pickYear(cached.years)
  }
  const found = await prisma.$queryRawUnsafe<{ ym: string }[]>(
    `SELECT DISTINCT month AS ym FROM quality_tests
      WHERE month <> '' AND stale_at IS NULL ORDER BY month`
  )
  const years = found.map((row) => row.ym.slice(0, 4))
  globalCache.__qualityYearsCache = { at: Date.now(), years }
  return pickYear(years)
}

function pickYear(years: string[]): string {
  const current = String(new Date().getFullYear())
  if (years.includes(current)) return current
  return years.reduce((max, y) => (y > max ? y : max), "")
}

function groupVerdicts(rows: SnapshotRow[]): Map<string, Verdict[]> {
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
function summarize(groups: Map<string, Verdict[]>, samples: number) {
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

  // 一次按月份分桶（原实现每月重复 filter 全量 yearRows，O(月数×N)）。
  const byMonth = new Map<string, SnapshotRow[]>()
  for (const row of yearRows) {
    const bucket = byMonth.get(row.month) ?? []
    bucket.push(row)
    byMonth.set(row.month, bucket)
  }
  const months: QualityMonth[] = [...byMonth.keys()]
    .sort()
    .map((key) => {
      const bucket = byMonth.get(key) ?? []
      const counts = summarize(groupVerdicts(bucket), bucket.length)
      return {
        key,
        batches: counts.batches,
        pass: counts.pass,
        fail: counts.fail,
        rate: counts.rate,
      }
    })

  // 批次聚合只算一次：表格行、KPI、类别构成都从同一批批次出发。
  // ⛔ 类别构成绝不能按样品行数统计——UI 标的是「批次数」，行数会把一批多个样品
  //    重复计入（2026 行数 1.36 万 vs 批次 2428）。
  const batchAggs = aggregateBatches(yearRows)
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

export type QualitySnapshotQuery = {
  year?: string
  page?: number
  pageSize?: number
  search?: string
  verdict?: string
  status?: string
}

/**
 * 质量分析快照：批次行 + 分页 + KPI/趋势/构成。
 *
 * `judgedTotal` 必须在追加在检行之前取 —— 它只统计已判定批次，
 * 在检队列不进合格率分母。
 */
export async function qualitySnapshot(
  query: QualitySnapshotQuery = {}
): Promise<QualityPayload> {
  // 按年聚合走缓存（约 4 万批），不再每次从 23.4 万原始行派生。
  const year = query.year || await defaultQualityYear()
  const { kpi, months, judgedList, categoryPass, categoryTotal, reasonFail } =
    await yearAggregate(year)

  // judgedList 是缓存对象，追加 testing/筛选前必须复制，绝不原地改缓存。
  let list: QualityBatchRow[] = [...judgedList]
  // 红线只跟已判定批次比；在检队列是另一口径，不进合格率分母。
  const judgedTotal = list.length

  const testingRows = await prisma.qualityTesting.findMany({
    orderBy: { seq: "asc" },
  })
  for (const item of testingRows) {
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
    if (list.some((row) => row.entrust_no === item.entrustNo)) continue
    list.push({
      entrust_no: item.entrustNo,
      material: field("样品名称") || "未命名",
      origin: field("产地") || "—",
      spec: field("规格"),
      test_date: field("送样日期") || field("批准日期") || "",
      sample_count: Number(field("件数")) || 1,
      verdict: "未判定",
      state: "testing",
      fail_items: "",
    })
  }

  const search = query.search?.trim().toUpperCase()
  if (search) {
    list = list.filter(
      (row) =>
        row.entrust_no.toUpperCase().includes(search) ||
        row.material.toUpperCase().includes(search)
    )
  }
  if (query.verdict && query.verdict !== "all") {
    list = list.filter((row) => row.verdict === query.verdict)
  }
  if (query.status === "judged" || query.status === "testing") {
    list = list.filter((row) => row.state === query.status)
  }
  list.sort((a, b) => String(b.test_date).localeCompare(String(a.test_date)))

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
  page?: number
  pageSize?: number
  status?: "all" | "judged" | "testing"
  search?: string
  verdict?: "合格" | "不合格" | "未判定"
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
  const data = await qualitySnapshot({
    page: Math.max(1, Math.trunc(query.page ?? 1) || 1),
    pageSize: Math.min(100, Math.max(1, Math.trunc(query.pageSize ?? 20) || 20)),
    search: query.search,
    verdict: query.verdict,
    status: query.status === "judged" || query.status === "testing" ? query.status : undefined,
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

// ── 单条委托的检测明细 ──────────────────────────────────────────────────────
// 取数顺序（与 Nest 一致）：
//   1. 库里 quality_test_items 快照（历史批次全靠它）
//   2. 桥：表头模糊查，明细优先按 lims_rowid 精确取，再退回模糊查自带的 detail
// 桥挂了、或桥上没有这条委托，只要库里有快照就照常出页面。

export type QualityDetailResult = { value: string; pass: boolean | null }
export type QualityDetailItem = {
  name: string
  standard: string
  results: QualityDetailResult[]
}
export type QualityDetail = {
  entrustNo: string
  sampleName: string
  origin: string
  spec: string
  testDate: string
  status: string
  verdict: string
  remark: string
  sampleIds: string[]
  items: QualityDetailItem[]
}

type BatchItem = { name?: string; standard?: string }
type BatchSample = { id?: string; values?: unknown[] }
type BatchDetail = {
  items?: BatchItem[]
  samples?: BatchSample[]
  remark?: string
  note_other?: string
  note_judge?: string
  // 库里 detail_json 可能带 result 字段，这里不读，但也不能让类型挡路。
  [key: string]: unknown
}
type BatchPayload = {
  columns?: string[]
  rows?: unknown[][]
  detail?: BatchDetail
}
type DetailFacts = {
  sampleName: string
  origin: string
  spec: string
  testDate: string
  status: string
  verdict: string
  remark: string
}

/** 标准区间解析（与同步侧同一口径，判不出返回 null）。 */
function standardRange(standard: string | null | undefined): {
  lo: number | null
  hi: number | null
} | null {
  const text = String(standard ?? "").replace(/\s+/g, "")
  if (!text) return null
  const between = text.match(/([\d.]+)[~～\-]([\d.]+)/)
  if (between) return { lo: Number(between[1]), hi: Number(between[2]) }
  const ge = text.match(/[≥>]=?([\d.]+)/)
  if (ge) return { lo: Number(ge[1]), hi: null }
  const le = text.match(/[≤<]=?([\d.]+)/)
  if (le) return { lo: null, hi: Number(le[1]) }
  return null
}

/**
 * 单个实测值是否达标：true 达标 / false 超出 / null 无从判断。
 * null 时页面显示「未判定」，不能算合格，也不能算超标。
 */
export function judgeValue(
  value: string | null | undefined,
  standard: string | null | undefined
): boolean | null {
  const raw = String(value ?? "").trim()
  if (!raw || !/\d/.test(raw)) return null
  const range = standardRange(standard)
  if (!range) return null
  const parsed = Number(raw.replace(/[^\d.\-]/g, ""))
  if (!Number.isFinite(parsed)) return null
  if (range.lo != null && parsed < range.lo) return false
  if (range.hi != null && parsed > range.hi) return false
  return true
}

/** 库里已同步的判定（桥的 presult 缺失时兜底）。 */
async function verdictFromDb(batch: string) {
  const root = batchKey(batch) || batch
  const synced = await prisma.qualityTest
    .findFirst({
      where: { staleAt: null, OR: [{ entrustNo: batch }, { entrustNo: root }] },
      select: { labVerdict: true, verdict: true },
      orderBy: { testDate: "desc" },
    })
    .catch(() => null)
  return String(synced?.labVerdict || synced?.verdict || "").trim()
}

/**
 * 明细快照：老库迁来的 quality_test_items，按家族根聚合（老项目
 * testsByFamily / detailByRowid 的等价实现）。同族的 F/N/D/Z/B/X 派生批
 * 虽是独立委托，但报告聚合到主批时都能查到，所以这里按家族根一起取。
 */
async function libraryDetail(batch: string): Promise<{
  facts: DetailFacts
  items: BatchItem[]
  samples: BatchSample[]
  remark: string
} | null> {
  const root = batchKey(batch) || batch
  // 家族根自己 + 以家族根为前缀的派生批；同批号只取一条，避免重复样品。
  const rows = await prisma.qualityTestItem.findMany({
    where: { OR: [{ batch: root }, { batch: { startsWith: root } }] },
    orderBy: { batch: "asc" },
    take: 100,
  })
  const usable = rows.filter((row) => (row.detailJson || "").length > 0)
  if (!usable.length) return null

  // items 以第一条为准；同族各批顺序不保证一致，samples 按项目名对齐。
  const first = usable[0]
  let detail: BatchDetail = {}
  try {
    detail = JSON.parse(first.detailJson || "{}") as BatchDetail
  } catch {
    detail = {}
  }
  const items = (detail.items ?? []).map((item) => ({
    name: String(item.name ?? "").trim(),
    standard: String(item.standard ?? "").trim(),
  }))
  const samples: BatchSample[] = []
  for (const row of usable) {
    let one: BatchDetail = {}
    try {
      one = JSON.parse(row.detailJson || "{}") as BatchDetail
    } catch {
      continue
    }
    const rowNames = (one.items ?? []).map((item) =>
      String(item.name ?? "").trim()
    )
    for (const sample of one.samples ?? []) {
      samples.push({
        id: sample.id,
        values: items.map((item, index) => {
          const at = rowNames.indexOf(item.name)
          return sample.values?.[at >= 0 ? at : index]
        }),
      })
    }
  }

  // 判定以库里已同步的结论为准（快照的 result 可能停在旧值）。
  const verdict = (await verdictFromDb(batch)) || String(first.result ?? "").trim()
  const remark = String(detail.note_other || detail.remark || "").trim()
  return {
    facts: {
      sampleName: first.name,
      origin: first.factory,
      spec: first.spec,
      testDate: first.judgeDate,
      status: first.status,
      verdict,
      remark,
    },
    items,
    samples,
    remark,
  }
}

/**
 * 在检批次明细快照：直接从 quality_testing.detail 读（同步侧写入的桥 detail
 * 完整对象），命中即秒开、不打桥。委托头优先取 detail 里的
 * sample/factory/spec/judgeDate/status/remark 等字段，缺的再按 qualitySnapshot
 * 的 field(name) 口径从 rowData + zhColumns 回退。任何解析失败都返回 null，
 * 交给后面的打桥兜底，绝不把页面打挂。
 */
async function testingDetail(batch: string): Promise<{
  facts: DetailFacts
  items: BatchItem[]
  samples: BatchSample[]
  remark: string
} | null> {
  try {
    const root = batchKey(batch) || batch
    // 精确批优先；派生批（分样）回退家族主批，两种号都能点开。
    let row = await prisma.qualityTesting.findUnique({
      where: { entrustNo: batch },
    })
    if (!(row?.detail || "").trim()) {
      const family = await prisma.qualityTesting.findMany({
        where: { entrustNo: { in: [...new Set([batch, root])] } },
        orderBy: { seq: "asc" },
      })
      row = family.find((item) => (item.detail || "").trim().length > 0) ?? row ?? null
    }
    const raw = (row?.detail || "").trim()
    if (!raw) return null

    const detail = JSON.parse(raw) as BatchDetail
    if (!detail || typeof detail !== "object" || Array.isArray(detail)) return null

    // 单批 detail 自带完整 items/samples，values 顺序即 items 顺序。
    const items: BatchItem[] = (Array.isArray(detail.items) ? detail.items : []).map(
      (item) => ({
        name: String(item?.name ?? "").trim(),
        standard: String(item?.standard ?? "").trim(),
      })
    )
    const samples: BatchSample[] = (
      Array.isArray(detail.samples) ? detail.samples : []
    ).map((sample) => ({
      id: sample?.id,
      values: Array.isArray(sample?.values) ? sample.values : [],
    }))
    if (!items.length && !samples.length) return null

    // detail 是桥的完整对象（batch/sample/result/inspector/remark/note_*/items/samples），
    // 委托头字段优先取这里；缺的再走 rowData + zhColumns 的 field(name) 回退。
    const fromDetail = (...keys: string[]) => {
      for (const key of keys) {
        const value = (detail as Record<string, unknown>)[key]
        if (value != null && String(value).trim()) return String(value).trim()
      }
      return ""
    }
    let columns: string[] = []
    let values: unknown[] = []
    try {
      columns = JSON.parse(row!.zhColumns) as string[]
      values = JSON.parse(row!.rowData) as unknown[]
    } catch {
      // 坏 JSON 只让回退字段留空，明细照常返回。
    }
    const field = (name: string) =>
      Array.isArray(columns) && Array.isArray(values)
        ? String(values[columns.indexOf(name)] ?? "").trim()
        : ""

    const remark = fromDetail("note_other", "remark") || field("备注")
    return {
      facts: {
        sampleName: fromDetail("sample", "sampleName") || field("样品名称") || "未命名",
        origin: fromDetail("factory", "origin") || field("产地") || "—",
        spec: fromDetail("spec") || field("规格"),
        testDate:
          fromDetail("judgeDate", "testDate") ||
          field("送样日期") ||
          field("批准日期") ||
          "",
        status: fromDetail("status") || field("状态") || field("检测状态") || "检测中",
        // 判定口径不变：在检批次一律「未判定」，不进合格率分母。
        verdict: "未判定",
        remark,
      },
      items,
      samples,
      remark,
    }
  } catch {
    // JSON.parse 失败、字段缺失、Prisma 异常：安全返回 null，交打桥兜底。
    return null
  }
}

/** 按库里记的 LIMS rowid 精确取明细（同族多批合并）。取不到返回 null。 */
async function detailByRowid(batch: string) {
  const root = batchKey(batch) || batch
  const known = await prisma.qualityTest.findMany({
    where: {
      staleAt: null,
      limsRowid: { not: "" },
      OR: [{ entrustNo: batch }, { entrustNo: root }],
    },
    select: { limsRowid: true },
    take: 100,
  })

  const rowids = [
    ...new Set(
      known
        .map((item) => String(item.limsRowid ?? "").trim())
        .filter((rowid) => /^\d{1,12}$/.test(rowid))
    ),
  ]
  if (!rowids.length) return null

  const payload = await qualityBridgeGet<
    { detail?: BatchDetail } | { detail?: BatchDetail }[]
  >(`/lims/batch?rowid=${rowids.join(",")}&detail=true`, 45000)
  const records = (Array.isArray(payload) ? payload : [payload]).filter(
    (record): record is { detail: BatchDetail } => Boolean(record?.detail)
  )
  if (!records.length) return null

  // 同族各批的检测项顺序不保证一致：按项目名对齐，名对不上才退回同下标。
  const items = (records[0].detail.items ?? []).map((item) => ({
    name: String(item.name ?? "").trim(),
    standard: String(item.standard ?? "").trim(),
  }))
  const samples: BatchSample[] = []
  for (const record of records) {
    const names = (record.detail.items ?? []).map((item) =>
      String(item.name ?? "").trim()
    )
    for (const sample of record.detail.samples ?? []) {
      samples.push({
        id: sample.id,
        values: items.map((item, index) => {
          const at = names.indexOf(item.name)
          return sample.values?.[at >= 0 ? at : index]
        }),
      })
    }
  }

  const first = records[0].detail
  return {
    items,
    samples,
    remark: first.note_other || first.note_judge || first.remark || "",
  }
}

/** 组装页面用的响应：检测项 × 样品的实测值与达标判定。 */
function toDetailResponse(
  batch: string,
  facts: DetailFacts,
  items: BatchItem[],
  samples: BatchSample[]
): QualityDetail {
  const cleanItems = items.map((item) => ({
    name: String(item.name ?? "").trim(),
    standard: String(item.standard ?? "").trim(),
  }))
  const sampleIds = samples
    .map((sample) => String(sample.id ?? "").trim())
    .filter(Boolean)

  return {
    entrustNo: batch,
    sampleName: facts.sampleName,
    origin: facts.origin,
    spec: facts.spec,
    testDate: facts.testDate,
    status: facts.status,
    verdict: facts.verdict,
    remark: String(facts.remark ?? "").trim(),
    sampleIds: sampleIds.length ? sampleIds : [batch],
    items: cleanItems.map((item, index) => ({
      name: item.name,
      standard: item.standard,
      results: (samples.length ? samples : [{ values: [] }]).map((sample) => {
        const value = String(sample.values?.[index] ?? "").trim()
        return { value, pass: judgeValue(value, item.standard) }
      }),
    })),
  }
}

export class QualityDetailError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
    this.name = "QualityDetailError"
  }
}

/**
 * 单条委托的检测明细。老项目 /api/lims/detail 的做法：本地优先 + 写回。
 *
 * 本地有两处明细快照：已判定读 quality_test_items，在检读 quality_testing.detail；
 * 命中任一处就秒回（不打桥）。都没有才问桥，问到的明细写回快照，下次秒开。
 * 三处都没有才抛 QualityDetailError（页面据此显示「读不到」并给出原因），
 * 绝不拿空表糊过去。
 */
export async function qualityBatchDetail(entrustNo: string): Promise<QualityDetail> {
  const batch = String(entrustNo ?? "").trim()
  if (!/^[A-Za-z0-9()（）]{1,20}$/.test(batch)) {
    throw new QualityDetailError("委托编号不合法", 400)
  }

  // ⭐ 本地优先：命中快照直接返回，连一次桥都不打 —— 点开秒开、桥挂也能看。
  const cached = await libraryDetail(batch).catch(() => null)
  if (cached) {
    return toDetailResponse(batch, cached.facts, cached.items, cached.samples)
  }
  // 已判定明细没有；在检批次改从 quality_testing.detail 读，命中同样秒开。
  const testing = await testingDetail(batch)
  if (testing) {
    return toDetailResponse(batch, testing.facts, testing.items, testing.samples)
  }

  let payload: BatchPayload | null = null
  let bridgeError = ""
  try {
    payload = await qualityBridgeGet<BatchPayload>(
      `/lims/batch?batch=${encodeURIComponent(batch)}&detail=true`,
      30000
    )
  } catch (error) {
    bridgeError = error instanceof Error ? error.message : String(error)
  }

  const cols = payload?.columns ?? []
  const row = payload?.rows?.[0] ?? []

  // 桥上没有这一行，本地也没有快照：如实报错，不返回空表。
  if (!row.length) {
    if (bridgeError) {
      console.error("LIMS 桥查询失败", bridgeError)
      throw new QualityDetailError("LIMS 桥查询失败，请稍后重试", 502)
    }
    throw new QualityDetailError("桥里没有这条委托的检测记录", 404)
  }

  // 按桥给的列名取值，列序变了也不会错位；取不到时退回已知下标。
  const pick = (name: string, fallback: number) => {
    const at = cols.indexOf(name)
    return String(row[at >= 0 ? at : fallback] ?? "").trim()
  }

  const bridgeDetail: {
    items: BatchItem[]
    samples: BatchSample[]
    remark: string
  } | null =
    (payload?.detail?.items?.length ?? 0) > 0
      ? {
          items: payload!.detail!.items ?? [],
          samples: payload!.detail!.samples ?? [],
          remark: payload!.detail!.note_other || payload!.detail!.remark || "",
        }
      : null

  // 本地没快照才走到这里：按 rowid 取同族全部样品（家族聚合），
  // 取不到再用这次 batch 查询自带的 detail。
  const resolved =
    (await detailByRowid(batch).catch(() => null)) ??
    bridgeDetail ??
    { items: [], samples: [], remark: "" }

  // 桥的行里 presult 偶尔是空的（明细有了但没回填判定列），此时退回库里
  // 已同步的判定，别把一块已判不合格的委托显示成「检测中」。
  let verdict = pick("presult", 11)
  if (!verdict) verdict = await verdictFromDb(batch)

  const facts: DetailFacts = {
    sampleName: pick("samplemainname", 3),
    origin: pick("factory", 5),
    spec: pick("samplestyle", 7),
    testDate: pick("pddate", 10) || pick("pzdate", 9) || pick("songdate", 8),
    status: pick("statusid", 2),
    verdict,
    remark: String(resolved.remark ?? "").trim(),
  }

  // ⭐ 写回（write-through）：老项目 landLimsDetail 的等价实现。桥查到的
  // 明细落进 quality_test_items，下次同批/同族点开直接命中本地、不再打桥。
  if (resolved.items.length || resolved.samples.length) {
    await saveLibraryDetail(batch, facts, resolved).catch(() => {
      // 写回失败不影响本次返回；下次仍可问桥。
    })
  }

  return toDetailResponse(batch, facts, resolved.items ?? [], resolved.samples ?? [])
}

/**
 * 把桥查到的明细写回 quality_test_items（老项目 landLimsDetail 等价）。
 * 同族批号各自存一条：家族聚合读的时候会按家族根把它们并起来。
 */
async function saveLibraryDetail(
  batch: string,
  facts: DetailFacts,
  detail: { items: BatchItem[]; samples: BatchSample[]; remark: string }
): Promise<void> {
  const root = batchKey(batch) || batch
  const detailJson = JSON.stringify({
    items: detail.items,
    samples: detail.samples,
    remark: detail.remark,
    note_other: detail.remark,
  })
  const at = new Date().toISOString()
  await prisma.qualityTestItem.upsert({
    where: { batch },
    create: {
      batch,
      month: String(facts.testDate ?? "").slice(0, 7),
      name: facts.sampleName,
      spec: facts.spec,
      factory: facts.origin,
      judgeDate: facts.testDate,
      result: facts.verdict,
      status: facts.status,
      detailJson,
      syncedAt: at,
    },
    update: {
      name: facts.sampleName,
      spec: facts.spec,
      factory: facts.origin,
      judgeDate: facts.testDate,
      result: facts.verdict,
      status: facts.status,
      detailJson,
      syncedAt: at,
    },
  })
  // 派生批也记一条指向同一份明细，保证从任一派生号点开都能命中本地。
  if (root !== batch) {
    await prisma.qualityTestItem.upsert({
      where: { batch: root },
      create: {
        batch: root,
        month: String(facts.testDate ?? "").slice(0, 7),
        name: facts.sampleName,
        spec: facts.spec,
        factory: facts.origin,
        judgeDate: facts.testDate,
        result: facts.verdict,
        status: facts.status,
        detailJson,
        syncedAt: at,
      },
      update: {
        name: facts.sampleName,
        spec: facts.spec,
        factory: facts.origin,
        judgeDate: facts.testDate,
        result: facts.verdict,
        status: facts.status,
        detailJson,
        syncedAt: at,
      },
    })
  }
}

/** 明细页取数：查不到就抛，让页面显示「读不到」，不拿空表糊过去。 */
export async function getQualityBatchDetail(
  entrustNo: string
): Promise<QualityDetail> {
  return qualityBatchDetail(entrustNo)
}

// ── 参照标准 ────────────────────────────────────────────────────────────────
// 标准知识库还没迁到新后端，这一步读老采购中心的 /api/standards/by-material
// （核心词匹配，与老版详情页同一接口、同一口径）。取不到就返回 null，
// 页面上如实显示「未匹配到知识库标准」，不猜。

export type MaterialStandard = {
  standardNo: string
  materialName: string
}

/**
 * 按物料查标准号（质量明细页「参照标准」）。
 * 2026-11-30：改读本地 material_standard，不再代理老系统。
 * 口径与 /api/standards/by-material 一致：先精确，再退化到去规格的包含匹配。
 */
export async function getMaterialStandard(
  material: string
): Promise<MaterialStandard | null> {
  const name = String(material ?? "").trim()
  if (!name) return null

  const exact = await prisma.materialStandard.findFirst({
    where: { materialName: name, status: "active" },
    select: { standardNo: true, materialName: true },
  })
  if (exact) {
    return {
      standardNo: exact.standardNo || "—",
      materialName: exact.materialName || name,
    }
  }

  const core = name
    .replace(/[（(][^）)]*[）)]/g, "")
    .replace(/[A-Za-z0-9\s./-]+$/g, "")
    .trim()
  const fuzzy = await prisma.materialStandard.findFirst({
    where: {
      status: "active",
      OR: [
        { materialName: { contains: core || name } },
        { grade: { contains: name } },
      ],
    },
    select: { standardNo: true, materialName: true },
  })
  if (!fuzzy) return null
  return {
    standardNo: fuzzy.standardNo || "—",
    materialName: fuzzy.materialName || name,
  }
}

// ── 同一物料的近期批次 ──────────────────────────────────────────────────────
// 明细页的上下文：这次不合格是个例还是这批货普遍如此。取不到就空数组，
// 页面不显示这块，不编数据。

export type RecentBatch = {
  entrustNo: string
  testDate: string
  verdict: string
}

export async function qualityRecentBatches(material: string, limit = 6) {
  const name = String(material ?? "").trim()
  if (!name) return { ok: true, rows: [] as RecentBatch[] }

  const found = await prisma.qualityTest.findMany({
    where: { sampleName: name, staleAt: null, month: { not: "" } },
    select: {
      entrustNo: true,
      testDate: true,
      labVerdict: true,
      verdict: true,
    },
    orderBy: { testDate: "desc" },
    take: 400,
  })

  const seen = new Set<string>()
  const rows: RecentBatch[] = []
  for (const row of found) {
    // 送样编码 S 结尾的实验批不进列表，与统计口径一致。
    if (isExternalBatch(row.entrustNo)) continue
    const key = batchKey(row.entrustNo)
    if (!key || seen.has(key)) continue
    seen.add(key)
    rows.push({
      entrustNo: key,
      testDate: row.testDate,
      verdict: String(row.labVerdict || row.verdict || "").trim(),
    })
    if (rows.length >= Math.min(50, Math.max(1, limit))) break
  }
  return { ok: true, rows }
}

export async function getRecentBatches(
  material: string,
  limit = 6
): Promise<RecentBatch[]> {
  const data = await qualityRecentBatches(material, limit)
  return data.rows
}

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
  rate: number
  prevRate: number
  diff: number
  pass: number
  fail: number
  batches: number
  /** 全量累计口径：按批次数取前四品类。 */
  categories: { name: string; batches: number; rate: number }[]
  categoryTotalBatches: number
  lowest: { name: string; batches: number; rate: number } | null
  /** 最新月 verdict=不合格 的批次明细（按检验日期倒序，最多取 6 批给首页展示）。 */
  failBatches: { no: string; material: string; failItems: string }[]
  fetchedAt: string
}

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
      rate: s.rate ?? 0,
    }
  }
  const cur = kpiOf(period)
  const pre = kpiOf(prevPeriod)

  // 品类累计口径：全库按批去重，品类按 NC 映射，未命中留「未分类」不猜。
  const groups = groupVerdicts(all)
  const batchCategory = new Map<string, string>()
  for (const row of all) {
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
    .filter((c) => c.batches > 0)
    .sort((a, b) => a.rate - b.rate)[0]

  return {
    period,
    prevPeriod,
    rate: cur.rate,
    prevRate: pre.rate,
    diff: +(cur.rate - pre.rate).toFixed(1),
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

  // 月度桶按 (month, batchKey)、品类桶按 batchKey 全局归并；与旧版 groupVerdicts
  // 的两处调用点一一对应（旧版月度是 groupVerdicts(byMonth[month])，品类是
  // groupVerdicts(all)）。
  const byMonthBatch = new Map<string, { fail: boolean; conc: boolean; pass: boolean }>()
  const byBatch = new Map<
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
    const m = byMonthBatch.get(mk) ?? { fail: false, conc: false, pass: false }
    m.fail ||= flags.fail
    m.conc ||= flags.conc
    m.pass ||= flags.pass
    byMonthBatch.set(mk, m)
    const g = byBatch.get(key) ?? {
      fail: false,
      conc: false,
      pass: false,
      sampleName: String(row.sampleName || "未命名"),
    }
    g.fail ||= flags.fail
    g.conc ||= flags.conc
    g.pass ||= flags.pass
    byBatch.set(key, g)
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
      rate: batches ? +((pass / batches) * 100).toFixed(1) : 0,
    }
  }
  const cur = kpiOf(period)
  const pre = kpiOf(prevPeriod)

  const catStats = new Map<
    string,
    { pass: number; fail: number; batches: number; rate: number }
  >()
  for (const [, flags] of byBatch) {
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
    .filter((c) => c.batches > 0)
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
    diff: +(cur.rate - pre.rate).toFixed(1),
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
