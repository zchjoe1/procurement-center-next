import { describe, expect, it } from "vitest"

import {
  EMPTY_QUALITY_PAYLOAD,
  type QualityPayload,
} from "@/lib/quality-contract"

import { buildQualityBook } from "./data"

const payload: QualityPayload = {
  ...EMPTY_QUALITY_PAYLOAD,
  available: true,
  year: "2026",
  batchTotal: 2,
  batches: [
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

describe("质量分析明细表的真实数据", () => {
  it("真实行不带演示达成率环", () => {
    const book = buildQualityBook(payload.batches)
    const line = book.expenses[0]
    expect(line.detail?.status).toBe("不合格")
    expect(line.values["2026-11"]).toBeUndefined()
  })

  it("LIMS 已批准批在在检队列显示「已批准」，不进已判定口径", () => {
    const approvedPayload: QualityPayload = {
      ...payload,
      batchTotal: 1,
      batches: [
        {
          entrust_no: "A66217",
          material: "钒铁",
          origin: "锦州特冶",
          test_date: "2026-12-14",
          sample_count: 3,
          verdict: "未判定",
          state: "testing",
          fail_items: "",
          limsStatus: "已批准",
        },
      ],
    }
    const book = buildQualityBook(approvedPayload.batches)
    expect(book.funding).toHaveLength(1)
    expect(book.funding[0].detail?.status).toBe("已批准")
    expect(book.income).toHaveLength(0)
    expect(book.expenses).toHaveLength(0)
  })
})