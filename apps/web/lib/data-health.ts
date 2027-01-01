import fs from "node:fs"

import { prisma } from "./db"
import { resolveDbPath } from "./db-backup"

/**
 * 数据健康巡检（老系统 lib/data-health.js 6 条断言的本地化移植）。
 *
 * 断言（全部只读业务表，不写业务表）：
 *   1) 产品预警数（inventory_item kind=product status ∈ out/low）日环比
 *   2) 原材料预警数（kind=raw）日环比
 *   3) 当日检测批次数 vs 近 30 日均值（quality_tests，stale_at IS NULL）
 *   4) quality_tests 里 stale_at 非空行占比
 *   5) 主表行数（inventory_item 产品 / 原材料）
 *   6) 数据库文件大小（主库 + -wal）
 *
 * 结果去向：
 * - 基线存 app_setting 的 `data-health.baseline`（JSON，只留最近 14 天）——
 *   随库备份，容器重建不丢（老系统旁挂 JSON 文件的做法在卷里也成立，但进库更省心）。
 * - 偏离信息通过 JobResult.message 返回 → scheduler 落 job_state.error / status=warn，
 *   系统设置「后台调度」页直接可见（新栈没有老的 data_trust_log 表）。
 * - ⛔ 日期必须在 run 内部现算（长驻进程陷阱）；模块顶层不许缓存 TODAY。
 * - 影子模式默认开启（DATA_HEALTH_SHADOW !== "0"）：只记基线不报偏离，攒够 7 天
 *   由老板把 DATA_HEALTH_SHADOW=0 后再切判定（与老系统切换口径一致）。
 */

export const DATA_HEALTH_TH = {
  dodPct: 0.5, // 预警日环比：偏离 ≥50% 且绝对量 ≥5 条才算异常
  dodAbs: 5,
  qcDropRatio: 0.5, // 当日检测 < 均值一半且少 ≥10 批
  qcDropAbs: 10,
  qcSpikeRatio: 2, // 当日检测 > 均值两倍且多 ≥20 批
  qcSpikeAbs: 20,
  staleRatio: 0.05, // stale_at 非空占比 >5% 异常
  rowsChangeRatio: 0.3, // 行数相对前次变动 >30% 且 ≥50 行
  rowsChangeAbs: 50,
  dbBytesMax: 2 * 1024 ** 3, // 单库 >2GiB 提醒
  dbGrowRatio: 1.5,
} as const

export const DATA_HEALTH_BASELINE_KEY = "data-health.baseline"
const BASELINE_KEEP_DAYS = 14
const AVG_WINDOW_DAYS = 30

export type HealthCurrent = {
  productAlerts: number
  materialAlerts: number
  todayBatches: number
  /** 近 3 天（不含今日）检测批次数，用于识别周末/节假日休市而非同步断流。 */
  recentBatches: number
  avgBatches: number
  staleRows: number
  totalQualityRows: number
  productRows: number
  rawRows: number
  dbBytes: number
}

export type HealthBaselineDay = {
  productAlerts: number
  materialAlerts: number
  productRows: number
  rawRows: number
  dbBytes: number
}

export type HealthPrev = HealthBaselineDay & { date: string }

export type HealthCheck = {
  key: string
  label: string
  value: string
  base: string
  dev: boolean
  brief: string
}

const pad2 = (n: number) => String(n).padStart(2, "0")

function ymdLocal(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number)
  return ymdLocal(new Date(y, m - 1, d + n))
}

function pctStr(cur: number, base: number): string {
  if (!base) return "—"
  const p = ((cur - base) / base) * 100
  return `${p >= 0 ? "+" : ""}${p.toFixed(0)}%`
}

function humanBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)}G`
  return `${Math.round(bytes / 1024 ** 2)}M`
}

/** 业务摘要（≤80 汉字），与老系统 note 纪律一致。 */
function clip(text: string, n = 80): string {
  const a = Array.from(text)
  return a.length <= n ? text : `${a.slice(0, n - 1).join("")}…`
}

export function evaluateDataHealth(
  cur: HealthCurrent,
  prev: HealthPrev | null,
  th = DATA_HEALTH_TH
): { checks: HealthCheck[]; deviations: HealthCheck[]; note: string } {
  const checks: HealthCheck[] = []

  // 1) 产品预警日环比
  {
    const base = prev?.productAlerts ?? null
    const dev =
      base != null &&
      Math.abs(cur.productAlerts - base) >= th.dodAbs &&
      base > 0 &&
      Math.abs((cur.productAlerts - base) / base) > th.dodPct
    checks.push({
      key: "productAlerts",
      label: "产品预警数",
      value: String(cur.productAlerts),
      base: base == null ? "" : String(base),
      dev,
      brief: `${cur.productAlerts}${base != null ? `（昨 ${base}，${pctStr(cur.productAlerts, base)}）` : "（无基线）"}`,
    })
  }
  // 2) 原材料预警日环比
  {
    const base = prev?.materialAlerts ?? null
    const dev =
      base != null &&
      Math.abs(cur.materialAlerts - base) >= th.dodAbs &&
      base > 0 &&
      Math.abs((cur.materialAlerts - base) / base) > th.dodPct
    checks.push({
      key: "materialAlerts",
      label: "原材料预警数",
      value: String(cur.materialAlerts),
      base: base == null ? "" : String(base),
      dev,
      brief: `${cur.materialAlerts}${base != null ? `（昨 ${base}，${pctStr(cur.materialAlerts, base)}）` : "（无基线）"}`,
    })
  }
  // 3) 当日检测批次 vs 近 30 日均值
  //    当日 0 批但近 3 天有过检测 ⇒ 视为休市/节假日（元旦、春节、周末），不报偏离；
  //    连续 3 天以上无检测仍会告警，避免真实同步断流被长期掩盖。
  {
    const holidayLike = cur.todayBatches === 0 && cur.recentBatches > 0
    const dev =
      !holidayLike &&
      ((cur.todayBatches < cur.avgBatches * th.qcDropRatio &&
        cur.avgBatches - cur.todayBatches >= th.qcDropAbs) ||
        (cur.todayBatches > cur.avgBatches * th.qcSpikeRatio &&
          cur.todayBatches - cur.avgBatches >= th.qcSpikeAbs))
    checks.push({
      key: "qualityToday",
      label: "当日检测批次",
      value: String(cur.todayBatches),
      base: cur.avgBatches.toFixed(1),
      dev,
      brief: `${cur.todayBatches} 批（30 日均 ${cur.avgBatches.toFixed(1)}）${holidayLike ? " · 休市" : ""}`,
    })
  }
  // 4) stale_at 非空占比
  {
    const ratio = cur.totalQualityRows ? cur.staleRows / cur.totalQualityRows : 0
    const dev = ratio > th.staleRatio
    checks.push({
      key: "staleRatio",
      label: "隔离行占比",
      value: String(cur.staleRows),
      base: String(cur.totalQualityRows),
      dev,
      brief: `${cur.staleRows}/${cur.totalQualityRows}（${(ratio * 100).toFixed(2)}%）`,
    })
  }
  // 5) 主表行数
  {
    const devInv =
      cur.productRows === 0 ||
      (prev &&
        Math.abs(cur.productRows - prev.productRows) >= th.rowsChangeAbs &&
        prev.productRows > 0 &&
        Math.abs((cur.productRows - prev.productRows) / prev.productRows) > th.rowsChangeRatio)
    const devRm =
      cur.rawRows === 0 ||
      (prev &&
        Math.abs(cur.rawRows - prev.rawRows) >= th.rowsChangeAbs &&
        prev.rawRows > 0 &&
        Math.abs((cur.rawRows - prev.rawRows) / prev.rawRows) > th.rowsChangeRatio)
    checks.push({
      key: "rows",
      label: "主表行数",
      value: `${cur.productRows}/${cur.rawRows}`,
      base: "",
      dev: Boolean(devInv || devRm),
      brief: `产品 ${cur.productRows} / 原材料 ${cur.rawRows}`,
    })
  }
  // 6) 数据库文件大小（主库 + WAL）
  {
    const base = prev?.dbBytes ?? null
    const dev =
      cur.dbBytes > th.dbBytesMax ||
      (base != null && base > 0 && cur.dbBytes > base * th.dbGrowRatio)
    checks.push({
      key: "dbBytes",
      label: "数据库大小",
      value: String(cur.dbBytes),
      base: base == null ? "" : String(base),
      dev,
      brief: `${humanBytes(cur.dbBytes)}${base != null ? `（昨 ${humanBytes(base)}）` : ""}`,
    })
  }

  const deviations = checks.filter((c) => c.dev)
  const note = clip(
    deviations.length
      ? `偏离${deviations.length}项：${deviations.map((c) => `${c.label} ${c.brief}`).join("；")}`
      : `巡检正常：产品预警${cur.productAlerts} 原材${cur.materialAlerts} 检测${cur.todayBatches}批 隔离${(cur.totalQualityRows ? (cur.staleRows / cur.totalQualityRows) * 100 : 0).toFixed(2)}% 库${humanBytes(cur.dbBytes)}`
  )
  return { checks, deviations, note }
}

async function collectCurrent(now: Date, days: number): Promise<HealthCurrent> {
  const today = ymdLocal(now)
  const from = addDays(today, -days)
  const recentFrom = addDays(today, -3)
  const [
    productAlerts,
    materialAlerts,
    todayBatches,
    recentBatches,
    rangeBatches,
    totalQualityRows,
    staleRows,
    productRows,
    rawRows,
  ] = await Promise.all([
    prisma.inventoryItem.count({ where: { kind: "product", status: { in: ["out", "low"] } } }),
    prisma.inventoryItem.count({ where: { kind: "raw", status: { in: ["out", "low"] } } }),
    prisma.qualityTest.count({ where: { testDate: today, staleAt: null } }),
    prisma.qualityTest.count({
      where: { testDate: { gte: recentFrom, lt: today }, staleAt: null },
    }),
    prisma.qualityTest.count({
      where: { testDate: { gte: from, lt: today }, staleAt: null },
    }),
    prisma.qualityTest.count(),
    prisma.qualityTest.count({ where: { staleAt: { not: null } } }),
    prisma.inventoryItem.count({ where: { kind: "product" } }),
    prisma.inventoryItem.count({ where: { kind: "raw" } }),
  ])
  const dbPath = resolveDbPath()
  let dbBytes = 0
  try {
    dbBytes += fs.statSync(/* turbopackIgnore: true */ dbPath).size
  } catch {
    // 库文件不存在时记 0，让断言自己暴露
  }
  try {
    dbBytes += fs.statSync(/* turbopackIgnore: true */ `${dbPath}-wal`).size
  } catch {
    // 没有 WAL 或已 checkpoint
  }
  return {
    productAlerts,
    materialAlerts,
    todayBatches,
    recentBatches,
    avgBatches: rangeBatches / days,
    staleRows,
    totalQualityRows,
    productRows,
    rawRows,
    dbBytes,
  }
}

type BaselineState = { days: Record<string, HealthBaselineDay> }

async function readBaseline(): Promise<BaselineState> {
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: DATA_HEALTH_BASELINE_KEY } })
    if (!row?.value) return { days: {} }
    const parsed = JSON.parse(row.value) as BaselineState
    return parsed && typeof parsed === "object" && parsed.days ? parsed : { days: {} }
  } catch {
    return { days: {} }
  }
}

async function writeBaseline(state: BaselineState, today: string, day: HealthBaselineDay) {
  state.days[today] = day
  const keep = Object.keys(state.days).sort().slice(-BASELINE_KEEP_DAYS)
  const out: BaselineState = { days: {} }
  for (const k of keep) out.days[k] = state.days[k]
  await prisma.appSetting.upsert({
    where: { key: DATA_HEALTH_BASELINE_KEY },
    create: { key: DATA_HEALTH_BASELINE_KEY, value: JSON.stringify(out) },
    update: { value: JSON.stringify(out) },
  })
}

export type DataHealthResult = {
  ok: boolean
  status: "ok" | "warn" | "shadow"
  message: string
  note: string
  deviations: number
}

/** 一轮巡检：取数 → 对比基线 → 更新基线 → 返回给调度器的 JobResult。 */
export async function runDataHealth(
  options: { shadow?: boolean; now?: Date; days?: number } = {}
): Promise<DataHealthResult> {
  const now = options.now ?? new Date()
  const today = ymdLocal(now)
  const days = Math.max(1, Math.min(365, Math.floor(options.days ?? AVG_WINDOW_DAYS)))
  const shadow = options.shadow ?? process.env.DATA_HEALTH_SHADOW !== "0"

  const cur = await collectCurrent(now, days)
  const state = await readBaseline()
  const prevDates = Object.keys(state.days)
    .filter((d) => d < today)
    .sort()
  const prev: HealthPrev | null = prevDates.length
    ? { date: prevDates[prevDates.length - 1], ...state.days[prevDates[prevDates.length - 1]] }
    : null

  const { deviations, note } = evaluateDataHealth(cur, prev)
  const status: DataHealthResult["status"] = shadow
    ? "shadow"
    : deviations.length
      ? "warn"
      : "ok"

  try {
    await writeBaseline(state, today, {
      productAlerts: cur.productAlerts,
      materialAlerts: cur.materialAlerts,
      productRows: cur.productRows,
      rawRows: cur.rawRows,
      dbBytes: cur.dbBytes,
    })
  } catch (error) {
    console.warn(
      `[data-health] 基线写入失败（不影响本次断言）: ${error instanceof Error ? error.message : String(error)}`
    )
  }

  const message = shadow ? `影子模式（只记基线）：${note}` : note
  if (!shadow && deviations.length) console.warn(`[data-health] ${note}`)

  return {
    ok: shadow ? true : deviations.length === 0,
    status,
    message,
    note,
    deviations: deviations.length,
  }
}
