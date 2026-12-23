import {
  REVENUE_PLAN_COLORS,
  type ChartDataPayload,
} from "@/features/dashboard/components/revenue/data"

import { prisma } from "./db"
import { cachedHomeQuery, invalidateHomeProcurementTrend } from "./home-cache"
import { categoryNameOf } from "./purchase-analysis"

export { invalidateHomeProcurementTrend }

/**
 * 首页 chart-9「采购趋势」的真实取数（服务端首屏用，按年口径）。
 *
 * 横轴是年份（2015…2026），不是月份——老板 2026-12-01 定的「按年看趋势」。
 * 品类归并复用 purchase-analysis 的 categoryNameOf（钢材二级下放 + 根分类），
 * 与采购分析页「品类构成」卡同一套口径，不另写字典、不编数。
 *
 * chart-9 只有 5 个柱位 / 5 个色值：全时段金额 Top4 品类单独成柱，
 * 其余全部品类合并「其他」，一分钱不丢。系列按全时段合计排名固定，
 * 这样每一年的 5 根柱代表同一批品类，才谈得上「趋势」。
 *
 * ⛔ BASE_FILTER 必带：NC 草稿态单据不能进采购额。
 * ⛔ 最新年的「未完月」（如 2026-12 只到 12-01）不计入年度柱：
 *    拿 1 天的 12 月当完整月、去比去年整年，会把增长显示成下降。
 *    prev 按上年同期月对齐，页脚标真实数据截止日。
 */
const BASE_FILTER =
  "(COALESCE(src,'') != 'nc' OR COALESCE(nc_status,'') IN ('2','3'))"

const WAN = 100 * 10000
const wan = (cents: number | bigint | null | undefined) =>
  Math.round(Number(cents ?? 0) / WAN)

const CHANNEL_COUNT = 4

/** 年×品类×月聚合；lastDay 是该组最大开票日，用来识别最新月的未完月。 */
type YearCell = {
  y: string
  p2: string
  p4: string
  mm: number
  cents: bigint | number
  lastDay: string
}

/** 该年该月最后一天（YYYY-MM-DD），用于判断月是否走完。 */
function monthEnd(y: string, mm: number): string {
  const last = new Date(Number(y), mm, 0).getDate()
  return `${y}-${String(mm).padStart(2, "0")}-${String(last).padStart(2, "0")}`
}

export async function getHomeProcurementTrend(): Promise<ChartDataPayload> {
  return cachedHomeQuery("home-procurement-trend", computeHomeProcurementTrend)
}

async function computeHomeProcurementTrend(): Promise<ChartDataPayload> {
  // 一次拿全时段「年 × 品类 × 月」三维度：年序列、Top4 排名、最新年覆盖月份、
  // 上年同期都从这里长出来，不在 JS 里拿年度合计去分摊编造。
  const rows = await prisma.$queryRawUnsafe<YearCell[]>(
    `SELECT substr(ym,1,4) AS y,
            substr(TRIM(COALESCE(material_code,'')),1,2) AS p2,
            substr(TRIM(COALESCE(material_code,'')),1,4) AS p4,
            CAST(substr(ym,6,2) AS INTEGER) AS mm,
            MAX(invoice_date) AS lastDay,
            SUM(total_amount_cents) AS cents
       FROM purchase_invoice
      WHERE ${BASE_FILTER} AND ym <> ''
      GROUP BY y, p2, p4, mm
      ORDER BY y, mm`
  )

  const byCategory = new Map<string, number>() // 品类名 -> 全时段分
  const cell = new Map<string, number>() // `${name}\u0001${year}\u0001${mm}` -> 分
  const yearTotal = new Map<string, number>() // 年 -> 分
  const yearMaxMonth = new Map<string, number>() // 年 -> 覆盖到的最大月
  const yearMonthTotal = new Map<string, number>() // `${year}-${mm}` -> 分
  const yearMonthLastDay = new Map<string, string>() // `${year}-${mm}` -> 最大开票日

  for (const row of rows) {
    const cents = Number(row.cents ?? 0)
    if (!cents) continue
    const y = row.y
    const mm = Number(row.mm)
    const name = categoryNameOf(row.p2, row.p4)
    const key = `${name}\u0001${y}\u0001${mm}`
    byCategory.set(name, (byCategory.get(name) ?? 0) + cents)
    cell.set(key, (cell.get(key) ?? 0) + cents)
    yearTotal.set(y, (yearTotal.get(y) ?? 0) + cents)
    yearMonthTotal.set(`${y}-${mm}`, (yearMonthTotal.get(`${y}-${mm}`) ?? 0) + cents)
    yearMaxMonth.set(y, Math.max(yearMaxMonth.get(y) ?? 0, mm))
    const ymKey = `${y}-${mm}`
    const prevDay = yearMonthLastDay.get(ymKey) ?? ""
    if (String(row.lastDay ?? "") > prevDay) yearMonthLastDay.set(ymKey, String(row.lastDay ?? ""))
  }

  const years = [...yearTotal.keys()].sort()
  const ranked = [...byCategory.entries()].sort((a, b) => b[1] - a[1])
  const head = ranked.slice(0, CHANNEL_COUNT).map(([name]) => name)
  const rest = ranked.slice(CHANNEL_COUNT).map(([name]) => name)
  const channels = rest.length ? [...head, "其他"] : head

  // 最新年若末月未走完（如 2026-12 只到 12-01），该月不算进年度柱：
  // 否则 1 天的 12 月被当成完整月、与去年整年比，会把增长显示成下降。
  const lastYear = years[years.length - 1] ?? ""
  const lastMaxMonth = yearMaxMonth.get(lastYear) ?? 12
  const lastMonthDay = yearMonthLastDay.get(`${lastYear}-${lastMaxMonth}`) ?? ""
  const partialLastMonth = Boolean(
    lastYear && lastMaxMonth && lastMonthDay && lastMonthDay < monthEnd(lastYear, lastMaxMonth)
  )
  // 年度柱与同比都 cut 到同一个月：未完月则剔除末月，用 1..N-1 对齐。
  const comparableMonth = partialLastMonth ? lastMaxMonth - 1 : lastMaxMonth

  const revenue: Record<string, number[]> = {}
  for (const [index, name] of channels.entries()) {
    const sources = index === CHANNEL_COUNT && rest.length ? rest : [name]
    revenue[`m${index}`] = years.map((y) => {
      const cover = y === lastYear ? comparableMonth : (yearMaxMonth.get(y) ?? 12)
      let cents = 0
      for (let mm = 1; mm <= cover; mm++) {
        for (const category of sources) {
          cents += cell.get(`${category}\u0001${y}\u0001${mm}`) ?? 0
        }
      }
      return wan(cents)
    })
  }

  const plans = channels.map((name, index) => ({
    id: `m${index}`,
    name,
    color: REVENUE_PLAN_COLORS[index] ?? REVENUE_PLAN_COLORS[0],
  }))

  // 上年同期：拿本年实际覆盖的月数对齐上年，不拿 11 个月硬比 12 个月。
  const prev: Record<string, number> = {}
  for (const y of years) {
    const py = String(Number(y) - 1)
    const cover = y === lastYear ? comparableMonth : (yearMaxMonth.get(y) ?? 12)
    let cents = 0
    for (let mm = 1; mm <= cover; mm++) {
      cents += yearMonthTotal.get(`${py}-${mm}`) ?? 0
    }
    if (cents) prev[y] = wan(cents)
  }

  // 页脚标真实数据截止日：未完月时精确到日，让读者知道末月没算进年度柱。
  const bookedThrough = lastYear
    ? partialLastMonth
      ? lastMonthDay
      : `${lastYear}-${String(lastMaxMonth).padStart(2, "0")}`
    : ""

  return {
    year: Number(lastYear),
    granularity: "year",
    months: years,
    plans,
    revenue,
    prev,
    // 最新年已结账（按年没有「未结账估算」概念），不画估算层。
    openMonth: null,
    defaultMonth: lastYear,
    bookedThrough,
    syncedAt: "刚刚",
    fetchedAt: new Date().toISOString(),
  }
}

export type HomeProcurementTrend = Awaited<ReturnType<typeof getHomeProcurementTrend>>
