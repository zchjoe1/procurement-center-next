import { describe, expect, it } from "vitest"

import type { QualityDetail } from "@/lib/quality-data"

import { summarizeMatrix, verdictBadge } from "./data"

const pendingDetail: QualityDetail = {
  entrustNo: "A63472",
  sampleName: "不锈钢丝H1Cr26Ni21",
  origin: "申源",
  spec: "4.0",
  testDate: "2026-12-03",
  status: "检测中",
  verdict: "检测中",
  remark: "",
  sampleIds: ["A63472-1", "A63472-2"],
  items: [
    {
      name: "C",
      standard: "0.07~0.14",
      results: [
        { value: "", pass: null },
        { value: "", pass: null },
      ],
    },
  ],
}

describe("检测明细汇总", () => {
  it("无实测值的样品算 pending，不算合格", () => {
    const summary = summarizeMatrix(pendingDetail)
    expect(summary.samples).toBe(2)
    expect(summary.pendingSamples).toBe(2)
    expect(summary.passSamples).toBe(0)
    expect(summary.failedSamples).toBe(0)
    expect(summary.measured).toBe(0)
    expect(summary.passCells).toBe(0)
    expect(summary.undecidedCells).toBe(0)
  })

  it("已出值但没有标准/未判定，不能算 pass", () => {
    const summary = summarizeMatrix({
      ...pendingDetail,
      sampleIds: ["A63462-1"],
      items: [
        {
          name: "B",
          standard: "",
          results: [{ value: "<0.0003", pass: null }],
        },
      ],
    })
    expect(summary.measured).toBe(1)
    expect(summary.passCells).toBe(0)
    expect(summary.undecidedCells).toBe(1)
  })
})

describe("verdictBadge", () => {
  it("LIMS 已批准不被兜底成检测中", () => {
    expect(verdictBadge("已批准")).toEqual({
      label: "已批准",
      variant: "success-light",
    })
    expect(verdictBadge("检测中")).toEqual({
      label: "检测中",
      variant: "info-light",
    })
  })
})
