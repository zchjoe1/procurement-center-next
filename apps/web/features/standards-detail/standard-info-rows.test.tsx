import type { ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { StandardDetail } from "./data"
import { infoValueText } from "./info-grid-model"
import {
  buildExtraRows,
  buildOverviewRows,
  buildSourceRows,
  gradeLabelOf,
  summarizeGradeLabel,
} from "./standard-info-rows"

const detail = (patch: Partial<StandardDetail> = {}): StandardDetail => ({
  id: 1,
  standardNo: "Q/DGS B 206-2025",
  materialName: "合成云母",
  grade: "",
  category: "焊条",
  subcategory: "矿石",
  status: "active",
  replaces: "Q/DGS B 206-2012",
  effectiveDate: "2026-01-01",
  updatedAt: "2026-11-10",
  scope: "",
  remark: "",
  mechanical: "",
  tolerance: "呈银白色鳞片状晶体",
  dimension: "",
  otherIndicators: "",
  docId: null,
  docPage: 0,
  fileName: "",
  filePath: "",
  fileMissing: false,
  chem: {
    title: "化学成分",
    note: "",
    columns: ["SiO2"],
    rows: [{ grade: "合成云母", values: ["38.0-43.0"] }],
  },
  chemTables: [
    {
      title: "化学成分",
      note: "",
      columns: ["SiO2"],
      rows: [{ grade: "合成云母", values: ["38.0-43.0"] }],
    },
  ],
  particle: { title: "粒度要求", note: "", columns: [], rows: [] },
  ...patch,
})

describe("标准详情三类信息表行构造", () => {
  it("概览：牌号取成分表、标准号用等宽 ReactNode、空日期回退未登记", () => {
    const d = detail({ effectiveDate: "", updatedAt: "" })
    expect(gradeLabelOf(d)).toBe("合成云母")
    const rows = buildOverviewRows(d, gradeLabelOf(d))
    expect(rows.map((row) => row.label)).toEqual([
      "标准编号",
      "材料名称",
      "品类 / 子类",
      "牌号",
      "替代标准",
      "生效日期",
      "更新日期",
    ])
    expect(renderToStaticMarkup(rows[0].value as ReactElement)).toContain(
      "font-mono"
    )
    expect(infoValueText(rows[0].value)).toBe("Q/DGS B 206-2025")
    expect(infoValueText(rows[4].value)).toBe("Q/DGS B 206-2012")
    expect(rows[5].value).toBe("未登记")
    expect(rows[6].value).toBe("未登记")
    expect(buildOverviewRows(detail({ replaces: "" }))[4].value).toBe("无")
  })

  it("牌号超过 6 个时概览行摘要展示，title 保留全量", () => {
    const grades = Array.from({ length: 12 }, (_, i) => `H0${i + 1}`)
    const d = detail({
      chem: {
        title: "化学成分",
        note: "",
        columns: ["C"],
        rows: grades.map((grade) => ({ grade, values: ["0.10"] })),
      },
    })
    const label = gradeLabelOf(d)
    expect(summarizeGradeLabel(label)).toBe("H01、H02、H03、H04、H05、H06 等 12 个")
    expect(summarizeGradeLabel("合成云母")).toBe("合成云母")
    const row = buildOverviewRows(d)[3]
    expect(infoValueText(row.value)).toBe("H01、H02、H03、H04、H05、H06 等 12 个")
    expect(renderToStaticMarkup(row.value as ReactElement)).toContain(
      `title="${label}"`
    )
  })

  it("原件与版本：归档状态、文档编号、替代版本箭头", () => {
    const missing = buildSourceRows(
      detail({ fileName: "a.pdf", fileMissing: true, docId: 6 })
    )
    expect(missing.map((row) => row.label)).toEqual([
      "原件文件",
      "原件状态",
      "文档编号",
      "版本",
    ])
    expect(missing[0].value).toBe("a.pdf")
    expect(missing[1].value).toBe("文件缺失")
    expect(missing[2].value).toBe("6")
    expect(missing[3].value).toBe("Q/DGS B 206-2025 → 替代 Q/DGS B 206-2012")

    const archived = buildSourceRows(detail({ fileMissing: false, docId: 6 }))
    expect(archived[1].value).toBe("已归档")
    const none = buildSourceRows(
      detail({ fileName: "", fileMissing: false, docId: null, replaces: "" })
    )
    expect(none[0].value).toBe("未登记")
    expect(none[1].value).toBe("未归档")
    expect(none[2].value).toBe("—")
    expect(none[3].value).toBe("Q/DGS B 206-2025")
  })

  it("机械性能/公差：空值回退无此项要求，其他指标保留多行 ReactNode", () => {
    const empty = buildExtraRows(detail())
    expect(empty.map((row) => row.label)).toEqual([
      "机械性能",
      "公差",
      "尺寸",
      "其他指标",
    ])
    expect(empty[0].value).toBe("无此项要求")
    expect(empty[1].value).toBe("呈银白色鳞片状晶体")
    expect(empty[2].value).toBe("无此项要求")
    expect(empty[3].value).toBe("无此项要求")

    const parsed = buildExtraRows(
      detail({
        otherIndicators:
          '[{"name":"吸附水","cond":"≤0.10%"},{"name":"失重","cond":"≤0.15%"}]',
      })
    )
    expect(infoValueText(parsed[3].value).replace(/\s+/g, "")).toBe(
      "吸附水：≤0.10%失重：≤0.15%"
    )

    const raw = buildExtraRows(detail({ otherIndicators: "原始文本指标" }))
    expect(raw[3].value).toBe("原始文本指标")
  })
})
