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

  it("表格只认 DSL（与自动比对同源），raw_vision_output 不覆盖；带引号列头按空格分组", () => {
    const detail = parseStandard({
      standard_no: "Q/DGS B 201-2025B",
      chem_composition: '表1%\n"模数 (M)" "验收温度 (℃)"\n2.4 30',
      particle_size: "表2%\n-30目 -60目 -270目\n— ≤35 ≥80",
      raw_vision_output: JSON.stringify({
        applicable_scope: "适用范围兜底",
        chem_composition: [{ grade: "", "假列": "999" }],
        particle_size: [{ grade: "", "假档": "999" }],
      }),
    })
    expect(detail.scope).toBe("适用范围兜底")
    expect(detail.chem.columns).toEqual(["模数 (M)", "验收温度 (℃)"])
    expect(detail.chem.rows[0].values).toEqual(["2.4", "30"])
    expect(detail.particle.columns).toEqual(["-30目", "-60目", "-270目"])
    expect(detail.particle.rows[0].values).toEqual(["—", "≤35", "≥80"])
  })

  it("老库 DSL 表记（「规定见表 1。」+「表 1 %」）不把说明文字当表头", () => {
    const detail = parseStandard({
      standard_no: "Q/DGS B 201-2025",
      chem_composition:
        "化学成分规定见表 1。\n表 1 %\nCaCO3 S P\n大理石 ≥96.0 ≤0.030 ≤0.030",
      particle_size:
        "颗粒度规定见表 2。\n表 2 %\n-30 目 -40 目 -80 目 -170 目\n大理石 100 ≥97 — ≤75",
    })
    expect(detail.chem.columns).toEqual(["CaCO3", "S", "P"])
    expect(detail.chem.rows[0]).toEqual({
      grade: "大理石",
      values: ["≥96.0", "≤0.030", "≤0.030"],
    })
    expect(detail.particle.columns).toEqual(["-30目", "-40目", "-80目", "-170目"])
    expect(detail.particle.rows[0].values).toEqual(["100", "≥97", "—", "≤75"])
  })

  it("多张化学成分表按表题切段，各表保留自己的列集合与牌号", () => {
    const detail = parseStandard({
      standard_no: "Q/DGS B 601-2026",
      chem_composition: [
        "表1 普通盘条 %",
        "C Mn Si",
        "H08A 0.10 0.40-0.60 0.035",
        "表2 特殊盘条-1 %",
        "C P S Ni",
        "H08A(Y) 0.10 0.018 0.017 0.30",
      ].join("\n"),
    })
    expect(detail.chemTables).toHaveLength(2)
    expect(detail.chemTables[0].title).toBe("表1 普通盘条 %")
    expect(detail.chemTables[0].columns).toEqual(["C", "Mn", "Si"])
    expect(detail.chemTables[0].rows[0].grade).toBe("H08A")
    expect(detail.chemTables[1].title).toBe("表2 特殊盘条-1 %")
    expect(detail.chemTables[1].columns).toEqual(["C", "P", "S", "Ni"])
    expect(detail.chemTables[1].rows[0].grade).toBe("H08A(Y)")
    expect(detail.chem).toEqual(detail.chemTables[0])
  })
})
