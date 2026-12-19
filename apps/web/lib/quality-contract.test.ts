import { describe, expect, it } from "vitest"

import {
  EMPTY_QUALITY_PAYLOAD,
  toBatchRow,
  toBreakdown,
  toMonths,
  toQualityPayload,
  type QualityBatchListRaw,
  type QualityMonthlyRaw,
  type QualityPeriodRaw,
} from "./quality-contract"

const monthly: QualityMonthlyRaw = {
  // 老接口没有 ok / months：数据在 kpi / trend。
  scope: { monthsCovered: ["2025-12", "2026-01", "2026-11"] },
  kpi: {
    scopeLabel: "2026 全年",
    samples: 13927,
    batches: 2401,
    passBatches: 2214,
    failBatches: 187,
    unknownBatches: 0,
    rate: 92.2,
  },
  trend: [
    ...Array.from({ length: 13 }, (_, index) => ({
      ym: `2025-${String(index + 1).padStart(2, "0")}`,
      batches: 10,
      pass: 9,
      fail: 1,
      rate: 90,
    })),
    { ym: "2026-01", batches: 40, pass: 38, fail: 2, rate: 95 },
    { ym: "2026-11", batches: 60, pass: 55, fail: 5, rate: 91.7 },
  ],
  lastImported: "2026-11-27",
}

const batchList: QualityBatchListRaw = {
  ok: true,
  total: 2401,
  page: 1,
  pageSize: 20,
  rows: [
    {
      entrust_no: "A68009",
      material: "75硅铁(药)",
      origin: "峨眉",
      test_date: "2026-11-27",
      sample_count: 1,
      verdict: "不合格",
      state: "judged",
      fail_items: "",
    },
    {
      entrust_no: "A68010",
      material: "盘条H08A",
      origin: "山西",
      test_date: "2026-11-26",
      sample_count: 3,
      verdict: "合格",
      state: "judged",
      fail_items: "",
    },
  ],
}

const period: QualityPeriodRaw = {
  cats: [
    {
      cat: "碳钢盘条",
      pass: 816,
      fail: 56,
      materials: [
        {
          origins: [
            {
              reasons: [
                { item: "As", batches: 33 },
                { item: "C", batches: 13 },
              ],
            },
          ],
        },
      ],
    },
    {
      cat: "不锈钢丝",
      pass: 463,
      fail: 14,
      materials: [{ origins: [{ reasons: [{ item: "P", batches: 13 }] }] }],
    },
    {
      cat: "铁合金",
      pass: 275,
      fail: 36,
      materials: [{ origins: [{ reasons: [{ item: "Si", batches: 12 }] }] }],
    },
    {
      cat: "矿石",
      pass: 270,
      fail: 39,
      materials: [{ origins: [{ reasons: [{ item: "S", batches: 11 }] }] }],
    },
  ],
}

describe("质量分析数据契约", () => {
  it("趋势只取数据里最新年份的最后 12 个月", () => {
    expect(toMonths(monthly.trend, "2026")).toEqual([
      { key: "2026-01", batches: 40, pass: 38, fail: 2, rate: 95 },
      { key: "2026-11", batches: 60, pass: 55, fail: 5, rate: 91.7 },
    ])
    expect(toMonths(monthly.trend, "2025")).toHaveLength(12)
  })

  it("KPI 与明细总数按红线核对，不匹配要显式标出", () => {
    const payload = toQualityPayload({
      monthly,
      batchList,
      period,
      source: "http://127.0.0.1:3000",
    })
    expect(payload.redline).toEqual({
      monthly: 2401,
      batchList: 2401,
      matched: true,
    })
    expect(payload.kpi).toMatchObject({
      batches: 2401,
      pass: 2214,
      fail: 187,
      rate: 92.2,
    })
    expect(payload.batches).toHaveLength(2)
    expect(payload.batches[0]).toMatchObject({
      entrust_no: "A68009",
      material: "75硅铁(药)",
      verdict: "不合格",
      state: "judged",
    })

    const broken = toQualityPayload({
      monthly,
      batchList: { ...batchList, total: 2374 },
      period,
      source: null,
    })
    expect(broken.redline.matched).toBe(false)
    expect(broken.redline.batchList).toBe(2374)
  })

  it("构成取真实品类/原因，缺项显示「—」而不是假原因", () => {
    const breakdown = toBreakdown(period)
    expect(breakdown.inflows.map((line) => line.label)).toEqual([
      "碳钢盘条",
      "不锈钢丝",
      "铁合金",
    ])
    expect(breakdown.outflows.slice(0, 3).map((line) => line.label)).toEqual([
      "As",
      "C",
      "P",
    ])
    expect(toBreakdown({ cats: [] })).toEqual({
      inflows: [
        { key: "empty-0", label: "—", amount: 0 },
        { key: "empty-1", label: "—", amount: 0 },
        { key: "empty-2", label: "—", amount: 0 },
      ],
      outflows: [
        { key: "empty-0", label: "—", amount: 0 },
        { key: "empty-1", label: "—", amount: 0 },
        { key: "empty-2", label: "—", amount: 0 },
      ],
    })
  })

  it("未知判定归一为未判定，空契约默认不可用", () => {
    expect(
      toBatchRow({
        ...batchList.rows![0],
        verdict: "让步接收",
        state: "other",
      })
    ).toMatchObject({ verdict: "未判定", state: "judged" })
    expect(EMPTY_QUALITY_PAYLOAD.available).toBe(false)
    expect(EMPTY_QUALITY_PAYLOAD.batches).toEqual([])
  })
})
