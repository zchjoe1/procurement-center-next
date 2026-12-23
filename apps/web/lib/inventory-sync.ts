import { prisma } from "./db"
import { invalidateHomeInventoryCaches } from "./home-cache"
import {
  assertNotTruncated,
  bridgeGet,
  columnIndex,
  toKg,
  type BridgeTable,
} from "./nc-bridge"
import { fetchOutboundByShortCode, outboundMonths } from "./outbound-sync"
import { saveInventoryDaySnapshot } from "./inventory-quote"

/**
 * 库存同步：直连 NC 桥，整表替换本地 inventory_item。
 *
 * 口径全部对齐老采购中心（lib/helpers.js + lib/metrics.js），不是另起一套：
 * - 六档 gradeOf：safety<=0 → na；qty<=0 → out；qty<safety → low；
 *   qty<safety*1.3 → warn；qty<safety*1.6 → watch；否则 ok。
 * - 缺口：产品按现存量，原材料按「现存量-常规」（缺货队列也是这个口径）。
 * - 批量：产品取「最小生产量」（不是「经济生产量」），原材料取「购买经济批量」。
 *
 * ⚠️ 产品与原材料是两张业务表、两套行数（1922 / 496），不要合并成一条 SQL。
 */

export type InventoryKind = "product" | "raw"
export type SyncResult = {
  ok: boolean
  kind: InventoryKind
  rows: number
  message: string
  at?: string
}

export type SyncState = {
  running: boolean
  lastAt: string | null
  lastOkAt: string | null
  lastRows: number
  lastError: string
}

/**
 * 单进程内存状态 + 互斥锁。生产是单容器单进程（docker-compose.yml），够用。
 * ⚠️ 多副本时要换成 DB 租约（建议加在 job_state.running_at 上，通用不建专属表），
 *    否则会重复打桥。
 */
const globalForInv = globalThis as unknown as {
  __pcnInventorySync?: Record<InventoryKind, SyncState> & { locks: Set<InventoryKind> }
}

const state = (globalForInv.__pcnInventorySync ??= {
  product: { running: false, lastAt: null, lastOkAt: null, lastRows: 0, lastError: "" },
  raw: { running: false, lastAt: null, lastOkAt: null, lastRows: 0, lastError: "" },
  locks: new Set<InventoryKind>(),
})

export function getSyncState(kind: InventoryKind): SyncState {
  return { ...state[kind] }
}

/** 六档分级。与老系统 SAFE_BUFF_YELLOW=1.3 / BLUE=1.6 逐字一致。 */
export function gradeOf(qtyKg: number, safetyKg: number): string {
  if (safetyKg <= 0) return "na"
  if (qtyKg <= 0) return "out"
  if (qtyKg < safetyKg) return "low"
  if (qtyKg < safetyKg * 1.3) return "warn"
  if (qtyKg < safetyKg * 1.6) return "watch"
  return "ok"
}

/* ─── 产品桥 /inventory ─── */

const PRODUCT_COLS = [
  "物料编码",
  "物料名称",
  "规格",
  "型号",
  "计量单位",
  "物料大类名称",
  "物料大类代码",
  "现存量",
  "安全库存",
  "最小生产量",
  "当月出库",
] as const

/* ─── 原材料桥 /rawmat ─── */

  const RAW_COLS = [
    "原材料编码",
    "原材料名称",
    "分类名称",
    "分类编码",
    "安全库存",
    "现存量",
    "现存量-常规",
    "购买经济批量",
  ] as const
  // 注意：上面第 6 项「现存量」是含留货原值，第 7 项「现存量-常规」是缺货判定口径。
  // 老系统首页 KPI 用前者，库存页缺货用后者 —— 两个数差一个留货量，别混。

type Item = {
  kind: InventoryKind
  code: string
  name: string
  spec: string
  model: string
  unit: string
  category: string
  categoryCode: string
  /// 现存量-常规（缺货判定用）
  qtyKg: number
  /// 现存量-含留货（首页 KPI 用）
  qtyTotalKg: number
  safetyKg: number
  gapKg: number
  batchKg: number
  /** 本月出库（kg）：产品取桥值；原材料由 /outbound 月度明细回填。 */
  outQtyKg: number
  /** 上月出库（kg）：原材料由 /outbound 回填，供本月/上月对比。 */
  outPrevMonthKg: number
  status: string
}

function buildProductRows(payload: BridgeTable): Item[] {
  const [
    iCode, iName, iSpec, iModel, iUnit, iCat, iCatCode, iQty, iSafety, iBatch, iOut,
  ] = columnIndex(payload, [...PRODUCT_COLS])
  const cell = (row: (string | number | null)[], i: number) => String(row[i] ?? "").trim()

  const seen = new Set<string>()
  const items: Item[] = []
  for (const row of payload.rows) {
    const code = cell(row, iCode)
    const categoryCode = cell(row, iCatCode)
    // 与老系统一致按「编码+分类」去重：同编码不同分类是两行，不能丢。
    const key = `${code}|${categoryCode}`
    if (!code || seen.has(key)) continue
    seen.add(key)
    const qtyKg = toKg(row[iQty])
    const safetyKg = toKg(row[iSafety])
    items.push({
      kind: "product",
      code,
      name: cell(row, iName) || code,
      spec: cell(row, iSpec),
      model: cell(row, iModel),
      unit: cell(row, iUnit),
      category: cell(row, iCat),
      categoryCode: cell(row, iCatCode),
      qtyKg,
      // 产品桥没有留货拆分，含留货与常规同值。
      qtyTotalKg: qtyKg,
      safetyKg,
      gapKg: safetyKg > 0 ? Math.max(0, safetyKg - qtyKg) : 0,
      // ⚠️ 只取「最小生产量」，「经济生产量」是另一概念，绝不混进来。
      batchKg: toKg(row[iBatch]),
      outQtyKg: toKg(row[iOut]),
      outPrevMonthKg: 0, // 产品链路没有上月出库来源，留 0（前端不显示）
      status: gradeOf(qtyKg, safetyKg),
    })
  }
  return items
}

function buildRawRows(payload: BridgeTable): Item[] {
  const [
    iCode, iName, iCat, iCatCode, iSafety, iQty, iNormal, iEoq,
  ] = columnIndex(payload, [...RAW_COLS])
  const cell = (row: (string | number | null)[], i: number) => String(row[i] ?? "").trim()

  const seen = new Set<string>()
  const items: Item[] = []
  for (const row of payload.rows) {
    const code = cell(row, iCode)
    const categoryCode = cell(row, iCatCode)
    // 同编码不同分类是两行（竹粉 1701098），按组合键去重。
    const key = `${code}|${categoryCode}`
    if (!code || seen.has(key)) continue
    seen.add(key)
    const safetyKg = toKg(row[iSafety])
    // 现存量-常规可能为空（老桥），此时回落到现存量。
    const normalRaw = cell(row, iNormal)
    // 桥「现存量」= 含留货原值；「现存量-常规」= 扣掉留货的可用量。
    const qtyTotalKg = toKg(row[iQty])
    const qtyKg = normalRaw ? toKg(normalRaw) : qtyTotalKg
    items.push({
      kind: "raw",
      code,
      name: cell(row, iName) || code,
      spec: "",
      model: "",
      unit: "",
      category: cell(row, iCat),
      categoryCode: cell(row, iCatCode),
      qtyKg,
      qtyTotalKg,
      safetyKg,
      gapKg: safetyKg > 0 ? Math.max(0, safetyKg - qtyKg) : 0,
      batchKg: toKg(row[iEoq]),
      outQtyKg: 0, // 先留 0，同步主流程用 /outbound 本月回填
      outPrevMonthKg: 0, // 同上，上月回填
      status: gradeOf(qtyKg, safetyKg),
    })
  }
  return items
}

/** 整表替换：先删本 kind 的旧行，再分批插入。Prisma 交互事务防止中途失败留空表。 */
async function replace(kind: InventoryKind, items: Item[]) {
  const at = new Date().toISOString()
  await prisma.$transaction(async (tx) => {
    await tx.inventoryItem.deleteMany({ where: { kind } })
    for (let i = 0; i < items.length; i += 500) {
      await tx.inventoryItem.createMany({
        data: items.slice(i, i + 500).map((item) => ({
          ...item,
          updatedAt: at,
        })),
      })
    }
  })
}

/**
 * 当日总量快照：一天一条，重复调不覆盖（老系统 saveStockSnapshot 同语义）。
 * 首页 KPI 的「较昨日变化」拿今天的总量减上一个快照日。
 */
async function saveDayTotal(
  kind: InventoryKind,
  items: Item[],
  source: string
) {
  const snapDate = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Shanghai",
  }) // YYYY-MM-DD，本地时区（不能用 toISOString，UTC 会跨日）
  const qtyTotalKg = items.reduce((sum, item) => sum + item.qtyTotalKg, 0)
  await prisma.inventoryDayTotal.upsert({
    where: { kind_snapDate: { kind, snapDate } },
    create: { kind, snapDate, qtyTotalKg, source },
    update: {}, // 当天已有就保留首次快照，不覆盖
  })

  // 物料级安全库存覆盖率：从今天起每日攒真历史（口径与首页 KPI 卡一致）。
  // 只在 raw 链路写（product/raw 各同步一次，避免两条覆盖）；当天已有不覆盖。
  if (kind === "raw") {
    const rated = items.filter((item) => item.safetyKg > 0)
    const pass = rated.filter((item) => item.qtyKg >= item.safetyKg).length
    // 同一批 items 顺带攒两张 KPI 卡的历史（口径与 getHomeKpi 逐字一致）：
    // - 缺口合计只算 out/low 且设安全线的行，累加 max(安全−现存)；
    // - 接近安全 = warn 档行数。
    // ⚠️ update 留空：当天已有快照不覆盖，与覆盖率/日总量同语义。
    const gapKg = rated
      .filter((item) => item.status === "out" || item.status === "low")
      .reduce((sum, item) => sum + Math.max(item.safetyKg - item.qtyKg, 0), 0)
    const warnCount = items.filter((item) => item.status === "warn").length
    await prisma.coverageSnapshot.upsert({
      where: { snapDate_scope: { snapDate, scope: "item" } },
      create: {
        snapDate,
        scope: "item",
        rated: rated.length,
        pass,
        coverage: rated.length ? Math.round((pass / rated.length) * 10000) : 0,
        gapKg,
        warnCount,
        source,
      },
      update: {},
    })
  }
}

/**
 * 真正跑一轮同步。GET 锁：同一 kind 已在跑就直接返回 skipped，不叠着打桥
 * （产品链路单次 21s，叠两次会把 NC 视图拖垮）。
 */
export async function syncInventory(kind: InventoryKind): Promise<SyncResult> {
  if (state.locks.has(kind)) {
    return { ok: true, kind, rows: 0, message: "本轮已在同步中，跳过" }
  }
  state.locks.add(kind)
  state[kind].running = true
  const started = Date.now()
  try {
    let items: Item[]
    if (kind === "product") {
      const payload = await bridgeGet<BridgeTable>(
        "/inventory?limit=5000&offset=0"
      )
      assertNotTruncated(payload, payload.rows.length, "/inventory")
      items = buildProductRows(payload)
    } else {
      const payload = await bridgeGet<BridgeTable>("/rawmat")
      assertNotTruncated(payload, payload.rows.length, "/rawmat")
      items = buildRawRows(payload)
      // 月度出库：本月 + 上月，按短码回填。两次取数各自失败降级为空 Map，
      // 不中断库存主表同步（outQtyKg 留 0，前端显示「—」）。
      const months = outboundMonths()
      const [current, previous] = await Promise.all([
        fetchOutboundByShortCode(months.current),
        fetchOutboundByShortCode(months.previous),
      ])
      if (current.size || previous.size) {
        for (const item of items) {
          if (current.has(item.code))
            item.outQtyKg = Math.round((current.get(item.code) ?? 0) * 1000)
          if (previous.has(item.code))
            item.outPrevMonthKg = Math.round((previous.get(item.code) ?? 0) * 1000)
        }
      }
    }
    if (!items.length) throw new Error("解析后 0 行，拒绝清空本地库存表")
    await replace(kind, items)
    await saveDayTotal(kind, items, "nc-sync")
    invalidateHomeInventoryCaches()
    // 单品日快照（日报「库存速览」的昨日来源）：只写日报品种，失败不中断主同步。
    if (kind === "raw") {
      try {
        await saveInventoryDaySnapshot(items)
      } catch (error) {
        console.warn(
          `[inventory-sync] 库存日快照写入失败: ${error instanceof Error ? error.message : String(error)}`
        )
      }
    }

    const at = new Date().toISOString()
    state[kind] = {
      running: false,
      lastAt: at,
      lastOkAt: at,
      lastRows: items.length,
      lastError: "",
    }
    return {
      ok: true,
      kind,
      rows: items.length,
      message: `同步完成 ${items.length} 条（${Date.now() - started}ms）`,
      at,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    state[kind] = {
      ...state[kind],
      running: false,
      lastAt: new Date().toISOString(),
      lastError: message.slice(0, 300),
    }
    // 不抛：调度器靠 ok:false + message 记录，抛了会影响调度链。
    return { ok: false, kind, rows: 0, message }
  } finally {
    state.locks.delete(kind)
  }
}

/** 调度器入口：两条链路串行跑，不并发打桥。 */
export async function syncInventoryAll(): Promise<{
  ok: boolean
  message: string
}> {
  const raw = await syncInventory("raw")
  const product = await syncInventory("product")
  const ok = raw.ok && product.ok
  return {
    ok,
    message: `原材料 ${raw.rows} 条 / 产品 ${product.rows} 条${
      ok ? "" : `；失败：${[raw, product].filter((r) => !r.ok).map((r) => r.message).join("、")}`
    }`,
  }
}
