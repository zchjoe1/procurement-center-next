import type { QualitySummaryPayload } from "./quality-types"

/**
 * 本月亮点的假数据（老板 2026-11-28 指示「暂时只喂假数据」）。
 *
 * 形状与未来真接口一致，数字取自生产 /api/quality/dashboard 的一次快照，
 * 这样接真接口时只需把数据源换掉，JSX 与布局一行都不用动。
 */
export const QUALITY_SUMMARY_STUB: QualitySummaryPayload = {
  period: "2026-11",
  prevPeriod: "2026-10",
  rate: 94.5,
  prevRate: 94.8,
  diff: -0.3,
  pass: 207,
  fail: 12,
  batches: 219,
  mom: 1.2,
  momPartial: true,
  categories: [
    { name: "不锈钢丝", batches: 8883, rate: 93.4 },
    { name: "碳钢盘条", batches: 8763, rate: 97.9 },
    { name: "矿石", batches: 5252, rate: 83 },
    { name: "铁合金", batches: 4701, rate: 84.1 },
  ],
  categoryTotalBatches: 33651,
  lowest: { name: "工序产品", batches: 3, rate: 33.3 },
  failBatches: [
    { no: "YA67016", material: "天然金红石(药)", failItems: "V2O5" },
    { no: "YA68028", material: "氟化钠(药)", failItems: "粒度" },
    { no: "A68236", material: "钾钠水玻璃(2.6M)", failItems: "K2O" },
    { no: "A66219", material: "雾化镍粉", failItems: "Ni" },
    { no: "A68230", material: "硅钛酸钾", failItems: "" },
    { no: "A68221", material: "氧化锆", failItems: "粒度" },
  ],
  fetchedAt: "2026-11-28T11:40:00.000Z",
}
