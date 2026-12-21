/**
 * 质量分析 · 单条委托的检测明细（qualityBatchDetail / getQualityBatchDetail）。
 * 自 lib/quality-data.ts 拆出（2026-12-21）。
 */
import { prisma } from "../db"
import { qualityBridgeGet } from "../quality-bridge"
import { batchKey } from "./aggregate"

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
