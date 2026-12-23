import type { InventorySummary } from "./inventory-data"
import type { InventoryTileStub, InventoryTilesStub } from "./kpi-stub"
import { INVENTORY_TILES_STUB } from "./kpi-stub"

/**
 * 四卡真数据：只换数字与脚注，版型/图形/色调沿用 kpi-stub 的结构。
 * 老接口没有的字段（到货待检）留空，不编数字。
 */
const fmt = (n: number) =>
  new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(n)

/** 没有历史序列的卡共用 10 根空柱槽位：位置/宽度/圆角都在，画成最低高度的极淡柱。 */
export const EMPTY_BARS: number[] = Array(10).fill(0)

export function summaryToTiles(summary: InventorySummary): InventoryTilesStub {
  const base = INVENTORY_TILES_STUB
  const cover = summary.safetyQty > 0 ? summary.stockQty / summary.safetyQty : 0
  // 较昨日：复用首页 inventoryDayTotal 快照（含留货口径）。0 表示无快照/持平。
  const stockDeltaLead =
    summary.stockDelta !== 0
      ? `${summary.stockDelta > 0 ? "+" : "-"}${fmt(Math.abs(summary.stockDelta))} 吨`
      : // 没有快照（含分类筛选后的无快照口径）不拿「持平」冒充真数。
        summary.stockBaseDate === null
        ? "—"
        : "持平"

  const stock: InventoryTileStub = {
    ...base.stock,
    value: `${fmt(summary.stockQty)} 吨`,
    delta: { lead: stockDeltaLead, rest: "较昨日" },
    meter: Math.min(1, cover),
    caption: { lead: `${Math.round(cover * 100)}%`, rest: "达安全库存" },
    // 真快照只画真柱，剩余槽位补空柱凑满 10 根，宽度稳定不跳。
    bars: [...summary.stockTrend, ...EMPTY_BARS].slice(0, 10),
    chartTitle: summary.stockTrendBase
      ? `现存趋势（${summary.stockTrendBase} 起每日快照）`
      : "现存量（真实库存快照）",
  }

  const replenishCount = summary.outCount + summary.lowCount
  const replenish: InventoryTileStub = {
    ...base.replenish,
    value: `${fmt(replenishCount)} 项`,
    delta: {
      lead: `${fmt(summary.outCount)} 项缺货`,
      rest: `· ${fmt(summary.lowCount)} 项不足`,
    },
    meter: summary.total ? Math.min(1, replenishCount / summary.total) : 0,
    caption: { lead: `${fmt(summary.gapTotal)} 吨`, rest: "缺口合计" },
    // 需补货项数没有历史序列表，留 10 根空柱占位（不画假数据）。
    bars: EMPTY_BARS,
    chartTitle: "补货需求（真实库存快照）",
  }

  // 到货待检：桥 /rawmat-arrival 已提供真数据，summary.pendingQty = 各物料所有
  // 有效批号待检量之和。用户只要总量，不再显示「—」占位或批次数。
  const hasPending = summary.pendingQty > 0
  const incoming: InventoryTileStub = {
    ...base.incoming,
    value: hasPending ? `${fmt(summary.pendingQty)} 吨` : "—",
    // 顶部卡只给总量，副行留空（不编「批在途」「占预计入库」假数）。
    delta: { lead: "", rest: "" },
    meter: 0,
    caption: { lead: "", rest: "" },
    bars: EMPTY_BARS,
    chartTitle: undefined,
  }

  // 出库：原材料由 NC 桥 /outbound 按月回填（2026-12-01）。0 = 没有数据，
  // 按老板「没有数据的先空置」，不拿 0 冒充真数。上月数只作对比脚注。
  const hasOut = summary.outQty > 0
  const hasPrev = summary.outPrevMonth > 0
  const shipped: InventoryTileStub = {
    ...base.shipped,
    value: hasOut ? `${fmt(summary.outQty)} 吨` : "—",
    delta: {
      lead: "",
      rest: hasOut
        ? hasPrev
          ? `本月 · 上月 ${fmt(summary.outPrevMonth)} 吨`
          : "本月"
        : "",
    },
    meter: hasOut && summary.stockQty > 0 ? Math.min(1, summary.outQty / summary.stockQty) : 0,
    caption: {
      lead: hasOut && summary.stockQty > 0 ? `${Math.round((summary.outQty / summary.stockQty) * 100)}%` : "—",
      rest: "占现存量",
    },
    // 出库量没有历史序列表，留 10 根空柱占位（本月读数有也不画假柱）。
    bars: EMPTY_BARS,
    chartTitle: hasOut ? "本月出库（真实库存快照）" : undefined,
  }

  return { stock, replenish, incoming, shipped }
}

/**
 * 产品库存页第三卡：安全库存合计（summary.safetyQty 是真数）。
 * 没有历史序列，柱图留 10 根空柱占位；没有汇总数据（demo 降级）时读数留「—」，
 * 不拿假数据补位。原材料页不用这张卡，仍是到货待检。
 */
export function safetyTileFromSummary(
  summary: InventorySummary | null | undefined
): InventoryTileStub {
  const safetyQty = summary?.safetyQty ?? 0
  const stockQty = summary?.stockQty ?? 0
  const hasSafety = safetyQty > 0
  const hasStock = stockQty > 0
  return {
    value: hasSafety ? `${fmt(safetyQty)} 吨` : "—",
    delta: { lead: "", rest: "安全库存合计" },
    bars: EMPTY_BARS,
    meter: hasSafety && hasStock ? Math.min(1, safetyQty / stockQty) : 0,
    caption: {
      lead:
        hasSafety && hasStock
          ? `${Math.round((safetyQty / stockQty) * 100)}%`
          : "—",
      rest: "占现存量",
    },
    chartTitle: undefined,
  }
}
