import { renderToStaticMarkup } from "react-dom/server"
import type { ReactElement } from "react"
import { describe, expect, it } from "vitest"

import type { MaterialStandard, QualityDetail } from "@/lib/quality-data"

import { infoValueText } from "@/features/standards-detail/info-grid-model"
import { qualityFactRows, qualityStandardRows } from "./quality-info-rows"

const detail: QualityDetail = {
  entrustNo: "A63472",
  sampleName: "盘条H08A",
  origin: "申源",
  spec: "6.5",
  testDate: "2026-12-20",
  status: "已完成",
  verdict: "合格",
  remark: "复检结果正常",
  sampleIds: ["A1", "A2"],
  items: [
    {
      name: "C",
      standard: "0.07~0.14",
      results: [{ value: "0.10", pass: true }],
    },
    { name: "Si", standard: "", results: [{ value: "0.20", pass: true }] },
  ],
}

const standard: MaterialStandard = {
  standardNo: "Q/DGS B 206-2025",
  materialName: "合成云母",
}

describe("质量明细右栏信息行", () => {
  it("检测信息四行保留图标/值/备注与空值回退", () => {
    const rows = qualityFactRows(detail)
    expect(rows.map((row) => row.label)).toEqual([
      "样品总数",
      "检测项数",
      "LIMS 状态",
      "检测备注",
    ])
    expect(infoValueText(rows[0].value)).toBe("2 个")
    expect(infoValueText(rows[1].value)).toBe("2 项")
    expect(infoValueText(rows[2].value)).toBe("已完成")
    expect(infoValueText(rows[3].value)).toBe("复检结果正常")
    expect(renderToStaticMarkup(rows[0].value as ReactElement)).toContain("svg")

    const empty = qualityFactRows({
      ...detail,
      status: "",
      remark: "",
      sampleIds: [],
      items: [],
    })
    expect(empty.map((row) => infoValueText(row.value))).toEqual([
      "—",
      "—",
      "—",
      "—",
    ])
  })

  it("参照标准有匹配才出行，空标准返回空行交给页面空态", () => {
    expect(qualityStandardRows(null)).toEqual([])
    const rows = qualityStandardRows(standard)
    expect(rows.map((row) => row.label)).toEqual(["标准编号", "材料名称"])
    expect(infoValueText(rows[0].value)).toBe("Q/DGS B 206-2025")
    expect(infoValueText(rows[1].value)).toBe("合成云母")
    expect(renderToStaticMarkup(rows[0].value as ReactElement)).toContain("svg")
  })
})
