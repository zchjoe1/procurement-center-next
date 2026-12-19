/**
 * 库存页四卡的假数据（老板 2026-11-28 指示「一样的喂假数据」）。
 *
 * 只喂数字，不改 KpiTiles/Card/Bars 的版型、色调、图形。数字取老版库存
 * 业务口径的量级，形状对齐未来真接口；接真数据时换数据源即可。
 */
export interface InventoryTileStub {
  /** 主读数（已带单位，如 "9,263 吨"）。 */
  value: string
  /** 主读数下的副行。 */
  delta: { lead: string; rest: string }
  /** 迷你柱图：10 周序列，图形本身保留。 */
  bars: number[]
  /** 进度条比例，0–1。 */
  meter: number
  /** 进度条下的脚注。 */
  caption: { lead: string; rest: string }
  /** 柱图 hover 提示；无则不给 title。 */
  chartTitle?: string
}

export interface InventoryTilesStub {
  stock: InventoryTileStub
  replenish: InventoryTileStub
  incoming: InventoryTileStub
  shipped: InventoryTileStub
}

export const INVENTORY_TILES_STUB: InventoryTilesStub = {
  // 现存量：原材料现存 9,263 吨，较昨日持平。
  stock: {
    value: "9,263 吨",
    delta: { lead: "持平", rest: "较昨日" },
    bars: [12, 14, 11, 16, 13, 15, 12, 14, 13, 14],
    meter: 0.82,
    caption: { lead: "82%", rest: "达安全库存" },
    chartTitle: "近 10 周现存量（示例）",
  },
  // 需补货：22 项缺货 + 66 项不足，合计 88 项，缺口 1,191.7 吨。
  replenish: {
    value: "88 项",
    delta: { lead: "22 项缺货", rest: "· 66 项不足" },
    bars: [8, 9, 10, 8, 12, 11, 13, 12, 14, 13],
    meter: 0.18,
    caption: { lead: "1,191.7 吨", rest: "缺口合计" },
    chartTitle: "近 10 周补货需求（示例）",
  },
  // 到货待检：老版无对应业务，文案保持原样，只把数字换成量级合理的假数据。
  incoming: {
    value: "186 吨",
    delta: { lead: "17", rest: "批在途" },
    bars: [10, 12, 9, 14, 11, 13, 10, 15, 12, 14],
    meter: 0.17,
    caption: { lead: "17%", rest: "占预计入库" },
    chartTitle: "近 10 周到货（示例）",
  },
  // 出库数量：老版无对应业务，文案保持原样，只把数字换成量级合理的假数据。
  shipped: {
    value: "5,670 吨",
    delta: { lead: "", rest: "本月" },
    bars: [11, 13, 12, 15, 10, 14, 12, 16, 13, 15],
    meter: 0.61,
    caption: { lead: "61%", rest: "占现存量" },
    chartTitle: "本月出库（示例）",
  },
}
