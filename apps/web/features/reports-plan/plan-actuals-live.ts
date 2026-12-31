/**
 * 计划页「实际采购」实时取数（server-only，与计划金额/数量解耦）。
 *
 * - 历史已结算年份（< LIVE_FROM_YEAR）沿用 data/plan-actuals.ts 静态值，避免历史数字漂移；
 * - LIVE_FROM_YEAR 及之后从 purchase_invoice 按 NC 物料编码实时汇总，
 *   口径与 plan-actuals.ts 原始生成脚本一致；
 * - 内存缓存 5 分钟（globalThis，与质量页同范式），发票同步落库后调
 *   invalidatePlanActuals() 立即作废，刷新页面即见新采购额。
 */
import { prisma } from "@/lib/db"

import { staticPlanActuals, type PlanActuals } from "./plan-actuals-types"

export { staticPlanActuals, type PlanActuals }

/** 从这一年开始改用 purchase_invoice 实时汇总（2026 起）。 */
export const LIVE_ACTUALS_FROM_YEAR = 2026

/** 4 位 NC 物料编码 → 计划页旧分类名（与 plan-actuals.ts 原始生成脚本同口径）。 */
const ACTUAL_CODE_MAP: Record<string, string> = {
  "1201": "盘元",
  "1202": "药芯焊丝钢带",
  "1203": "不锈钢丝",
  "3601": "焊带",
  "1302": "有色",
  "1801": "化工",
  "1802": "水玻璃",
  "1701": "矿石",
  "1501": "钛系列",
  "1401": "铁合金",
}

function actualCategoryOf(code: string | null | undefined): string {
  const c = String(code ?? "").trim()
  return ACTUAL_CODE_MAP[c.slice(0, 4)] ?? (c.slice(0, 2) === "19" ? "包装" : "维修保障")
}

const CACHE_TTL_MS = 5 * 60 * 1000
const CACHE_KEY = "__pcn_plan_actuals_cache__"

type CacheEntry = { at: number; data: PlanActuals }
function cacheStore() {
  const g = globalThis as unknown as Record<string, CacheEntry | undefined>
  return g
}

export function invalidatePlanActuals() {
  delete cacheStore()[CACHE_KEY]
}

async function loadLiveActuals(): Promise<PlanActuals> {
  // 基础过滤与 purchase-analysis.ts / rebuild-plan-data.ts 一致：排除未生效 NC 草稿。
  const rows = await prisma.$queryRawUnsafe<
    { y: string; mc: string; cents: bigint | number; last_date: string | null }[]
  >(
    `SELECT substr(ym, 1, 4) AS y, material_code AS mc,
            SUM(total_amount_cents) AS cents, MAX(invoice_date) AS last_date
       FROM purchase_invoice
      WHERE substr(ym, 1, 4) >= ?
        AND (COALESCE(src,'') != 'nc' OR COALESCE(nc_status,'') IN ('2','3'))
      GROUP BY substr(ym, 1, 4), material_code`,
    String(LIVE_ACTUALS_FROM_YEAR)
  )

  const result = staticPlanActuals()
  const byYear = new Map<number, Record<string, number>>()
  const through = new Map<number, string>()
  for (const row of rows) {
    const year = Number(row.y)
    if (!Number.isFinite(year)) continue
    const map = byYear.get(year) ?? {}
    const category = actualCategoryOf(row.mc)
    map[category] = (map[category] ?? 0) + Number(row.cents ?? 0) / 100
    byYear.set(year, map)
    const date = String(row.last_date ?? "")
    if (date && date > (through.get(year) ?? "")) through.set(year, date)
  }
  for (const [year, map] of byYear) {
    const total = Object.values(map).reduce((sum, v) => sum + v, 0)
    // 「有色焊丝」是历史别名，与「有色」同值，兼容旧分类键。
    if (map["有色"] !== undefined) map["有色焊丝"] = map["有色"]
    result.totalByYear[year] = total
    result.byCategoryByYear[year] = map
    if (through.has(year)) result.throughByYear[year] = through.get(year)!
  }
  return result
}

/** 服务端首屏入口：5 分钟缓存 + 异常回退静态，不阻塞页面。 */
export async function getPlanActuals(): Promise<PlanActuals> {
  const store = cacheStore()
  const hit = store[CACHE_KEY]
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data
  try {
    const data = await loadLiveActuals()
    store[CACHE_KEY] = { at: Date.now(), data }
    return data
  } catch (error) {
    console.warn("[plan-actuals] 实时实际采购汇总失败，回退静态数据：", error)
    return staticPlanActuals()
  }
}
