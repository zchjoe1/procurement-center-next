import { prisma } from "./db"
import { cachedHomeQuery, invalidateHomeKpiTrend } from "./home-cache"

export { invalidateHomeKpiTrend }

/**
 * 首页 KPI 卡迷你趋势图的真数据（服务端首屏用）。
 *
 * 只取有两项真历史底稿的卡：
 * - 原材料现存量：InventoryDayTotal 的 raw 日快照（吨，时点值）。
 * - 最新月采购额：purchase_invoice 逐月价税合计（万元）。
 *
 * - 需补货缺口合计 / 接近安全项数：CoverageSnapshot scope=item 每日攒的物料级
 *   真历史（2026-12-01 起）。⛔ 不是老库品类级快照（87.7 吨 vs 物料级 1866 吨，
 *   差 16 倍），口径与首页 KPI 主数字逐字一致。点数不足时前端仍画当前值水平线。
 */
export interface HomeKpiTrendPayload {
  /** 原材料现存量逐日（吨）：真实快照点，缺日期不补。 */
  stockDaily: { date: string; tons: number }[]
  /** 采购额逐月（万元），年月升序。 */
  purchaseMonthly: { ym: string; wan: number }[]
  /** 物料级缺口合计逐日（吨），scope=item 真快照，按日期升序。 */
  gapDaily: { date: string; tons: number }[]
  /** 接近安全（warn 档）项数逐日，scope=item 真快照，按日期升序。 */
  warnDaily: { date: string; count: number }[]
  fetchedAt: string
}

const BASE_FILTER =
  "(COALESCE(src,'') != 'nc' OR COALESCE(nc_status,'') IN ('2','3'))"
const WAN = 100 * 10000

export async function getHomeKpiTrend(): Promise<HomeKpiTrendPayload> {
  return cachedHomeQuery("home-kpi-trend", computeHomeKpiTrend)
}

async function computeHomeKpiTrend(): Promise<HomeKpiTrendPayload> {
  const [stock, purchase, alerts] = await Promise.all([
    prisma.inventoryDayTotal.findMany({
      where: { kind: "raw" },
      orderBy: { snapDate: "asc" },
      select: { snapDate: true, qtyTotalKg: true },
    }),
    prisma.$queryRawUnsafe<{ ym: string; cents: bigint | number }[]>(
      `SELECT ym, SUM(total_amount_cents) AS cents
         FROM purchase_invoice
        WHERE ${BASE_FILTER} AND ym <> ''
        GROUP BY ym ORDER BY ym`
    ),
    prisma.coverageSnapshot.findMany({
      where: { scope: "item" },
      orderBy: { snapDate: "asc" },
      select: { snapDate: true, gapKg: true, warnCount: true },
    }),
  ])

  return {
    stockDaily: stock.map((row) => ({
      date: row.snapDate,
      tons: row.qtyTotalKg / 1000,
    })),
    purchaseMonthly: purchase.map((row) => ({
      ym: row.ym,
      wan: Math.round(Number(row.cents ?? 0) / WAN),
    })),
    gapDaily: alerts.map((row) => ({
      date: row.snapDate,
      tons: Math.round(row.gapKg / 100) / 10, // kg → 吨，保留 1 位
    })),
    warnDaily: alerts.map((row) => ({
      date: row.snapDate,
      count: row.warnCount,
    })),
    fetchedAt: new Date().toISOString(),
  }
}

export type HomeKpiTrend = Awaited<ReturnType<typeof getHomeKpiTrend>>
