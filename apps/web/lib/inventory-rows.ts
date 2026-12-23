import type {
  InventoryQuery,
  InventoryRow,
  InventoryRowsPayload,
  InventoryStatus,
  InventorySummary,
} from "@/features/budgets/components/inventory-data"
import { prisma } from "./db"
import { getSyncState } from "./inventory-sync"
import { bridgeGet, type BridgeTable } from "./nc-bridge"

/**
 * 库存行级取数（服务端）：直接读本地 inventory_item，不再经老采购中心代理。
 * 数据由 NC 桥同步任务写入（lib/inventory-sync.ts）；库存页 SSR 与
 * /api/inventory-rows 共用这一份，避免两处断言分叉。
 *
 * 数量列存千克整数，读侧 ÷1000 还原成吨给库存页；没有的字段留空，不用假数据补。
 */

const STATUS_IDS: InventoryStatus[] = ["out", "low", "warn", "watch", "ok", "na"]
/** 页面五档对应老栈六态：接近安全（warn/watch）单列，充足只留 ok。
 *  未知值保持精确匹配。 */
const SEGMENTS: Record<string, InventoryStatus[]> = {
  out: ["out"],
  low: ["low"],
  near: ["warn", "watch"],
  ok: ["ok"],
  na: ["na"],
}
/**
 * 分级口径统一：status 直接读库内 inventory_item.status（同步任务按
 * gradeOf(qtyKg, safetyKg) 写入，常规不含留货口径），与 /api/inventory-alerts、
 * 首页 home-kpi、缺口 gapKg 三处完全同源，避免库存页五档与预警/首页不对账。
 * 现存量列与顶部现存量卡仍取 qtyTotalKg（含留货，与首页总现存量一致），
 * 两套口径在注释里标清，不以含留货重算状态。
 */

/**
 * 材料页「到货待检 / 批号」两列：读桥新端点 /rawmat-arrival。
 * 桥不可达或还没上新端点时降级为空（保住库存页不报错），列显示「—」。
 * 产品页这两列本来隐藏，不请求。
 */
/**
 * 桥 /rawmat-arrival 现在是批号级：每行 = 编码 + 批号 + 到货待检 + 到货日期。
 * 按物料编码分组，拼成「批号1、批号2」/「数量1、数量2」（一一对应）。
 * 只保留到货日期 ≥ 最近 30 天的批号——避开 IC_ATP_F 里 2016–2025 不归零的历史行。
 */
const ARRIVAL_WINDOW_DAYS = 30

type ArrivalCell = { lot: string; pending: string; total: number }

// 到货待检独立缓存：桥慢/不可达时不能挡库存首屏。
// TTL 内复用；过期先返回旧值并后台刷新；进程内首次最多等 ARRIVAL_TIMEOUT_MS（2.5 秒）。
// ⛔ 缓存挂 globalThis：SSR 与 /api/inventory-rows 在不同 server chunk 各打包一份本模块，
//    模块级变量会分叉（SSR pendingQty=0、API 416.53），Symbol.for 才能让两处同源。
//    桥失败只写 5s 短负缓存，不把空 Map 污染进 60s 正缓存。
const ARRIVAL_TTL_MS = 60 * 1000
const ARRIVAL_NEG_TTL_MS = 5 * 1000
const ARRIVAL_TIMEOUT_MS = 2500
type ArrivalState = {
  cache: { at: number; data: Map<string, ArrivalCell> } | null
  refresh: Promise<void> | null
  failedAt: number
}
const ARRIVAL_STATE_KEY = Symbol.for("pcn.inventory.arrival")
const arrivalState = ((globalThis as Record<symbol, ArrivalState | undefined>)[ARRIVAL_STATE_KEY] ??= {
  cache: null,
  refresh: null,
  failedAt: 0,
})

/** 桥失败/超时返回 null（保留旧缓存用）；桥正常但无行返回空 Map。 */
async function loadArrival(): Promise<Map<string, ArrivalCell> | null> {
  const result = new Map<string, ArrivalCell>()
  try {
    const payload = await bridgeGet<BridgeTable>("/rawmat-arrival", ARRIVAL_TIMEOUT_MS, 1)
    const zh = payload.zh_columns?.length ? payload.zh_columns : payload.columns
    const iCode = zh.indexOf("原材料编码")
    const iPending = zh.indexOf("到货待检")
    const iBatch = zh.indexOf("批号")
    const iDate = zh.indexOf("到货日期")
    if (iCode < 0 || iPending < 0 || iBatch < 0 || iDate < 0) return result

    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - ARRIVAL_WINDOW_DAYS)
    const cutoffDay = cutoff.toISOString().slice(0, 10) // YYYY-MM-DD

    const grouped = new Map<string, { batch: string; qty: string }[]>()
    for (const row of payload.rows ?? []) {
      const code = String(row[iCode] ?? "")
      const batch = String(row[iBatch] ?? "").trim()
      if (!code || !batch) continue
      const date = String(row[iDate] ?? "").slice(0, 10)
      if (date && date < cutoffDay) continue // 历史批号，跳过
      const qty = Number(row[iPending]) || 0
      const list = grouped.get(code) ?? []
      list.push({ batch, qty: String(qty) })
      grouped.set(code, list)
    }
    for (const [code, list] of grouped) {
      result.set(code, {
        lot: list.map((x) => x.batch).join("、"),
        pending: list.map((x) => x.qty).join("、"),
        // 该物料所有有效批号待检量之和，供顶部统计卡累加（不是首值）。
        total: list.reduce((sum, x) => sum + (Number(x.qty) || 0), 0),
      })
    }
    return result
  } catch {
    // 桥没上新端点 / 暂时不可达 / 超时：两列留空，不影响其余库存数据。
    return null
  }
}

function startArrivalRefresh() {
  if (arrivalState.refresh) return
  arrivalState.refresh = loadArrival()
    .then((fresh) => {
      if (fresh) {
        arrivalState.cache = { at: Date.now(), data: fresh }
        arrivalState.failedAt = 0
      } else {
        // 桥失败：不写 60s 空缓存，只记短负缓存时间以便尽快重试
        arrivalState.failedAt = Date.now()
      }
    })
    .finally(() => { arrivalState.refresh = null })
}

async function fetchArrival(): Promise<Map<string, ArrivalCell>> {
  const now = Date.now()
  if (arrivalState.cache) {
    // 缓存过期：先返回旧值，后台刷新，不挡库存首屏；失败短负缓存期内不重复打桥
    if (
      now - arrivalState.cache.at >= ARRIVAL_TTL_MS &&
      now - arrivalState.failedAt >= ARRIVAL_NEG_TTL_MS
    ) {
      startArrivalRefresh()
    }
    return arrivalState.cache.data
  }
  // 桥刚失败过：短负缓存期内直接返回空，避免每次首屏都等 2.5s
  if (now - arrivalState.failedAt < ARRIVAL_NEG_TTL_MS) return new Map()
  // 进程内首次没有任何缓存：最多等 2.5 秒短超时（不重试）
  startArrivalRefresh()
  const refresh = arrivalState.refresh
  if (refresh) await refresh
  // await 后缓存可能已被后台任务填充，TS 控制流仍把上面的分支收窄成 null，需重新断言
  const after = arrivalState.cache as { at: number; data: Map<string, ArrivalCell> } | null
  return after?.data ?? new Map()
}

async function fetchAll(kind: "product" | "raw") {
  // 材料页才取到货两列；与本地库存查询并行，不互相等待。
  const [items, arrival] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { kind }, orderBy: { code: "asc" } }),
    kind === "raw" ? fetchArrival() : Promise.resolve(new Map<string, ArrivalCell>()),
  ])
  const rows: InventoryRow[] = items.map((item) => ({
    id: item.id.length, // 前端只拿它当 React key 的占位，用编码哈希更稳定
    code: item.code,
    name: item.name,
    spec: item.spec,
    category: item.category,
    qty: item.qtyTotalKg / 1000,
    safety: item.safetyKg / 1000,
    gap: item.gapKg / 1000,
    batch: item.batchKg / 1000,
    // 到货待检/批号来自桥 /rawmat-arrival（材料页），按编码关联；桥没上端点时留空。
    // 多批号用「、」拼接（lot 与 pendingText 一一对应）；pending 首值供汇总行用。
    lot: arrival.get(item.code)?.lot ?? "",
    outQty: item.outQtyKg / 1000,
    outPrevMonth: item.outPrevMonthKg / 1000,
    pending: Number(arrival.get(item.code)?.pending?.split("、")[0]) || 0,
    pendingText: arrival.get(item.code)?.pending || undefined,
    pendingTotal: arrival.get(item.code)?.total ?? 0,
    status: STATUS_IDS.includes(item.status as InventoryStatus)
      ? (item.status as InventoryStatus)
      : "na",
  }))
  // 无稳定数值 id 时前端只做 key，用 code 的确定性哈希避免每次渲染都变。
  rows.forEach((row) => {
    let h = 0
    for (let i = 0; i < row.code.length; i++) h = (h * 31 + row.code.charCodeAt(i)) | 0
    row.id = Math.abs(h)
  })
  const sync = getSyncState(kind)
  // 快照比较要用含留货口径（qtyTotalKg），与首页同口径；卡面 qtyKg 不含留货。
  const totalKg = items.reduce((sum, item) => sum + item.qtyTotalKg, 0)
  // 首轮还没跑过同步时 updatedAt 为空，如实传 null（前端会显示「—」）。
  return { rows, updatedAt: sync.lastOkAt ?? null, totalKg }
}

function todayShanghai(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" })
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * 较昨日：复用首页 inventoryDayTotal 快照，逻辑照搬 lib/home-kpi.ts。
 * 今天已有快照就用最近两天比；否则用实时含留货总量减最新快照；
 * 只有一条快照同样减实时；无快照则 delta=0、baseDate=null。
 * 异步查快照表，调用方只在缓存重建时算一次。
 */
async function getStockDayDelta(
  kind: "product" | "raw",
  currentTotalKg: number
): Promise<{ stockDelta: number; stockBaseDate: string | null }> {
  const snapshots = await prisma.inventoryDayTotal.findMany({
    where: { kind },
    orderBy: { snapDate: "desc" },
    take: 2,
  })
  const today = todayShanghai()
  let stockDelta = 0
  let stockBaseDate: string | null = null
  if (snapshots.length >= 2) {
    const latest = snapshots[0]
    const base = latest.snapDate === today ? snapshots[1] : latest
    const currentKg =
      latest.snapDate === today ? latest.qtyTotalKg : currentTotalKg
    stockDelta = round1((currentKg - base.qtyTotalKg) / 1000)
    stockBaseDate = base.snapDate
  } else if (snapshots.length === 1) {
    stockDelta = round1((currentTotalKg - snapshots[0].qtyTotalKg) / 1000)
    stockBaseDate = snapshots[0].snapDate
  }
  return { stockDelta, stockBaseDate }
}

/**
 * 现存量近 10 日趋势：同一份 inventoryDayTotal 快照，倒序取最近 10 条后
 * 反转成日期升序，qtyTotalKg ÷1000 转吨；无快照为空数组、base 为 null。
 * 异步查询，只在缓存重建时做一次；无筛选时复用，有筛选时四卡不画全量趋势。
 */
async function getStockTrend(
  kind: "product" | "raw"
): Promise<{ stockTrend: number[]; stockTrendBase: string | null }> {
  const snapshots = await prisma.inventoryDayTotal.findMany({
    where: { kind },
    orderBy: { snapDate: "desc" },
    take: 10,
  })
  const ascending = snapshots.reverse()
  return {
    stockTrend: ascending.map((snapshot) => snapshot.qtyTotalKg / 1000),
    stockTrendBase: ascending[0]?.snapDate ?? null,
  }
}

interface CacheEntry {
  at: number
  rows: InventoryRow[]
  categories: string[]
  summary: InventorySummary
  updatedAt: string | null
  fetchedAt: string
}

/** 四卡汇总：按传入行累加（无筛选传全量、有筛选传筛选后的行），翻页不影响。 */
function summarize(rows: InventoryRow[]): InventorySummary {
  return rows.reduce<InventorySummary>(
    (acc, row) => {
      acc.stockQty += row.qty
      acc.safetyQty += row.safety
      acc.gapTotal += row.gap
      acc.outQty += row.outQty
      acc.outPrevMonth += row.outPrevMonth
      // 顶部待检总量 = 各物料所有有效批号待检之和（pendingTotal），不是拼接串首值。
      acc.pendingQty += row.pendingTotal ?? row.pending
      if (row.status === "out") acc.outCount++
      if (row.status === "low") acc.lowCount++
      return acc
    },
    {
      total: rows.length,
      stockQty: 0,
      safetyQty: 0,
      outCount: 0,
      lowCount: 0,
      gapTotal: 0,
      pendingQty: 0,
      outQty: 0,
      outPrevMonth: 0,
      stockDelta: 0,
      stockBaseDate: null,
      stockTrend: [],
      stockTrendBase: null,
    }
  )
}
const SORT_FIELDS = {
  name: "name",
  spec: "spec",
  qty: "qty",
  safety: "safety",
  gap: "gap",
  batch: "batch",
  pending: "pending",
  lot: "lot",
  outQty: "outQty",
  status: "status",
} as const

/** 状态/分类/搜索筛选：四卡汇总与表格行共用，保证口径同源。 */
export function filterRows(
  rows: InventoryRow[],
  query: InventoryQuery = {}
): InventoryRow[] {
  const search = query.search?.trim().toLowerCase()
  return rows.filter((row) => {
    if (query.status) {
      const allowed = SEGMENTS[query.status] ?? [query.status as InventoryStatus]
      if (!allowed.includes(row.status)) return false
    }
    if (query.category && row.category !== query.category) return false
    if (search) {
      const haystack = [row.name, row.spec, row.category, row.code]
        .join(" ")
        .toLowerCase()
      if (!haystack.includes(search)) return false
    }
    return true
  })
}

/** 排序必须在分页之前，否则「缺货」「搜某物料」只查当前 50 行。 */
function sortRows(rows: InventoryRow[], query: InventoryQuery = {}): InventoryRow[] {
  const field =
    SORT_FIELDS[(query.sort ?? "name") as keyof typeof SORT_FIELDS] ?? "name"
  // 默认升序；只有显式 dir=desc 才倒序。
  const sign = query.dir === "asc" || query.dir == null ? 1 : -1
  return [...rows].sort((a, b) => {
    if (field === "status") {
      return (
        sign *
        (STATUS_IDS.indexOf(a.status) - STATUS_IDS.indexOf(b.status))
      )
    }
    // 到货待检列显示的是所有有效批号之和 pendingTotal，排序必须同源，
    // 不能按拼接串首值 pending 排（否则多批号物料会排在单批号之后）。
    if (field === "pending") {
      return sign * ((a.pendingTotal ?? a.pending) - (b.pendingTotal ?? b.pending))
    }
    const left = a[field]
    const right = b[field]
    if (typeof left === "string" || typeof right === "string") {
      return sign * String(left).localeCompare(String(right), "zh-CN")
    }
    return sign * (left - right)
  })
}

export function filterAndSortRows(
  rows: InventoryRow[],
  query: InventoryQuery = {}
): InventoryRow[] {
  return sortRows(filterRows(rows, query), query)
}

const stores: Record<"product" | "raw", CacheEntry | null> = {
  product: null,
  raw: null,
}
const TTL_MS = 60 * 1000

/**
 * 同步任务写完 inventory_item 后清掉本机全量缓存，让下一次取数立刻重建。
 * SSR 页与 API route 共用同一进程里的这份模块实例，失效对双方同时生效。
 */
export function invalidateInventory(kind: "product" | "raw"): void {
  stores[kind] = null
  // 原材料同步后到货待检也一起失效，下一次重建重新拉
  if (kind === "raw") {
    arrivalState.cache = null
    arrivalState.failedAt = 0
  }
}

/** 服务端只缓存全量的内存副本；每次按页切片，HTML 不背全量行数。 */
export async function getInventoryRows(
  kind: "product" | "raw",
  page = 1,
  pageSize = 50,
  query: InventoryQuery = {}
): Promise<InventoryRowsPayload> {
  let cached = stores[kind]
  if (!cached || Date.now() - cached.at > TTL_MS) {
    const { rows, updatedAt, totalKg } = await fetchAll(kind)
    // 快照查询只在缓存重建时做一次，翻页/筛选请求都复用同一份 summary。
    const dayDelta = await getStockDayDelta(kind, totalKg)
    const trend = await getStockTrend(kind)
    cached = {
      at: Date.now(),
      rows,
      categories: Array.from(new Set(rows.map((row) => row.category).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, "zh-CN")
      ),
      summary: { ...summarize(rows), ...dayDelta, ...trend },
      updatedAt,
      fetchedAt: new Date().toISOString(),
    }
    stores[kind] = cached
  }
  const filtered = filterRows(cached.rows, query)
  const selected = sortRows(filtered, query)
  const size = Math.max(1, Math.min(200, Math.trunc(pageSize) || 50))
  const pages = Math.max(1, Math.ceil(selected.length / size))
  const current = Math.max(1, Math.min(pages, Math.trunc(page) || 1))
  // 四卡跟表格同源：分类/状态/搜索筛选后按筛选行重算；快照级字段
  // （较昨日、近 10 日趋势）没有分类维度，summarize 留空不拿全量冒充。
  const hasFilter = Boolean(query.status || query.category || query.search?.trim())
  return {
    rows: selected.slice((current - 1) * size, current * size),
    total: selected.length,
    page: current,
    pageSize: size,
    pages,
    categories: cached.categories,
    summary: hasFilter ? summarize(filtered) : cached.summary,
    updatedAt: cached.updatedAt,
    fetchedAt: cached.fetchedAt,
  }
}
