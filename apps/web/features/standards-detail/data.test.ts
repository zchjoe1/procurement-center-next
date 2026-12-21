import { describe, expect, it } from "vitest"

import {
  formatStandardDate,
  parseOtherIndicators,
  parseStandard,
} from "./data"

describe("标准详情解析补充口径", () => {
  it("formatStandardDate：ISO 时间戳归一到北京日期 YYYY-MM-DD，日期串原样", () => {
    expect(formatStandardDate("2026-12-21T07:58:01.533Z")).toBe("2026-12-21")
    expect(formatStandardDate("2026-12-21T17:00:00.000Z")).toBe("2026-12-22")
    expect(formatStandardDate("2026-11-10")).toBe("2026-11-10")
    expect(formatStandardDate("")).toBe("")
    expect(formatStandardDate(undefined)).toBe("")
  })

  it("parseOtherIndicators：解析 {name,cond} JSON，非法/旧文本/空数组返回 null", () => {
    expect(
      parseOtherIndicators(
        '[{"name":"吸附水（105℃×1h）","cond":"≤0.10%"},{"name":"失重（1000℃×1h）","cond":"≤0.15%"}]'
      )
    ).toEqual([
      { name: "吸附水（105℃×1h）", cond: "≤0.10%" },
      { name: "失重（1000℃×1h）", cond: "≤0.15%" },
    ])
    expect(parseOtherIndicators("纯文本指标说明")).toBeNull()
    expect(parseOtherIndicators("[]")).toBeNull()
    expect(parseOtherIndicators("")).toBeNull()
  })

  it("钛酸钾D 解析结果：牌号全空、9 列成分值对齐、更新时间归一", () => {
    const detail = parseStandard({
      id: 185,
      standard_no: "Q/DGS B 2545-2025",
      material_name: "钛酸钾D(药)",
      category: "药芯焊丝",
      subcategory: "化工原料",
      status: "active",
      effective_date: "2025-07-17",
      updated_at: "2026-12-21T07:58:01.533Z",
      chem_composition:
        "表1%\r\nTiO2 K2O SiO2 S P SnO2 Nb₂O₅ V₂O₅ ZrO2\r\n65.0-77.0 16.5-21.0 ≤10 ≤0.03 ≤0.03 ≤0.10 ≤0.45 ≤0.45 提供数据",
      particle_size: "表2%\r\n-60目 -80目 -200目\r\n100 ≥85 ≤35",
      other_indicators:
        '[{"name":"吸附水（105℃×1h）","cond":"≤0.10%"},{"name":"失重（1000℃×1h）","cond":"≤0.15%"}]',
    })
    expect(detail.updatedAt).toBe("2026-12-21")
    expect(detail.effectiveDate).toBe("2025-07-17")
    expect(detail.chem.columns).toHaveLength(9)
    expect(detail.chem.rows).toHaveLength(1)
    expect(detail.chem.rows[0].grade).toBe("")
    expect(detail.chem.rows[0].values).toEqual([
      "65.0-77.0",
      "16.5-21.0",
      "≤10",
      "≤0.03",
      "≤0.03",
      "≤0.10",
      "≤0.45",
      "≤0.45",
      "提供数据",
    ])
    expect(detail.particle.columns).toEqual(["-60目", "-80目", "-200目"])
    expect(detail.particle.rows[0].values).toEqual(["100", "≥85", "≤35"])
    expect(parseOtherIndicators(detail.otherIndicators)).toHaveLength(2)
  })
})
