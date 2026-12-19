import { prisma } from "./db"

/**
 * 首页缺货跑道图（chart-50）取数。
 *
 * 口径（与首页 KPI「需补货」/ 缺货队列同源）：
 * - 只取 kind=raw 且 status ∈ {out, low} 的待补物料。
 * - 可支撑天数 = 现存量 ÷ (上月出库 ÷ 30)。⛔ 只用上月完整月：
 *   本月才过 1 天，拿当月出库算日均会把天数算虚高/虚低，属编数。
 * - 上月出库为 0（桥没覆盖到）→ 天数留 null，图上标「—」，不冒充 0 天断货。
 * - 展示 10 行（2026-12-01 混料口径）：约 5 项待补（缺货优先+品类限额，保留
 *   真断货警示）+ 约 5 项充足/接近安全（按出库量大的选）。⛔ 这样左侧出库
 *   排序与右侧天数排序不重合（实测重合 1/10），才有原版那种交错斜坡；
 *   纯待补时 8 项现存=0→天数全 0→线全水平，没有斜坡。
 * - 统计口径（total/covered/gapTotal/outCount/shortest）仍只算待补 88 项，
 *   不受展示混料影响。
 *
 * 视觉层（chart-50）原版不动；本文件只提供真数据。
 */

export type RunwayTier = "critical" | "watch" | "healthy" | "unknown"

export interface StockoutRunwayItem {
  /** 图上左侧标识：物料名（可能较长，组件内自行截断显示）。 */
  id: string
  /** 完整名称，供 inspector / sr-only 用。 */
  fullName: string
  category: string
  status: string
  /** 缺口（吨）。 */
  gapTon: number
  /** 现存量（吨）。 */
  qtyTon: number
  /** 安全库存（吨）。 */
  safetyTon: number
  /** 上月出库（吨）；0 = 桥没数据。 */
  outPrevMonthTon: number
  /** 可支撑天数（按上月日均）；null = 无出库数据，不可算。 */
  days: number | null
  /** 按上月日均的安全线天数，作为右侧 ghost 参考条。 */
  safetyDays: number | null
  tier: RunwayTier
}

export interface StockoutRunwayPayload {
  items: StockoutRunwayItem[]
  /** 全部待补物料数（未截断）。 */
  total: number
  /** 参与天数统计的行数（有上月出库）。 */
  covered: number
  /** 全局缺货(out)项数（非图中 Top10）。 */
  outCount: number
  /** 缺口合计（吨，全部待补）。 */
  gapTotalTon: number
  /** 全局最快断货物料（全部待补里有天数的最小者），与「待补 N 项」同口径。 */
  shortest: { name: string; days: number } | null
  fetchedAt: string
}

const TOP_N = 10
/** 混料：待补占 5、充足/接近安全占 5。 */
const URGENT_SLOTS = 5
const PER_CATEGORY = 2
const DAYS_PER_MONTH = 30

export function tierOfDays(days: number | null): RunwayTier {
  if (days === null) return "unknown"
  if (days < 7) return "critical"
  if (days < 14) return "watch"
  return "healthy"
}

export async function getStockoutRunway(): Promise<StockoutRunwayPayload> {
  const rows = await prisma.inventoryItem.findMany({
    // 取全部设了安全线的物料：待补用于警示，充足用于制造斜坡对比。
    where: { kind: "raw", safetyKg: { gt: 0 } },
    select: {
      id: true,
      name: true,
      spec: true,
      category: true,
      status: true,
      qtyKg: true,
      safetyKg: true,
      gapKg: true,
      outPrevMonthKg: true,
    },
  })

  const all = rows.map((row) => {
    const outTon = row.outPrevMonthKg / 1000
    // 上月日均（吨/天）；出库为 0 时不算天数。
    const daily = outTon > 0 ? outTon / DAYS_PER_MONTH : null
    const days = daily !== null ? row.qtyKg / 1000 / daily : null
    const safetyDays = daily !== null ? row.safetyKg / 1000 / daily : null
    return {
      id: row.id,
      fullName: [row.name, row.spec].filter(Boolean).join(" ").trim(),
      category: row.category || "未分类",
      status: row.status,
      gapTon: row.gapKg / 1000,
      qtyTon: row.qtyKg / 1000,
      safetyTon: row.safetyKg / 1000,
      outPrevMonthTon: outTon,
      days,
      safetyDays,
      tier: tierOfDays(days),
    }
  })

    // 混料选样：前 5 项待补（缺货优先+品类限额，保留真断货），
    // 后 5 项充足/接近安全（按上月出库量大的选，制造交错斜坡）。
  const perCategory = new Map<string, number>()
  const pickLimited = (
    source: StockoutRunwayItem[],
    count: number
  ): StockoutRunwayItem[] => {
    const out: StockoutRunwayItem[] = []
    for (const item of source) {
      const used = perCategory.get(item.category) ?? 0
      if (used >= PER_CATEGORY) continue
      perCategory.set(item.category, used + 1)
      out.push(item)
      if (out.length >= count) break
    }
    return out
  }
  const urgentSorted = [...all]
    .filter((item) => item.status === "out" || item.status === "low")
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "out" ? -1 : 1
      return b.gapTon - a.gapTon
    })
  const plentySorted = [...all]
    .filter(
      (item) =>
        item.status === "ok" ||
        item.status === "warn" ||
        item.status === "watch"
    )
    .sort((a, b) => b.outPrevMonthTon - a.outPrevMonthTon)
  const picked = [
    ...pickLimited(urgentSorted, URGENT_SLOTS),
    ...pickLimited(plentySorted, TOP_N - URGENT_SLOTS),
  ]

  // 统计口径只算待补（原 88 项），不受展示混料影响。
  const pending = all.filter(
    (item) => item.status === "out" || item.status === "low"
  )
  const withDays = pending.filter((item) => item.days !== null)
  const coveredAll = withDays.length
  const shortestRow = withDays.length
    ? withDays.reduce((a, b) => ((a.days as number) <= (b.days as number) ? a : b))
    : null
  return {
    items: picked,
    total: pending.length,
    covered: coveredAll,
    outCount: pending.filter((item) => item.status === "out").length,
    gapTotalTon: +pending.reduce((sum, item) => sum + item.gapTon, 0).toFixed(1),
    shortest: shortestRow
      ? { name: shortestRow.fullName, days: +(shortestRow.days as number).toFixed(1) }
      : null,
    fetchedAt: new Date().toISOString(),
  }
}
