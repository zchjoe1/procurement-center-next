import { prisma } from "./db"
import { cachedHomeQuery, invalidateHomeKpi } from "./home-cache"
import type { HomeKpiPayload } from "@/features/dashboard/components/kpi/home-kpi-types"

export { invalidateHomeKpi }

/**
 * 首页四卡汇总：全部从本地表算，不再代理老采购中心。
 *
 * 口径 1:1 对齐老系统 lib/stats.js 的 getStats().kpi：
 * - 原材料现存量 = raw_materials.qty 求和 ⇒ 本地 inventory_item.qtyTotalKg
 *   （含留货！与库存页缺货用的 qtyKg 差约 507 吨，两个口径不能混）；
 * - 红/黄/蓝 = 六档 out+low / warn / watch，sku=原材料行数；
 * - gapSum 只对 out/low 且设了安全线的行累加；
 * - zeroStock = qty<=0 且 safety<=0（数据缺口，不参与预警）；
 * - watchQty = watch 档的现存量合计；
 * - monthPurchase = 最新月发票价税合计 / 10000（万元），mom = 相邻月环比；
 * - yesterday.delta = 今日现存量 − 上一快照日的总量，基准日取快照日期。
 *
 * ⚠️ 发票必须带基础过滤：NC 草稿态单据（status 非 2/3）不进统计。
 * ⚠️ 数量单位存 kg，出口一律 ÷1000 转吨；金额存分，÷1000000 转万元。
 */

const BASE_FILTER_SQL = `(COALESCE(src,'') != 'nc' OR COALESCE(nc_status,'') IN ('2','3'))`

function todayShanghai(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" })
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

/** 从本地表算四卡，返回与旧接口完全相同的契约（带 5 分钟进程内缓存）。 */
export async function getHomeKpi(): Promise<HomeKpiPayload> {
  return cachedHomeQuery("home-kpi", computeHomeKpi)
}

async function computeHomeKpi(): Promise<HomeKpiPayload> {
  // 原材料六档 + 现存量，一次查全量（约 500 行）。
  const rows = await prisma.inventoryItem.findMany({
    where: { kind: "raw" },
    select: {
      qtyKg: true,
      qtyTotalKg: true,
      safetyKg: true,
      status: true,
    },
  })

  const counts: Record<string, number> = {
    out: 0, low: 0, warn: 0, watch: 0, ok: 0, na: 0,
  }
  let stockQtyKg = 0
  let watchQtyKg = 0
  let gapSumKg = 0
  let zeroStock = 0

  for (const row of rows) {
    const st = row.status in counts ? row.status : "na"
    counts[st]++
    // 首页现存量按含留货口径（老 raw_materials.qty）
    stockQtyKg += row.qtyTotalKg
    // 预警判定与缺口按常规口径
    if ((st === "out" || st === "low") && row.safetyKg > 0) {
      gapSumKg += Math.max(row.safetyKg - row.qtyKg, 0)
    }
    if (st === "watch") watchQtyKg += row.qtyKg
    // 老系统 zeroStock 用含留货现存量判（raw_materials.qty）
    if (row.qtyTotalKg <= 0 && row.safetyKg <= 0) zeroStock++
  }

  // 较昨日：今日总量 − 上一快照日总量。
  // 今日快照由库存同步落；若同步尚未跑过，取最近两条快照算。
  const snapshots = await prisma.inventoryDayTotal.findMany({
    where: { kind: "raw" },
    orderBy: { snapDate: "desc" },
    take: 2,
  })
  const today = todayShanghai()
  let stockDelta = 0
  let stockBaseDate: string | null = null
  if (snapshots.length >= 2) {
    const latest = snapshots[0]
    const base = latest.snapDate === today ? snapshots[1] : latest
    const currentKg = latest.snapDate === today ? latest.qtyTotalKg : stockQtyKg
    stockDelta = round1((currentKg - base.qtyTotalKg) / 1000)
    stockBaseDate = base.snapDate
  } else if (snapshots.length === 1) {
    // 只有一天快照：用实时总量减它，能反映当天变化。
    stockDelta = round1((stockQtyKg - snapshots[0].qtyTotalKg) / 1000)
    stockBaseDate = snapshots[0].snapDate
  }

  // 月度采购额：按 ym 聚合，带基础过滤。只取金额 > 0 的月份。
  const monthlyRows = await prisma.$queryRawUnsafe<{ ym: string; cents: bigint }[]>(
    `SELECT ym, SUM(total_amount_cents) AS cents
       FROM purchase_invoice
      WHERE ${BASE_FILTER_SQL}
      GROUP BY ym
      ORDER BY ym`
  )
  const months = monthlyRows
    .map((row) => ({ ym: row.ym, wan: Number(row.cents) / 1_000_000 }))
    .filter((row) => row.wan > 0)

  const latestMonth = months[months.length - 1]
  const prevMonth = months[months.length - 2]
  const monthPurchase = round1(latestMonth?.wan ?? 0)
  const mom =
    prevMonth && prevMonth.wan > 0
      ? round1(((monthPurchase - prevMonth.wan) / prevMonth.wan) * 100)
      : 0

  // 部分月份判定：最新月若尚未结束，环比不能当完整月结论。
  // 老系统也按「最新月是否当前月」判（当前月必然未结账）。
  const todayDate = new Date()
  const currentYm = `${todayDate.getFullYear()}-${String(todayDate.getMonth() + 1).padStart(2, "0")}`
  const momPartial = Boolean(latestMonth && latestMonth.ym === currentYm)

  const currentYear = String(todayDate.getFullYear())
  const thisYear = months.filter((row) => row.ym.startsWith(currentYear))
  const yearTotal = round1(thisYear.reduce((sum, row) => sum + row.wan, 0))
  const monthAvg = thisYear.length ? round1(yearTotal / thisYear.length) : 0

  return {
    // 库存
    stockQty: round1(stockQtyKg / 1000),
    stockDelta,
    stockBaseDate,
    sku: rows.length,
    zeroStock,
    // 需补货
    replenish: counts.out + counts.low,
    gapTotal: round1(gapSumKg / 1000),
    outCount: counts.out,
    lowCount: counts.low,
    // 接近安全
    nearSafety: counts.warn,
    // 老系统 kpi.blue = watch 档（偏低关注），不是独立的第七档。
    lowConcern: counts.watch,
    watchQty: round1(watchQtyKg / 1000),
    // 采购
    monthPurchase,
    mom,
    momPartial,
    yearTotal,
    monthAvg,
    fetchedAt: new Date().toISOString(),
  }
}
