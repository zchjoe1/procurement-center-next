import { describe, expect, it } from "vitest"

import type { SpecTable } from "./data"
import {
  hasGradeColumn,
  SPEC_COL_MIN_PX,
  SPEC_GRADE_COL_PX,
  specCellText,
  specGridMinWidth,
  specValueColumns,
  toSpecGridRows,
} from "./spec-grid-model"

const table = (partial: Partial<SpecTable>): SpecTable => ({
  title: "化学成分",
  note: "质量分数 %",
  columns: [],
  rows: [],
  ...partial,
})

describe("标准详情矩阵模型", () => {
  it("有牌号才占牌号列，牌号全空不占列", () => {
    expect(
      hasGradeColumn(
        table({
          rows: [
            { grade: "合成云母", values: ["38.0-43.0"] },
            { grade: "  ", values: ["37.0-42.0"] },
          ],
        })
      )
    ).toBe(true)
    expect(
      hasGradeColumn(table({ rows: [{ grade: "", values: ["65.0-77.0"] }] }))
    ).toBe(false)
    expect(hasGradeColumn(table({ rows: [] }))).toBe(false)
  })

  it("按成分/粒度列顺序生成稳定列与最小宽度", () => {
    const spec = table({ columns: ["SiO2", "MgO", "Al2O3"] })
    expect(specValueColumns(spec)).toEqual([
      { id: "value-0", title: "SiO2", index: 0, width: SPEC_COL_MIN_PX },
      { id: "value-1", title: "MgO", index: 1, width: SPEC_COL_MIN_PX },
      { id: "value-2", title: "Al2O3", index: 2, width: SPEC_COL_MIN_PX },
    ])

    const withGrade = table({
      columns: ["SiO2", "MgO"],
      rows: [{ grade: "合成云母", values: ["38.0-43.0", "24.0-29.0"] }],
    })
    expect(specGridMinWidth(withGrade)).toBe(
      SPEC_GRADE_COL_PX + 2 * SPEC_COL_MIN_PX
    )

    const noGrade = table({
      columns: ["TiO2", "K2O", "SiO2"],
      rows: [{ grade: "", values: ["65.0-77.0", "16.5-21.0", "≤10"] }],
    })
    expect(specGridMinWidth(noGrade)).toBe(3 * SPEC_COL_MIN_PX)
  })

  it("行保留原值、稳定 id，空值渲染为破折号，不修改入参", () => {
    const rows = [
      { grade: "A", values: ["38.0-43.0", "", "≤0.030"] },
      { grade: "", values: ["10.0-14.0", "7.0-12.0"] },
    ]
    const source = table({ columns: ["SiO2", "MgO", "P"], rows })
    const model = toSpecGridRows(source)

    expect(model.map((row) => row.id)).toEqual(["row-0", "row-1"])
    expect(specCellText(model[0], 0)).toBe("38.0-43.0")
    expect(specCellText(model[0], 1)).toBe("—")
    expect(specCellText(model[1], 2)).toBe("—")
    expect(model[0].values).toEqual(rows[0].values)
    expect(model[0].values).not.toBe(rows[0].values)
    expect(source.rows).toEqual(rows)
  })
})
