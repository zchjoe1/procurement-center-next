import { prisma } from "./db"
import { cachedHomeQuery, invalidateHomeStockTrend } from "./home-cache"

export { invalidateHomeStockTrend }

/**
 * 首页 chart-36「库存趋势」的真实取数（服务端首屏用）。
 *
 * 数据源：InventoryDayTotal 日快照（含 2026-07-31 起从老项目补的历史），
 * 按 (年月, kind) 取该月最后一次快照的时点吨位——库存是时点值，不累加。
 *
 * ⛔ 覆盖率没有物料级历史底稿：老项目只有品类级 safety_stock，口径与
 *    本中心「物料达标占比」不同，不拿来冒充。这里取当前物料级真值，
 *    作为全期参考线，并在 payload 里标 source 供前端如实标注。
 */
export interface StockTrendPoint {
  /** 年-月，如 2026-08 */
  ym: string
  /** 原材料库存（吨，时点） */
  raw: number
  /** 产品库存（吨，时点） */
  product: number
  /** 该月快照日期，如 2026-08-31 */
  snapDate: string
}

/** 一个真实快照日；⛔ 缺的日期不补、不插值，有几个点画几根柱。 */
export interface StockDailyPoint {
  /** YYYY-MM-DD */
  date: string
  raw: number
  product: number
}

/** 覆盖率历史点。scope=category(老项目历史)/item(本系统每日攒)，⛔ 不混算。 */
export interface CoveragePoint {
  date: string
  /** 0-1 */
  coverage: number
  rated: number
  pass: number
  scope: "category" | "item"
}

export interface HomeStockTrendPayload {
  /** 月度末快照（原视图用）。 */
  points: StockTrendPoint[]
  /** 全量真实快照日（按日期升序）；前端按 7天/30天窗口截取。 */
  daily: StockDailyPoint[]
  /** 覆盖率折线：category 真历史（103 天）+ item 累计（如有）。 */
  coverageHistory: CoveragePoint[]
  /** 当前物料级安全库存覆盖率（0-1）；无设安全库存物料时为 null。 */
  coverageNow: number | null
  coverageScope: number
  bookedThrough: string
  fetchedAt: string
}

/** 按年月取每月最后一次快照的时点库存（吨，带 5 分钟进程内缓存）。 */
export async function getHomeStockTrend(): Promise<HomeStockTrendPayload> {
  return cachedHomeQuery("home-stock-trend", computeHomeStockTrend)
}

async function computeHomeStockTrend(): Promise<HomeStockTrendPayload> {
  const rows = await prisma.inventoryDayTotal.findMany({
    orderBy: [{ snapDate: "asc" }],
    select: { kind: true, snapDate: true, qtyTotalKg: true },
  })

  // 每月最后一条快照：key = `${ym}|${kind}`，后写覆盖前写（rows 已按日期升序）。
  const last = new Map<string, { snapDate: string; tons: number }>()
  for (const row of rows) {
    const ym = row.snapDate.slice(0, 7)
    const key = `${ym}|${row.kind}`
    last.set(key, { snapDate: row.snapDate, tons: row.qtyTotalKg / 1000 })
  }

  const yms = [...new Set(rows.map((row) => row.snapDate.slice(0, 7)))].sort()
  const points: StockTrendPoint[] = yms.map((ym) => {
    const raw = last.get(`${ym}|raw`)
    const product = last.get(`${ym}|product`)
    return {
      ym,
      raw: raw?.tons ?? 0,
      product: product?.tons ?? 0,
      snapDate: raw?.snapDate ?? product?.snapDate ?? `${ym}-01`,
    }
  })

  // 全量真实快照日：按 date 合并 raw/product，⛔ 只在真有快照的日期落点，
  // 缺失日期不插值、不补零——7天窗口只有 4 个点就画 4 根柱。
  const byDate = new Map<string, StockDailyPoint>()
  for (const row of rows) {
    const point =
      byDate.get(row.snapDate) ??
      { date: row.snapDate, raw: 0, product: 0 }
    const tons = row.qtyTotalKg / 1000
    if (row.kind === "raw") point.raw = tons
    else if (row.kind === "product") point.product = tons
    byDate.set(row.snapDate, point)
  }
  const daily = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))

  // 当前物料级覆盖率：qty >= safety 且 safety>0 的物料 / 设了安全库存的物料。
  // ⛔ kind:'raw' 必带：首页其余库存口径都是原材料，把产品算进来会得到
  //    78.2%（含产品）而不是原材料的 68.2%，同页两个覆盖率自相矛盾。
  const materials = await prisma.inventoryItem.findMany({
    where: { kind: "raw" },
    select: { qtyKg: true, safetyKg: true },
  })
  const rated = materials.filter((item) => item.safetyKg > 0)
  const above = rated.filter((item) => item.qtyKg >= item.safetyKg).length
  const coverageNow = rated.length ? above / rated.length : null

  const bookedThrough = rows.length ? rows[rows.length - 1].snapDate : ""

  // 覆盖率历史：优先 item（口径与 KPI 卡一致），但只剩零星几天时不足以成线，
  // 故同时带 category 真历史（103 天），前端按 scope 分线标注，绝不混算。
  const coverageRows = await prisma.coverageSnapshot.findMany({
    orderBy: { snapDate: "asc" },
    select: { snapDate: true, coverage: true, rated: true, pass: true, scope: true },
  })
  const coverageHistory: CoveragePoint[] = coverageRows.map((row) => ({
    date: row.snapDate,
    coverage: row.coverage / 10000,
    rated: row.rated,
    pass: row.pass,
    scope: row.scope === "item" ? "item" : "category",
  }))

  return {
    points,
    daily,
    coverageHistory,
    coverageNow,
    coverageScope: rated.length,
    bookedThrough,
    fetchedAt: new Date().toISOString(),
  }
}

export type HomeStockTrend = Awaited<ReturnType<typeof getHomeStockTrend>>
