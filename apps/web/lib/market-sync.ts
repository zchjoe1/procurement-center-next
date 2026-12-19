/**
 * 行情同步：抓三个源 → 落 market_quote。挂在调度器上（默认 6 小时一轮）。
 *
 * 设计取舍：
 * 1. 三个源用 allSettled 并发，单源失败不影响另外两个 —— 一个站点维护不该让整页空掉；
 * 2. 只要有一行落库就算成功，失败原因写进 message 让 job_state 留痕，不静默；
 * 3. 全量 upsert（东财带 6 个月日 K，约 600 行/轮）：历史行每轮重算，脏数据自愈；
 *    实测单轮 1 秒内，比"只写当天"换来的是上游改数后能自动纠正。
 */
import { prisma } from "./db"
import {
  fetchFuturesQuotes,
  fetchNonferrousQuotes,
  fetchSteelHomeQuotes,
  type QuotePoint,
} from "./market-fetch"

/**
 * 生产镜像没有迁移步骤，新表必须在启动路径幂等补建（同 inventory 那批的规矩）。
 * 列与 schema.prisma 的 MarketQuote 一一对应。
 */
export const MARKET_TABLE_DDL = [
  `CREATE TABLE IF NOT EXISTS market_quote (
    id TEXT PRIMARY KEY NOT NULL,
    quote_date TEXT NOT NULL,
    category TEXT NOT NULL,
    name TEXT NOT NULL,
    code TEXT NOT NULL DEFAULT '',
    spec TEXT NOT NULL DEFAULT '',
    price REAL NOT NULL,
    prev_price REAL NOT NULL DEFAULT 0,
    change_pct REAL NOT NULL DEFAULT 0,
    unit TEXT NOT NULL DEFAULT '元/吨',
    source TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS market_quote_date_cat_name_key
   ON market_quote(quote_date, category, name)`,
  `CREATE INDEX IF NOT EXISTS market_quote_cat_name_date_idx
   ON market_quote(category, name, quote_date)`,
] as const

export async function ensureMarketTable() {
  for (const sql of MARKET_TABLE_DDL) await prisma.$executeRawUnsafe(sql)
}

/** 按 (日期, 板块, 品种) upsert。分批事务，单批 100 条，避免一次挂 600 个 promise。 */
export async function saveQuotes(points: QuotePoint[]): Promise<number> {
  const now = new Date().toISOString()
  let saved = 0
  for (let i = 0; i < points.length; i += 100) {
    const batch = points.slice(i, i + 100)
    await prisma.$transaction(
      batch.map((point) =>
        prisma.marketQuote.upsert({
          where: {
            quoteDate_category_name: {
              quoteDate: point.quoteDate,
              category: point.category,
              name: point.name,
            },
          },
          create: {
            quoteDate: point.quoteDate,
            category: point.category,
            name: point.name,
            code: point.code,
            spec: point.spec,
            price: point.price,
            prevPrice: point.prevPrice,
            changePct: point.changePct,
            unit: point.unit,
            source: point.source,
            updatedAt: now,
          },
          update: {
            code: point.code,
            spec: point.spec,
            price: point.price,
            prevPrice: point.prevPrice,
            changePct: point.changePct,
            unit: point.unit,
            source: point.source,
            updatedAt: now,
          },
        })
      )
    )
    saved += batch.length
  }
  return saved
}

/** 调度器任务：抓三源 → 落库。 */
export async function syncMarketJob(): Promise<{ ok: boolean; message: string }> {
  await ensureMarketTable()

  const sources = [
    { name: "期货(东财)", run: fetchFuturesQuotes },
    { name: "有色(长江)", run: fetchNonferrousQuotes },
    { name: "钢铁(钢之家)", run: fetchSteelHomeQuotes },
  ] as const

  const settled = await Promise.allSettled(sources.map((source) => source.run()))
  const points: QuotePoint[] = []
  const failed: string[] = []

  settled.forEach((result, index) => {
    const label = sources[index].name
    if (result.status === "fulfilled") {
      points.push(...result.value)
    } else {
      const reason = result.reason instanceof Error ? result.reason.message : String(result.reason)
      failed.push(`${label}: ${reason}`)
      console.warn(`[market-sync] ${label} 抓取失败: ${reason}`)
    }
  })

  if (!points.length) {
    return { ok: false, message: `三个源都没取到行情。${failed.join("；")}` }
  }

  const saved = await saveQuotes(points)
  const message = failed.length
    ? `落库 ${saved} 行；部分源失败 —— ${failed.join("；")}`
    : `落库 ${saved} 行`
  return { ok: true, message }
}
