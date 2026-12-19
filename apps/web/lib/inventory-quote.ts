/**
 * 日报「库存速览」的取数：库存数字来自 NC 现存量（inventory_item），
 * 「昨日」来自单品日快照（inventory_item_day）。
 *
 * 老项目这块是每天手粘文本录入（H08A / H08A(Y) / 在途待检），新栈直接接 NC：
 * - 今日 = inventory_item.qty_kg（现存量-常规，与库存页缺货判定同一口径）；
 * - 昨日 = 同品种最近一条更早的快照（不是「日期减一天」，周末/未同步也能拿到真正前值）；
 *   相隔超过 STALE_DAYS 天不认，跟行情层同一个规矩（停更久了别拿上个月冒充昨天）。
 *
 * ⛔ 单位：库里是 kg，日报是吨。转换只在这一层做，上层不要再除。
 * ⛔ 在途/待检：NC 没有对应字段，不造假行；老项目那行是手录的，暂缺。
 */
import { prisma } from "./db"

/** 日报要显示的品种（老项目手录的两行）。扩品种改这里，表结构不用动。 */
export const DAILY_QUOTE_CODES = [
  { code: "1201004", name: "盘条H08A" },
  { code: "1201005", name: "盘条H08A(Y)" },
] as const

/** 与 MarketQuote 同一条规矩：上一条相隔超过 7 天就不认作「昨日」。 */
const STALE_DAYS = 7

/**
 * 生产镜像没有迁移步骤，新表必须在启动路径幂等补建。
 * 列与 schema.prisma 的 InventoryItemDay 一一对应。
 */
export const INVENTORY_DAY_TABLE_DDL = [
  `CREATE TABLE IF NOT EXISTS inventory_item_day (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL DEFAULT 'raw',
    code TEXT NOT NULL,
    snap_date TEXT NOT NULL,
    qty_kg INTEGER NOT NULL DEFAULT 0,
    qty_total_kg INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS inventory_item_day_kind_code_date_key
   ON inventory_item_day(kind, code, snap_date)`,
  `CREATE INDEX IF NOT EXISTS inventory_item_day_snap_date_idx
   ON inventory_item_day(snap_date)`,
] as const

export async function ensureInventoryDayTable() {
  for (const sql of INVENTORY_DAY_TABLE_DDL) await prisma.$executeRawUnsafe(sql)
}

/** 中国时区的今天（不能用 toISOString，UTC 会跨日）。 */
export function todayInShanghai(now = new Date()) {
  return now.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" })
}

function daysBetween(later: string, earlier: string) {
  const a = Date.parse(`${later}T00:00:00Z`)
  const b = Date.parse(`${earlier}T00:00:00Z`)
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.POSITIVE_INFINITY
  return Math.round((a - b) / 86_400_000)
}

export interface InventoryQuoteLine {
  code: string
  name: string
  /** 今日库存（吨） */
  qtyT: number
  /** 昨日库存（吨）；null = 还没有可信前值 */
  prevQtyT: number | null
  /**
   * 上月出库（吨）；null = 桥没覆盖到，不能算日耗。
   *
   * ⛔ 与首页缺货跑道图 lib/stockout-runway.ts 同一个口径：只用上月完整月，
   *    本月的 outQtyKg 才过几天，拿它算日均属于编数。
   */
  outPrevMonthT: number | null
  /** 今日快照日（YYYY-MM-DD，Asia/Shanghai） */
  snapDate: string
}

/**
 * 库存同步落库后写当日快照。只写日报品种，一天一条，当天重复同步取最新值
 * （库存是流量指标，越新的越准；与日总量「保留首次」的语义不同，别混）。
 */
export async function saveInventoryDaySnapshot(
  items: { code: string; qtyKg: number; qtyTotalKg: number }[],
  now = new Date()
) {
  const snapDate = todayInShanghai(now)
  const wanted = new Set<string>(DAILY_QUOTE_CODES.map((item) => item.code))
  const picked = items.filter((item) => wanted.has(item.code))
  if (!picked.length) return 0

  for (const item of picked) {
    await prisma.inventoryItemDay.upsert({
      where: {
        kind_code_snapDate: { kind: "raw", code: item.code, snapDate },
      },
      create: {
        kind: "raw",
        code: item.code,
        snapDate,
        qtyKg: item.qtyKg,
        qtyTotalKg: item.qtyTotalKg,
      },
      update: { qtyKg: item.qtyKg, qtyTotalKg: item.qtyTotalKg },
    })
  }
  return picked.length
}

/**
 * 读日报库存行。任何一步失败都返回空数组 —— 库存模块不该把整个日报页拖挂。
 */
export async function loadInventoryQuoteLines(now = new Date()): Promise<InventoryQuoteLine[]> {
  const snapDate = todayInShanghai(now)
  try {
    const codes = DAILY_QUOTE_CODES.map((item) => item.code)
    const live = await prisma.inventoryItem.findMany({
      where: { kind: "raw", code: { in: codes } },
      select: { code: true, name: true, qtyKg: true, outPrevMonthKg: true },
    })
    if (!live.length) return []

    const byCode = new Map(live.map((row) => [row.code, row]))
    const lines: InventoryQuoteLine[] = []

    for (const item of DAILY_QUOTE_CODES) {
      const row = byCode.get(item.code)
      if (!row) continue

      // 快照按「该 code 最近一条更早日期」取，不信「日期减一天」。
      const previous = await prisma.inventoryItemDay.findFirst({
        where: { kind: "raw", code: item.code, snapDate: { lt: snapDate } },
        orderBy: { snapDate: "desc" },
        select: { qtyKg: true, snapDate: true },
      })
      const usable =
        previous && daysBetween(snapDate, previous.snapDate) <= STALE_DAYS ? previous : null

      lines.push({
        code: item.code,
        // 名称优先用库里的（NC 改名能跟着变），缺了回落常量。
        name: row.name || item.name,
        qtyT: row.qtyKg / 1000,
        prevQtyT: usable ? usable.qtyKg / 1000 : null,
        // 0 是「桥没覆盖到」的缺省值，不是「真的没消耗」，按缺货图口径留空。
        outPrevMonthT: row.outPrevMonthKg > 0 ? row.outPrevMonthKg / 1000 : null,
        snapDate,
      })
    }
    return lines
  } catch {
    return []
  }
}
