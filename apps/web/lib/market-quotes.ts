/**
 * 行情读取：日报页的唯一取数入口。
 *
 * 口径（与老项目 lib/repo/spot-quotes.js 对齐）：
 * - 「今日」= 该品种最新一条；「昨日」= 同品种上一条更早日期（不是"今天减一天"，
 *   周末/停更时也能拿到真正的前一交易日）。
 * - 上一条与本条相隔超过 STALE_DAYS 天时，昨日置空、涨跌显示「—」：
 *   老项目 2026-10-23 踩过 —— 某品种停更 76 天后恢复，前端把两个月前那条当成
 *   「昨日」，涨跌算成 ▲200，老板问「数据怎么感觉不对」。
 * - 近 14 日走势取最近 14 条（升序），不足 2 条不出线。
 */
import { prisma } from "./db"
import type { QuoteCategory } from "./market-fetch"
import { loadInventoryQuoteLines, type InventoryQuoteLine } from "./inventory-quote"

/** 与实现页顺序一致：四板块固定顺序就是卡片与表格的顺序。 */
export const CATEGORY_ORDER: QuoteCategory[] = [
  "有色现货",
  "钢铁原料",
  "期货行情",
  "库存速览",
]

/**
 * 品种的业务顺序（老板明确过）：有色 铜→铝→镍→铬，钢铁 钢坯→焦炭→铁矿石→螺纹钢(天津/成都)，
 * 期货 螺纹→焦炭→铁矿石。不在表里的品种排在该板块末尾，按名称排。
 * ⛔ 别用 localeCompare 直接排中文：会把「1#镍」排到「A00铝」前面，卡片首行也跟着变。
 */
const NAME_ORDER: Record<string, number> = {
  "1#铜": 1,
  "A00铝": 2,
  "1#镍": 3,
  金属铬: 4,
  钢坯: 1,
  焦炭: 2,
  铁矿石: 3,
  "螺纹钢(天津)": 4,
  "螺纹钢(成都)": 5,
  螺纹钢主连: 1,
  焦炭主连: 2,
  铁矿石主连: 3,
  // 库存速览（老项目手录顺序：H08A 在前、H08A(Y) 在后）
  盘条H08A: 1,
  "盘条H08A(Y)": 2,
}

/** 上一条与本条相隔超过这么多天，就不认作「昨日」。 */
const STALE_DAYS = 7

/** 只读近这么久的行：走势最多 14 条，留足冗余但不必读全表。 */
const READ_BACK_DAYS = 60

export type DailyQuoteRow = {
  id: string
  name: string
  category: QuoteCategory
  unit: string
  /** 今日值（库存速览是吨数） */
  price: number
  /** 昨日值；无有效前值时等于今日（delta 为 0，页面显示「—」由 hasPrev 控制） */
  prev: number
  /** 今日 − 昨日 */
  delta: number
  /** 涨跌幅（%）；库存速览恒 0 */
  pct: number
  /** 近 14 日轨迹（升序）；库存速览为空数组 */
  trend: number[]
  /**
   * 日均消耗（吨/天）= 上月出库 ÷ 30，口径同首页缺货跑道图 stockout-runway.ts。
   * 只有库存速览行有值；报价行恒 null，且没有出库数据时也留 null（不冒充 0）。
   */
  dailyUseT: number | null
  /** 有没有可信的昨日值 */
  hasPrev: boolean
  /** 这一行自己的业务日期（可能落后于全表最新日：某源当天抓失败时） */
  quoteDate: string
  /** 自己日期不是全表最新日 ⇒ 这行是旧价，UI 要压灰并标日期 */
  stale: boolean
  /** 板块排序 + 板块内排序，用于默认行序 */
  order: number
  /** 搜索用小写串 */
  search: string
}

export type DailyQuotes = {
  /** 数据业务日（全表最新一条的日期）；库里没数据时为空串 */
  quoteDate: string
  rows: DailyQuoteRow[]
}

function daysBetween(later: string, earlier: string) {
  const a = Date.parse(`${later}T00:00:00Z`)
  const b = Date.parse(`${earlier}T00:00:00Z`)
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.POSITIVE_INFINITY
  return Math.round((a - b) / 86_400_000)
}

/**
 * 库存速览行：不是行情，是 NC 现存量（吨），来自 lib/inventory-quote.ts。
 *
 * 与报价行的三处差别，写在这里免得上层再判：
 * - prev 无值时 prev=price 且 hasPrev=false（同报价行约定），页面显示「—」；
 * - trend 恒空：库存是存量没有日线，画折线会误导；
 * - stale 恒 false：库存由自家同步每天写，不存在「源停更」这回事，
 *   行情日比它旧时也不该把库存压灰（那是行情旧，不是库存旧）。
 */
function stockQuoteRow(line: InventoryQuoteLine): DailyQuoteRow {
  const hasPrev = line.prevQtyT !== null
  const prev = line.prevQtyT ?? line.qtyT
  const delta = hasPrev ? line.qtyT - prev : 0
  return {
    id: `库存速览|${line.name}`,
    name: line.name,
    category: "库存速览",
    unit: "吨",
    price: line.qtyT,
    prev,
    delta,
    pct: hasPrev && prev > 0 ? (delta / prev) * 100 : 0,
    trend: [],
    // 分母只用上月完整月（同 stockout-runway：本月才过几天，算日均属编数）。
    dailyUseT: line.outPrevMonthT === null ? null : line.outPrevMonthT / 30,
    hasPrev,
    quoteDate: line.snapDate,
    stale: false,
    order: CATEGORY_ORDER.indexOf("库存速览"),
    search: `${line.name} 库存速览`.toLowerCase(),
  }
}

async function loadStockQuoteRows(): Promise<DailyQuoteRow[]> {
  return (await loadInventoryQuoteLines()).map(stockQuoteRow)
}

export async function getDailyQuotes(): Promise<DailyQuotes> {
  const cutoff = new Date(Date.now() - READ_BACK_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10)

  let raw: {
    quoteDate: string
    category: string
    name: string
    price: number
    prevPrice: number
    changePct: number
    unit: string
  }[] = []
  try {
    raw = await prisma.marketQuote.findMany({
      where: { quoteDate: { gte: cutoff } },
      orderBy: [{ quoteDate: "desc" }],
      select: {
        quoteDate: true,
        category: true,
        name: true,
        price: true,
        prevPrice: true,
        changePct: true,
        unit: true,
      },
    })
  } catch {
    // 行情表还没建（首次部署、或同步任务一次都没跑过）：行情当没数据，
    // 但库存是本地表，照常给 —— 行情挂了不该把库存一起藏起来。
    const stock = await loadStockQuoteRows()
    return { quoteDate: stock[0]?.quoteDate ?? "", rows: stock }
  }
  if (!raw.length) {
    const stock = await loadStockQuoteRows()
    return { quoteDate: stock[0]?.quoteDate ?? "", rows: stock }
  }

  // 按品种归拢，日期降序
  const grouped = new Map<string, typeof raw>()
  for (const row of raw) {
    const key = `${row.category}|${row.name}`
    const list = grouped.get(key)
    if (list) list.push(row)
    else grouped.set(key, [row])
  }

  const quoteDate = raw.reduce((max, row) => (row.quoteDate > max ? row.quoteDate : max), "")

  const rows: DailyQuoteRow[] = []
  for (const [key, list] of grouped) {
    list.sort((a, b) => (a.quoteDate < b.quoteDate ? 1 : -1))
    const latest = list[0]
    const previous = list[1]
    const category = latest.category as QuoteCategory
    const canUsePrev =
      Boolean(previous) && daysBetween(latest.quoteDate, previous.quoteDate) <= STALE_DAYS
    // 库里还没有前一天（首日同步）时，回落到抓取时记下的 prevPrice：
    // 长江有色页面自带涨跌额，能反推昨收；钢之家没有，prevPrice 为 0 就如实留空。
    // prevPrice > 0 才说明抓取时拿到了涨跌（长江有色页面自带）；
    // 等于今日价也正常 —— 那是「当日涨跌 0」，页面要显示「持平』而不是「—」。
    // 钢之家没有涨跌字段，落库时 prevPrice = 0，就如实留空。
    const fallbackPrev = !canUsePrev && latest.prevPrice > 0 ? latest.prevPrice : null
    const hasPrev = canUsePrev || fallbackPrev !== null
    const prev = canUsePrev ? (previous?.price ?? latest.price) : (fallbackPrev ?? latest.price)
    const delta = latest.price - prev
    const trend = list
      .slice(0, 14)
      .map((row) => row.price)
      .reverse()

    rows.push({
      id: key,
      name: latest.name,
      category,
      unit: latest.unit,
      price: latest.price,
      prev,
      delta: hasPrev ? delta : 0,
      // 涨跌幅一律由「今日 / 昨日」现算，保证与上面那行的涨跌额自洽。
      // ⛔ 不能直接用上游 change_pct：东财当日盘中常给 0（焦炭 12-03 就是），
      //    会出现「−10 元」配「0.00%」的矛盾。
      pct: hasPrev && prev > 0 ? ((latest.price - prev) / prev) * 100 : 0,
      // 库存速览是吨数，没有日线价格，不给它画趋势
      trend: category === "库存速览" ? [] : trend,
      dailyUseT: null,
      hasPrev,
      quoteDate: latest.quoteDate,
      // 用全表最新日做基准（= 页头显示的那个日期），不一致就是这一源当天没抓到。
      stale: latest.quoteDate !== quoteDate,
      order: CATEGORY_ORDER.indexOf(category),
      search: `${latest.name} ${category}`.toLowerCase(),
    })
  }

  // 库存速览：与报价同表同序，上层（卡片/表格/图）不用为它写分支。
  rows.push(...(await loadStockQuoteRows()))

  rows.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order
    const rankA = NAME_ORDER[a.name] ?? 99
    const rankB = NAME_ORDER[b.name] ?? 99
    if (rankA !== rankB) return rankA - rankB
    return a.name.localeCompare(b.name, "zh")
  })
  return { quoteDate, rows: rows.map((row, index) => ({ ...row, order: index })) }
}
