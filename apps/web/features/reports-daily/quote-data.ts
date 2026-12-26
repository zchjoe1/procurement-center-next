/**
 * 日报页的板块口径：把行情行归到老项目那四个板块，并算卡片要用的汇总。
 *
 * 四板块沿用老项目 public/js/views/reports.js 的命名：
 * 有色现货 / 钢铁原料 / 期货行情 / 库存速览。
 * 行数据来自 lib/market-quotes.ts（真实同步，market_quote 表），此处只做分组与统计。
 */
import type { DailyQuoteRow } from "@/lib/market-quotes"

export type QuoteGroupKey = "spot" | "steel" | "fut" | "inv"

export type QuoteRow = DailyQuoteRow

/** 板块 → 卡片键（卡片图标、筛选值都用它）。 */
export const CATEGORY_TO_KEY: Record<string, QuoteGroupKey> = {
  有色现货: "spot",
  钢铁原料: "steel",
  期货行情: "fut",
  库存速览: "inv",
}

export const GROUP_ORDER: QuoteGroupKey[] = ["spot", "steel", "fut", "inv"]

export const GROUP_LABEL: Record<QuoteGroupKey, string> = {
  spot: "有色现货",
  steel: "钢铁原料",
  fut: "期货行情",
  inv: "库存速览",
}

/** 现货/钢铁/期货是报价（元/吨），库存速览是吨数，两套口径不能混。 */
export const GROUP_UNIT: Record<QuoteGroupKey, string> = {
  spot: "元/吨",
  steel: "元/吨",
  fut: "元/吨",
  inv: "吨",
}

/**
 * 语义色轴：涨/增走 gain（红）、跌/亏走 loss（绿）、状态走
 * success/warning/destructive，其余一律 muted-foreground。
 * 桌面端四卡的紫/琥珀/蓝/青只是板块装饰色（quote-report.tsx 的 GROUP_TONE），
 * 刻意避开红绿，不与表格的涨跌语义混用；手机端与导出图片仍为中性。
 */

export interface QuoteGroupSummary {
  key: QuoteGroupKey
  label: string
  unit: string
  count: number
  up: number
  down: number
  flat: number
  /** 板块首行，卡片主数字取它。 */
  lead: QuoteRow | null
  /** 板块内涨跌幅的算术平均。 */
  avgPct: number
  /** 库存速览的合计吨数（其它板块不用）。 */
  total: number
  /** 本板块数据的业务日（板块内最新一条）；空串 = 没有数据 */
  asOf: string
  /** 本板块有行落后于全表最新日 ⇒ 卡片要标「停在 X」 */
  stale: boolean
}

/** 涨跌分档：不到 0.5（吨数不到半吨）算平，和表格里「持平」的口径一致。 */
export function directionOf(delta: number): "up" | "down" | "flat" {
  if (delta > 0.5) return "up"
  if (delta < -0.5) return "down"
  return "flat"
}

export function groupKeyOf(row: QuoteRow): QuoteGroupKey {
  return CATEGORY_TO_KEY[row.category] ?? "spot"
}

/**
 * 库存板块合计可用天数：纯库存（排除在途）÷ 各品种上月日均消耗之和。
 *
 * ⛔ 分母口径同 lib/stockout-runway.ts：只用上月完整月 ÷ 30，本月的
 *    outQtyKg 才过几天，拿它算日均属于编数。
 * ⛔ 任一参与行没有出库数据就不出天数 —— 少算一行分母会把天数虚高。
 * 图版（quote-image）与网页结论卡共用这一个函数，避免两处各算一套。
 */
export function inventoryRunway(rows: QuoteRow[]) {
  const pure = rows.filter((row) => !/在途|未发/.test(row.name))
  const stockT = pure.reduce((sum, row) => sum + row.price, 0)
  const complete =
    pure.length > 0 && pure.every((row) => row.dailyUseT !== null && row.dailyUseT > 0)
  const dailyUseT = complete
    ? pure.reduce((sum, row) => sum + (row.dailyUseT ?? 0), 0)
    : null
  return {
    stockT,
    dailyUseT,
    days: dailyUseT !== null && dailyUseT > 0 ? stockT / dailyUseT : null,
  }
}

/**
 * 全表涨跌家数与均值：只统计「有昨日价且有日线走势」的报价行。
 *
 * ⛔ 库存速览是吨数不是元/吨，不参与涨跌家数（也不参与均值）——
 *    否则「家数含库存、均值不含」会让同一行口径互相打架。
 * ⛔ 没昨日价的行 delta=0 也不归「平」，那是没数据，由 pending 单独说清。
 */
export function quoteDirectionCounts(rows: QuoteRow[]) {
  const quoted = rows.filter((row) => row.hasPrev && row.trend.length > 0)
  return {
    up: quoted.filter((row) => directionOf(row.delta) === "up").length,
    down: quoted.filter((row) => directionOf(row.delta) === "down").length,
    flat: quoted.filter((row) => directionOf(row.delta) === "flat").length,
    avgPct: quoted.length
      ? quoted.reduce((sum, row) => sum + row.pct, 0) / quoted.length
      : 0,
  }
}

/** 四板块固定返回（没有数据的板块也在，卡片照样显示「0 项」）。 */
export function buildGroups(rows: QuoteRow[]): QuoteGroupSummary[] {
  return GROUP_ORDER.map((key) => {
    const own = rows.filter((row) => groupKeyOf(row) === key)
    const counts = { up: 0, down: 0, flat: 0 }
    for (const row of own) counts[directionOf(row.delta)] += 1
    const quoted = own.filter((row) => row.trend.length > 0)
    const avgPct = quoted.length
      ? quoted.reduce((sum, row) => sum + row.pct, 0) / quoted.length
      : 0
    return {
      key,
      label: GROUP_LABEL[key],
      unit: GROUP_UNIT[key],
      count: own.length,
      ...counts,
      lead: own[0] ?? null,
      avgPct,
      total: own.reduce((sum, row) => sum + row.price, 0),
      asOf: own.reduce((max, row) => (row.quoteDate > max ? row.quoteDate : max), ""),
      stale: own.some((row) => row.stale),
    }
  })
}
