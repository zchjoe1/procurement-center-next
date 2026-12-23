/**
 * 质量分析 · 纯口径规则与聚合（无 DB 访问）。
 * 自 lib/quality-data.ts 拆出（2026-12-21）：清洗、批次归并、判定三分、品类匹配、
 * KPI / 趋势 / 构成聚合。展示与统计的判定口径以这里为唯一入口。
 */
import {
  type QualityBatchRow,
  type QualityBreakdown,
  type QualityLine,
  type QualityMonth,
  type QualityPayload,
} from "../quality-contract"
import { ROOT_CLASS_NAMES } from "../material-classes"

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

/** 送样编码 S：只剔数字后紧跟 S 的批（老 report-builders-quality.js:72）。
 *  派批归一并剥 N1/F1 等尾缀后再判一次：A67002SN1 的家族根是 A67002S，
 *  若只看原始编号会漏过，导致末位 S 的送样批混入 judgedList。 */
export function isExternalBatch(batch: string) {
  const raw = String(batch ?? "")
  return /\dS\d*$/.test(raw) || /\dS\d*$/.test(batchKey(raw))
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


/** 判定三分：让步/特采单列 conc，不混进合格率分子分母（与 Nest 一致）。 */
export type Verdict = "pass" | "fail" | "conc" | null

export function verdictOf(value: string | null | undefined): Verdict {
  const text = String(value ?? "").trim()
  if (!text) return null
  if (/让步|特采|降级|放行使用/.test(text)) return "conc"
  if (/不合格|不符合|判退|拒收|退货/.test(text)) return "fail"
  if (/合格|符合|通过|正常/.test(text)) return "pass"
  return null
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
