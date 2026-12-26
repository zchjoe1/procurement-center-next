import type { QualitySummaryPayload } from "./quality-types"

/**
 * 本月亮点的假数据（老板 2026-11-28 指示「暂时只喂假数据」）。
 *
 * 形状与真接口一致，数字取自 2026-12 真库快照（与 getHomeQualitySummary
 * 的当月口径一致：品类与最低品类同主指标同月，不再混全库累计）。
 */
export const QUALITY_SUMMARY_STUB: QualitySummaryPayload = {
  period: "2026-12",
  prevPeriod: "2026-11",
  rate: 94.6,
  prevRate: 94.8,
  diff: -0.2,
  pass: 212,
  fail: 12,
  batches: 224,
  mom: 1.2,
  momPartial: true,
  categories: [
    { name: "碳钢盘条", batches: 80, rate: 100 },
    { name: "不锈钢丝", batches: 32, rate: 100 },
    { name: "矿石粉", batches: 29, rate: 96.6 },
    { name: "铁合金粉", batches: 28, rate: 89.3 },
  ],
  categoryTotalBatches: 224,
  lowest: { name: "化工粉料", batches: 27, rate: 77.8 },
  failBatches: [
    { no: "A67373", material: "萤石", failItems: "失重（100）°C ×（1）h" },
    { no: "A68251", material: "钾水玻璃", failItems: "" },
    { no: "YA66200", material: "钼铁(药B)", failItems: "粒度" },
    { no: "YA66084", material: "钼铁(药B)", failItems: "C" },
    {
      no: "A68239",
      material: "冰晶粉",
      failItems: "烧减量550±5℃×0.5h；Fe2O3；CaO",
    },
    { no: "A68228", material: "钛白粉", failItems: "P" },
  ],
  fetchedAt: "2026-12-26T08:20:00.000Z",
}
