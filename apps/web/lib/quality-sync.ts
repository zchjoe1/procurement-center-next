import { prisma } from "./db"
import { qualityBridgeGet, rowsOf } from "./quality-bridge"
import { batchKey, isExternalBatch } from "./quality-data"

/**
 * LIMS 桥增量同步（Nest 版 quality-sync.service.ts 的移植）。
 *
 * ⛔ 只在 POST 里触发，不注册定时器：Next 的 route handler 没有模块生命周期，
 *    进程随时可能被回收/并发起多份，定时同步会变成「谁都在跑、谁都没跑完」。
 *    生产环境由外部调度打 POST /api/quality/sync。
 *
 * 写窗口 = 本月 + 上月：月初几天上月收尾批次还在陆续判定，只拉当月会漏。
 * stale 对账只作用于当月 —— LIMS 会把上月归档，navigate 按月清会把历史整片误杀。
 */

type LimsListPayload = { columns?: string[]; rows?: unknown[][] }
type Detail = {
  // 桥 detail 的完整对象（生产库 quality_test_items.detail_json 同款）：
  // 除 items/samples 外还有 batch/sample/result/inspector/note_* 等，落库时须原样保留。
  batch?: string
  sample?: string
  result?: string
  inspector?: string
  remark?: string
  note_check?: string
  note_judge?: string
  note_other?: string
  items?: { name?: string; standard?: string }[]
  samples?: { id?: string; values?: unknown[] }[]
  [key: string]: unknown
}
type LimsDetailPayload = { detail?: Detail }[]

const ENTITY = /&(nbsp|amp|lt|gt|quot|#\d+);/i
const BATCH_RE = /^[A-Za-z0-9()（）]{1,20}$/
const CHUNK = 100
/**
 * 在检明细复用窗口：30 分钟内不重复拉同一批（照老项目 LIMS_TESTING_DETAIL_MAX_AGE_MS）。
 * 同步 4h 一次，窗口内复用库内 detail，超龄/空则重拉，桥失败的单批下轮自动补。
 */
const TESTING_DETAIL_MAX_AGE_MS = 30 * 60 * 1000
/**
 * 读批大小：Prisma findMany 一次最多拿 SCAN_PAGE 行，边读边处理、批完弃引用。
 * ⚠️ 不能全量 findMany：23 万行一次性进 JS 堆 + Prisma native 解析 buffer，
 *    峰值分配铺满 glibc arena 且不 trim，生产 RSS 从 130MB 冲到 1GB（实测）。
 *    游标分页从源头压低峰值，不靠 MALLOC_ARENA_MAX 兜底。
 */
const SCAN_PAGE = 500
/**
 * 在检队列只取这三种内部状态；LIMS 的 /lims/intest 默认还回传「已批准」行，
 * 显式过滤让已批准批从在检列表离开，由 landLeaving 按 /lims/batch 的 statusid 落地。
 * 注意与 fetchTestingDetail 的四态参数不同：那边要取已批准批的明细，这边不要。
 */
const INTEST_ACTIVE_STATUS = "待评审,检测中,检测完"
/**
 * 离队落地行的来源标记。stale 对账只扫 src="lims"（/lims/list 回传的行），
 * 而 LIMS 已批准批不会出现在 /lims/list 里，若共用 "lims" 下一轮就会被误标 stale。
 * 日后 /lims/list 回传同批时，按唯一键 upsert 会改写回 "lims" 重新纳入对账。
 */
const LIMS_APPROVED_SRC = "lims-approved"

function clean(value: unknown): string {
  const raw = String(value ?? "")
  if (!ENTITY.test(raw)) return raw.trim()
  const decoded = raw
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
  return decoded.split(/[\s、,，]+/).map((s) => s.trim()).filter(Boolean)[0] ?? decoded.trim()
}

function verdict(result: string): string {
  if (/不合格|不符合|判退|拒收|退货/.test(result)) return "不合格"
  if (/合格|符合|通过|正常/.test(result)) return "合格"
  return ""
}

function range(standard: string) {
  const text = String(standard ?? "").replace(/\s+/g, "")
  const between = text.match(/([\d.]+)[~～-]([\d.]+)/)
  if (between) return { lo: Number(between[1]), hi: Number(between[2]) }
  const ge = text.match(/[≥>]=?\s*([\d.]+)/)
  if (ge) return { lo: Number(ge[1]), hi: null }
  const le = text.match(/[≤<]=?\s*([\d.]+)/)
  if (le) return { lo: null, hi: Number(le[1]) }
  return null
}

function reasonsOf(detail: Detail | undefined): string {
  if (!detail) return ""
  const items = detail.items ?? []
  const ranges = items.map((item) => range(String(item.standard ?? "")))
  const out = new Set<string>()
  for (const sample of detail.samples ?? []) {
    items.forEach((item, index) => {
      const r = ranges[index]
      const raw = String(sample.values?.[index] ?? "")
      if (!r || !raw.trim()) return
      const value = Number(raw.replace(/[^\d.-]/g, ""))
      if (!Number.isFinite(value)) return
      if ((r.lo != null && value < r.lo) || (r.hi != null && value > r.hi)) {
        out.add(String(item.name ?? "").trim())
      }
    })
  }
  const note = String(detail.note_other || detail.remark || "")
  if (/粒度[^\n；;]*不合格|粒度结论\s*[:：]\s*不合格/.test(note)) out.add("粒度")
  if (/外观[^\n；;]*不合格/.test(note)) out.add("外观")
  return [...out].filter(Boolean).join("；")
}

/**
 * 桥的明细条目可能是 {detail:{...}} 包装，也可能多包一层；剥到最内层明细对象。
 * 直接返回完整对象（含 batch/sample/result/remark/note_* 等），不丢字段。
 */
function unwrapDetail(value: unknown): Detail | undefined {
  let cur = value
  for (let i = 0; i < 3; i++) {
    if (!cur || typeof cur !== "object" || Array.isArray(cur)) return undefined
    const inner = (cur as Record<string, unknown>).detail
    if (!inner || typeof inner !== "object" || Array.isArray(inner)) return cur as Detail
    cur = inner
  }
  return cur && typeof cur === "object" && !Array.isArray(cur) ? (cur as Detail) : undefined
}

/**
 * 已判定批明细落库（本文件内实现，等价 quality-data 的 saveLibraryDetail，
 * 避免循环依赖）。按 root 去重、只在本地尚无 detail 时写，防止数万行每轮全量 upsert。
 */
async function saveTestDetail(
  row: Record<string, string>,
  root: string,
  date: string,
  detail: Detail,
  at: string
): Promise<void> {
  if ((detail.items?.length ?? 0) === 0 && (detail.samples?.length ?? 0) === 0) return
  const existing = await prisma.qualityTestItem.findUnique({
    where: { batch: root },
    select: { detailJson: true },
  })
  if (existing?.detailJson) return
  // 保留桥 detail 的完整对象（batch/sample/result/inspector/remark/note_*/items/samples），
  // 与生产库 quality_test_items.detail_json 格式一致，详情页解析时字段齐全。
  const detailJson = JSON.stringify(detail)
  const data = {
    month: date.slice(0, 7),
    name: clean(row.name),
    spec: clean(row.spec),
    factory: clean(row.factory),
    judgeDate: date,
    result: clean(row.result),
    status: clean(row.status),
    detailJson,
    syncedAt: at,
  }
  await prisma.qualityTestItem.upsert({
    where: { batch: root },
    create: { batch: root, ...data },
    update: data,
  })
}

/**
 * 拉单批在检明细（照老项目 testing.js 的 limsFetchTestingDetail）。
 * 分样批（F1/F2 后缀）LIMS 不单独建明细 → 回退到主批号取 detail。
 */
async function fetchTestingDetail(entrust: string): Promise<{ detail?: Detail } | null> {
  const query = (batch: string) =>
    "/lims/intest?customer=" + encodeURIComponent("品管中心") +
    "&status=" + encodeURIComponent("待评审,检测中,检测完,已批准") +
    "&batch=" + encodeURIComponent(batch) + "&detail=true"
  const payload = await qualityBridgeGet<{ rows?: unknown[][]; detail?: Detail }>(query(entrust), 30000)
  if (!Array.isArray(payload?.rows)) return null
  let detail = payload.detail
  if (!detail?.items?.length && /F\d{1,2}$/i.test(entrust)) {
    const mainNo = entrust.replace(/F\d{1,2}$/i, "")
    if (mainNo && mainNo !== entrust) {
      try {
        const main = await qualityBridgeGet<{ rows?: unknown[][]; detail?: Detail }>(query(mainNo), 30000)
        if (Array.isArray(main?.rows) && main.detail?.items?.length) detail = main.detail
      } catch {
        // 主批也取不到则维持空，下轮重试
      }
    }
  }
  return { detail }
}

function currentMonth(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

function previousMonth(month: string): string {
  const [year, mm] = month.split("-").map(Number)
  return currentMonth(new Date(year, mm - 2, 1))
}

/**
 * 内存锁：单进程内并发触发直接拒绝。
 * ⚠️ 生产是单容器单进程（docker-compose 无 replicas），所以不需要跨实例租约。
 *    将来若真扩容到多副本，把 runningAt 加在 job_state 上做通用锁，
 *    不要为质量任务单独建表 —— 那条老路已废弃。
 */
const globalSync = globalThis as unknown as { __qualitySyncRunning?: boolean }

/** 在检离队先落地已判定：老版 landLeavingLimsBatches 的最小等价实现。 */
async function landLeaving(
  entrusts: string[],
  now: string,
  pending: Set<string>
): Promise<void> {
  if (!entrusts.length) return
  for (const entrust of entrusts) {
    try {
      // 单批次查询返回对象 {page,total,columns,rows,detail}，不是数组；
      // 判定「有没有查到」看 rows 长度，桥没有 found 字段。
      const payload = await qualityBridgeGet<{
        total?: number
        columns?: string[]
        rows?: unknown[][]
        detail?: Detail
      }>(`/lims/batch?batch=${encodeURIComponent(entrust)}&detail=true`, 30000)
      const row = payload?.rows?.[0] ?? []
      // 按桥给的列名取值，兼容历史下标；列序变化不会把状态/日期/判定读错列。
      const cols = payload?.columns ?? []
      const pick = (name: string, fallback: number) => {
        const at = cols.indexOf(name)
        return String(row[at >= 0 ? at : fallback] ?? "").trim()
      }
      const status = pick("statusid", 2)
      // 查不到（已不在已判定页）或状态还不是已批准：留在 pending 里保快照，
      // 下轮再试 —— 下面按 retain 清理时不能把快照删掉。
      if (!row.length || status !== "已批准") {
        pending.add(entrust)
        continue
      }
      const date = pick("pddate", 10)
      const month = date.slice(0, 7) || currentMonth()
      const root = batchKey(entrust)
      const result = pick("presult", 11)
      const labVerdict = verdict(result)
      const failItems = labVerdict === "不合格" ? reasonsOf(payload.detail) : ""
      const sampleNos = (payload.detail?.samples ?? [])
        .map((sample) => clean(sample.id))
        .filter(Boolean)
      if (!sampleNos.length) sampleNos.push(entrust)
      for (const sampleNo of sampleNos) {
        const data = {
          month,
          entrustNo: root,
          origin: pick("factory", 5),
          sampleName: pick("samplemainname", 3),
          spec: pick("samplestyle", 7),
          testDate: date,
          judgeBy: "",
          sampleNo,
          verdict: labVerdict,
          failItems,
          labVerdict,
          src: LIMS_APPROVED_SRC,
          limsSyncedAt: now,
          customer: "品管中心",
          limsRowid: "",
          staleAt: null,
        }
        await prisma.qualityTest.upsert({
          where: {
            month_entrustNo_sampleNo: { month, entrustNo: root, sampleNo },
          },
          create: data,
          update: data,
        })
      }
    } catch {
      // 桥抖动/永久 4xx：保留在检快照，下一轮再试。
      pending.add(entrust)
    }
  }
}

export type QualitySyncResult = { ok: boolean; inserted: number; message: string }

export async function syncQuality(): Promise<QualitySyncResult> {
  if (globalSync.__qualitySyncRunning) {
    return { ok: false, inserted: 0, message: "同步进行中" }
  }
  globalSync.__qualitySyncRunning = true
  let inserted = 0
  try {
    const to = currentMonth()
    const from = previousMonth(to)
    const [toYear, toMonth] = to.split("-").map(Number)
    const lastDay = new Date(toYear, toMonth, 0).getDate()
    const list = await qualityBridgeGet<LimsListPayload>(
      `/lims/list?from=${from}-01&to=${to}-${String(lastDay).padStart(2, "0")}&raw=1`,
      120000
    )
    const rows = rowsOf(list).filter((row) => {
      const batch = clean(row.batch)
      if (!BATCH_RE.test(batch) || isExternalBatch(batch)) return false
      const customer = clean(row.customer)
      if (customer && customer !== "品管中心") return false
      if (clean(row.name) === "焊剂回用粉") return false
      return Boolean(clean(row.judgeDate))
    })

    const batches = [...new Set(rows.map((row) => batchKey(clean(row.batch))))].filter(Boolean)
    const details = new Map<string, { detail?: Detail }>()
    for (let i = 0; i < batches.length; i += CHUNK) {
      const chunk = batches.slice(i, i + CHUNK)
      const payload = await qualityBridgeGet<LimsDetailPayload>(
        `/lims/batch?batch=${chunk.map(encodeURIComponent).join(",")}&detail=true`,
        60000
      )
      chunk.forEach((batch, at) => details.set(batch, payload[at] ?? {}))
    }

    const seen = new Set<string>()
    // 明细按 root 去重：同一批的多个派生号/分样只落一条，避免重复 upsert。
    const writtenDetails = new Set<string>()
    // 按月份统计本轮回传行数：某月一行都没回传时，多半是 list 侧故障/未归档，
    // 此时不能把该月存量全打成 stale，否则一次抖动就清空一个月。
    const seenByMonth = new Map<string, number>()
  const now = new Date().toISOString()
  // 在检段失败不中断已判定快照，但要如实回报给调用方：状态统一由调度器
  // 写 job_state，这里不再往专属表塞 error（那是重复状态的历史遗留）。
  let partialError = ""
    // 并发写窗口上限 CHUNK：原来逐行 await 串行（性能审计 P2-7），
    // 也避免一次性 Promise.all 铺满 glibc arena（见下方在检段的注释）。
    for (let start = 0; start < rows.length; start += CHUNK) {
      await Promise.all(
        rows.slice(start, start + CHUNK).map(async (row) => {
        const batch = clean(row.batch)
        const root = batchKey(batch)
        const date = clean(row.judgeDate)
        const month = date.slice(0, 7)
        if (!month || month < from || month > to) return
        // 条目是 {detail:{...}} 包装，剥到内层完整明细；failItems/sampleNos 口径不变。
        const detail = unwrapDetail(details.get(root))
        // A. 明细落库：每批只写一次，只在本地还没有该批 detail 时 upsert。
        //    写失败不影响主判定快照，下轮会再补。
        if (detail && !writtenDetails.has(root)) {
          writtenDetails.add(root)
          await saveTestDetail(row, root, date, detail, now).catch(() => {
            // 明细写库失败不中断同步，下轮重试
          })
        }
        const sampleNos = (detail?.samples ?? [])
          .map((sample) => clean(sample.id))
          .filter(Boolean)
        if (!sampleNos.length) sampleNos.push(clean(row.rowid) || root)
        for (const sampleNo of sampleNos) {
          seen.add(`${month}|${root}|${sampleNo}`)
          seenByMonth.set(month, (seenByMonth.get(month) ?? 0) + 1)
          const labVerdict = verdict(clean(row.result))
          const data = {
            month,
            entrustNo: root,
            origin: clean(row.factory),
            sampleName: clean(row.name),
            spec: clean(row.spec),
            testDate: date,
            judgeBy: "",
            sampleNo,
            verdict: labVerdict,
            failItems: labVerdict === "不合格" ? reasonsOf(detail) : "",
            labVerdict,
            src: "lims",
            limsSyncedAt: now,
            customer: clean(row.customer),
            limsRowid: clean(row.rowid),
            staleAt: null,
          }
          await prisma.qualityTest.upsert({
            where: {
              month_entrustNo_sampleNo: { month, entrustNo: root, sampleNo },
            },
            create: data,
            update: data,
          })
          inserted++
        }
        })
      )
    }

    // 对账：只对「当月」src="lims" 做 stale 判定，上月只增量 upsert。
    // src="lims-approved" 是离队落地行（/lims/list 不回传），不参与 stale，见 LIMS_APPROVED_SRC。
    // 游标分页：每批 SCAN_PAGE 行，批完即弃引用，峰值不随总量增长。
    let windowCursor = 0
    for (;;) {
      const page = await prisma.qualityTest.findMany({
        where: {
          src: "lims",
          month: to,
          staleAt: null,
          id: { gt: windowCursor },
        },
        select: { id: true, month: true, entrustNo: true, sampleNo: true },
        orderBy: { id: "asc" },
        take: SCAN_PAGE,
      })
      if (page.length === 0) break
      // 同页内同样按 CHUNK 并发更新，避免每行一次串行往返（性能审计 P2-7）。
      const staleIds: number[] = []
      for (const row of page) {
        const key = `${row.month}|${row.entrustNo}|${row.sampleNo}`
        if (!seen.has(key) && (seenByMonth.get(row.month) ?? 0) > 0) staleIds.push(row.id)
      }
      for (let i = 0; i < staleIds.length; i += CHUNK) {
        await Promise.all(
          staleIds.slice(i, i + CHUNK).map((id) =>
            prisma.qualityTest.update({
              where: { id },
              data: { staleAt: now },
            })
          )
        )
      }
      windowCursor = page[page.length - 1].id
    }

    // 在检队列快照：快、独立于已判定；不进合格率分母。
    try {
      const intest = await qualityBridgeGet<{
        rows?: unknown[][]
        zh_columns?: string[]
      }>(
        "/lims/intest?customer=" + encodeURIComponent("品管中心") +
          "&status=" + encodeURIComponent(INTEST_ACTIVE_STATUS),
        30000
      )
      const zh = intest.zh_columns ?? []
      const entAt = zh.indexOf("委托编号")
      const statusAt = zh.findIndex(
        (name) => name === "状态" || name === "检测状态" || name === "statusid"
      )
      const keep: string[] = []
      // 请求已显式过滤掉「已批准」；这里再按 zh_columns 状态列兜底，
      // 防止桥忽略 status 参数时把已批准行写进在检快照，也不进 keep，
      // 交给下面的 landLeaving 落地为已判定快照。
      const approved: string[] = []
      // ⚠️ 不能一次性 Promise.all 全部 upsert：每批并发会按 CPU 核数铺满 glibc
      // malloc arena（24 核默认上限 192 个），Prisma 引擎 native 侧分配后不 trim，
      // RSS 从 ~130MB 冲到 1.7GB 且不回落（生产实测）。按 CHUNK 分批串行，
      // 与 inventory-sync 的 500 条 createMany 同思路，控制同时在途的写入数。
      type TestingWrite = { entrust: string; seq: number; rowData: string }
      const writes: TestingWrite[] = []
      ;(intest.rows ?? []).forEach((row, seq) => {
        const entrust = entAt >= 0 ? String(row[entAt] ?? "").trim() : ""
        if (!entrust) return
        if (statusAt >= 0 && String(row[statusAt] ?? "").trim() === "已批准") {
          approved.push(entrust)
          return
        }
        keep.push(entrust)
        writes.push({
          entrust,
          seq,
          rowData: JSON.stringify(row),
        })
      })
      // 必须等 upsert 全部完成再按 keep 清理，否则新行会被同一轮 deleteMany 抹掉。
      // 批内并行、批间串行：峰值并发 ≤ CHUNK，不会铺满所有 arena。
      const zhColumns = JSON.stringify(zh)
      // 明细复用窗口阈值：detailSyncedAt 早于此刻视为过期，需重拉。
      const detailCutoff = new Date(Date.now() - TESTING_DETAIL_MAX_AGE_MS).toISOString()
      const needDetail: string[] = []
      for (let i = 0; i < writes.length; i += CHUNK) {
        await Promise.all(
          writes.slice(i, i + CHUNK).map(async (w) => {
            // create/update 都不含 detail/detailSyncedAt —— 保留已拉到的明细不被列表
            // 快照覆盖。用 upsert 返回值判断是否要补明细，省一次全表 findMany 查询。
            const saved = await prisma.qualityTesting.upsert({
              where: { entrustNo: w.entrust },
              create: {
                entrustNo: w.entrust,
                seq: w.seq,
                rowData: w.rowData,
                zhColumns,
                syncedAt: now,
              },
              update: {
                seq: w.seq,
                rowData: w.rowData,
                zhColumns,
                syncedAt: now,
              },
            })
            const row = saved as { detail?: string; detailSyncedAt?: string } | null
            if (!row?.detail || !row.detailSyncedAt || row.detailSyncedAt < detailCutoff) {
              needDetail.push(w.entrust)
            }
          })
        )
      }
      // B. 明细段：有界并发补「detail 为空 / detailSyncedAt 过期」的在检批。
      //    批内并行、批间串行，峰值并发 ≤ CHUNK，避免铺满 glibc arena 导致 RSS 暴涨。
      for (let i = 0; i < needDetail.length; i += CHUNK) {
        await Promise.all(
          needDetail.slice(i, i + CHUNK).map(async (entrust) => {
            try {
              const fetched = await fetchTestingDetail(entrust)
              // 明细为空不写 detailSyncedAt，下轮会重试（照老项目 NULL 语义）。
              if (!fetched?.detail) return
              await prisma.qualityTesting.update({
                where: { entrustNo: entrust },
                data: {
                  detail: JSON.stringify(fetched.detail),
                  detailSyncedAt: new Date().toISOString(),
                },
              })
            } catch {
              // 单批桥失败/落库失败不阻塞，下轮再试
            }
          })
        )
      }
      // 离队批先落地已判定，再删在检快照；失败的保留待下轮重试。
      // 游标分页（主键 entrustNo 是字符串）：边读边筛离队批，不一次性铺开全部行。
      const keepSet = new Set(keep)
      const leaving: string[] = []
      let testingCursor = ""
      for (;;) {
        const page = await prisma.qualityTesting.findMany({
          select: { entrustNo: true },
          where: testingCursor ? { entrustNo: { gt: testingCursor } } : undefined,
          orderBy: { entrustNo: "asc" },
          take: SCAN_PAGE,
        })
        if (page.length === 0) break
        for (const row of page) {
          if (!keepSet.has(row.entrustNo)) leaving.push(row.entrustNo)
        }
        testingCursor = page[page.length - 1].entrustNo
      }
      const pending = new Set<string>()
      const approvedSet = new Set(approved)
      await landLeaving(approved, now, pending)
      await landLeaving(leaving.filter((entrust) => !approvedSet.has(entrust)), now, pending)
      const retain = [...keep, ...pending]
      // 已落地/已批准的批即便 keep 为空也要清掉在检快照；失败的进 pending 受 retain 保护。
      if (retain.length || leaving.length || approved.length) {
        await prisma.qualityTesting.deleteMany({
          where: { entrustNo: { notIn: retain } },
        })
      }
    } catch (error) {
      // 在检段失败不影响已判定快照，下次 tick 重试；如实回报给调用方。
      const message = error instanceof Error ? error.message : String(error)
      partialError = `在检段：${message}`
    }

    // 执行状态统一由调度器写 job_state 的 quality-sync 行；这里不再写专属表。
    return {
      ok: true,
      inserted,
      message: `${from}~${to} 同步完成${partialError ? `；${partialError}` : ""}`,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, inserted, message }
  } finally {
    globalSync.__qualitySyncRunning = false
  }
}
