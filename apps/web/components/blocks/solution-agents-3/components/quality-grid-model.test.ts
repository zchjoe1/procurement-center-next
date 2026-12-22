import { describe, expect, it } from "vitest"

import type { QualityDetail } from "@/lib/quality-data"

import { toSampleGroups } from "./data"
import {
  batchInfoCells,
  filterSampleGroups,
  MATRIX_ITEM_WIDTH,
  MATRIX_SAMPLE_WIDTH,
  matrixGridMinWidth,
  matrixToolbarState,
  qualityMatrixHeaders,
} from "./quality-grid-model"

const DETAIL: QualityDetail = {
  entrustNo: "A63472",
  sampleName: "盘条H08A",
  origin: "申源",
  spec: "6.5",
  testDate: "2026-12-20",
  status: "已完成",
  verdict: "不合格",
  remark: "复检",
  sampleIds: ["A63472-1", "A63472-2"],
  items: [
    {
      name: "C ",
      standard: "0.07~0.14",
      results: [
        { value: "0.10", pass: true },
        { value: "0.20", pass: false },
      ],
    },
    {
      name: "Si",
      standard: "",
      results: [
        { value: "0.20", pass: true },
        { value: "0.30", pass: true },
      ],
    },
  ],
}

describe("质量明细矩阵模型", () => {
  it("批次信息固定五列字段，空值回退破折号", () => {
    expect(batchInfoCells(DETAIL)).toEqual([
      { key: "entrustNo", label: "委托编号", value: "A63472" },
      { key: "sampleName", label: "样品名称", value: "盘条H08A" },
      { key: "spec", label: "规格", value: "6.5" },
      { key: "origin", label: "产地", value: "申源" },
      { key: "testDate", label: "检验日期", value: "2026-12-20" },
    ])
    expect(
      batchInfoCells({
        ...DETAIL,
        spec: "",
        origin: "",
        testDate: "",
      }).map((cell) => cell.value)
    ).toEqual(["A63472", "盘条H08A", "—", "—", "—"])
  })

  it("矩阵列头沿用检测项名与标准值，空标准显示破折号", () => {
    const headers = qualityMatrixHeaders(DETAIL)
    expect(headers).toEqual([
      { key: "item-0", index: 0, name: "C", standard: "0.07~0.14" },
      { key: "item-1", index: 1, name: "Si", standard: "—" },
    ])
    expect(matrixGridMinWidth(headers)).toBe(
      MATRIX_SAMPLE_WIDTH + 2 * MATRIX_ITEM_WIDTH
    )
  })

  it("筛选保留原规则：样品号包含匹配 + 只看超标", () => {
    const samples = toSampleGroups(DETAIL)
    expect(samples.map((sample) => sample.status)).toEqual([
      "completed",
      "failed",
    ])
    expect(filterSampleGroups(samples, "", false)).toHaveLength(2)
    expect(
      filterSampleGroups(samples, "a63472-2", false).map((s) => s.title)
    ).toEqual(["A63472-2"])
    expect(filterSampleGroups(samples, "", true).map((s) => s.title)).toEqual([
      "A63472-2",
    ])
    expect(filterSampleGroups(samples, "不存在", false)).toEqual([])
  })

  it("工具条在有超标或样品达到 10 个时出现", () => {
    expect(matrixToolbarState(toSampleGroups(DETAIL))).toEqual({
      failedCount: 1,
      showToolbar: true,
    })
    const clean = {
      ...DETAIL,
      verdict: "合格",
      sampleIds: ["A1", "A2"],
      items: [],
    }
    expect(matrixToolbarState(toSampleGroups(clean))).toEqual({
      failedCount: 0,
      showToolbar: false,
    })
    const many = {
      ...clean,
      sampleIds: Array.from({ length: 10 }, (_, i) => `S-${i}`),
    }
    expect(matrixToolbarState(toSampleGroups(many))).toEqual({
      failedCount: 0,
      showToolbar: true,
    })
  })
})
