import { describe, expect, it } from "vitest"

import {
  buildTableFromJson,
  extractGrades,
  extractJsonObject,
  finalizeStandardFields,
  hasUncertainCells,
  REVIEW_NOTE,
  parseVisionStandard,
  quoteSpecCell,
  splitSpecLine,
  visionStructValid,
  type VisionFields,
} from "./std-extract"

describe("标准识别解析器（照老项目 lib/stdparse.js 口径）", () => {
  it("extractJsonObject 容忍代码块包裹与前后杂文", () => {
    const j = extractJsonObject('好的，以下是结果：\n```json\n{"a":1}\n```\n希望有帮助')
    expect(j).toEqual({ a: 1 })
    expect(extractJsonObject("完全不是 JSON")).toBeNull()
  })

  it("buildTableFromJson 生成 DSL：空格值加引号、-- 归一 —、空格占位", () => {
    const dsl = buildTableFromJson(
      [
        { grade: "萤石（B）", CaF2: "≥92.0", SiO2: "≤5.0" },
        { grade: "萤石（L）", CaF2: "≥95.0", SiO2: "--" },
        { grade: "", CaF2: "", SiO2: "≤1.0" },
      ],
      "表1"
    )
    const lines = dsl.split("\n")
    expect(lines[0]).toBe("表1%")
    expect(lines[1]).toBe("CaF2 SiO2")
    expect(lines[2]).toBe("萤石（B） ≥92.0 ≤5.0") // 无空格不加引号
    expect(lines[3]).toContain("—")
    // 列数不一致 → 空串（硬校验门）
    const bad = buildTableFromJson([{ a: "1" }, { a: "1", b: "2" }], "表1")
    expect(bad).toBe("")
  })

  it("quoteSpecCell / splitSpecLine 互逆", () => {
    expect(quoteSpecCell("模数 (M)")).toBe('"模数 (M)"')
    expect(splitSpecLine('"模数 (M)" 3.0')).toEqual(["模数 (M)", "3.0"])
    expect(splitSpecLine("CaF2 S P")).toEqual(["CaF2", "S", "P"])
  })

  it("parseVisionStandard：JSON → 标准字段（DSL 表 + 分类 + 技原号归一）", () => {
    const raw = `{"standard_no":"Q/DGS B 208-2026","material_name":"铝矾土","category":"焊条",
      "effective_date":"2026年1月1日","replaces":"","applicable_scope":"本标准适用于电焊条涂料",
      "color_impurity":"颜色应均匀","remark":"",
      "other_indicators":[{"name":"失重率","cond":"100℃×1h≤3%"}],
      "chem_composition":[{"grade":"68铝矾土","Al2O3":"≥68.0","Fe2O3":"≤1.5"},{"grade":"80铝矾土","Al2O3":"≥80.0","Fe2O3":"≤1.2"}],
      "particle_size":[]}`
    const vf = parseVisionStandard(raw)
    expect(vf).not.toBeNull()
    expect(vf!.standard_no).toBe("Q/DGS B 208-2026")
    expect(vf!.effective_date).toBe("2026-01-01")
    expect(vf!.chem_composition.split("\n")).toHaveLength(4) // 表记 + 表头 + 2 行
    expect(JSON.parse(vf!.other_indicators)).toEqual([{ name: "失重率", cond: "100℃×1h≤3%" }])
  })

  it("模型误报 category 时恒按原文派生大类（硫酸回归）", () => {
    const raw = JSON.stringify({
      standard_no: "Q/DGS B 605-2025",
      material_name: "硫酸",
      category: "药芯焊丝", // 模型误报：原文只提「焊丝盘条」，无药芯焊丝字样
      applicable_scope: "本标准规定了焊丝生产用硫酸技术要求和试验方法。本标准适用于焊丝盘条酸洗、化学镀铜生产。",
      remark: "比重：1.84g/cm³；浓度：重量百分浓度≥98.0%",
      chem_composition: [],
      particle_size: [],
    })
    const vf = parseVisionStandard(raw)!
    expect(vf.category).toBe("焊条")
    expect(finalizeStandardFields(vf).category).toBe("焊条")

    // 原文明确含药芯焊丝 / 名称带 (药) 后缀时仍判药芯焊丝
    const wire = parseVisionStandard(
      '{"standard_no":"Q/DGS B 1-2026","material_name":"萤石","category":"焊条","applicable_scope":"本标准适用于药芯焊丝涂料","chem_composition":[],"particle_size":[]}'
    )!
    expect(wire.category).toBe("药芯焊丝")
    expect(finalizeStandardFields(wire).category).toBe("药芯焊丝")
  })

  it("技原发文字号归一 + 全文兜底", () => {
    const vf = parseVisionStandard('{"standard_no":"技原（2026年）62号","material_name":"萤石"}')
    expect(vf!.standard_no).toBe("技原2026-62")
    const vf2 = parseVisionStandard('{"standard_no":"","material_name":"萤石","remark":"技原（2026 年）63 号文件"}')
    expect(vf2!.standard_no).toBe("技原2026-63")
  })

  it("visionStructValid：有表放行、颗粒度无目数拒绝、remark 兜底放行", () => {
    const base: VisionFields = { standard_no: "Q/DGS B 1-2026", material_name: "萤石", replaces: "", effective_date: "", applicable_scope: "", remark: "", tolerance: "", other_indicators: "", category: "焊条", chem_composition: "", particle_size: "" }
    expect(visionStructValid({ ...base, chem_composition: "表1%\nCaF2\n萤石 ≥92.0" })).toBe(true)
    expect(visionStructValid({ ...base, particle_size: "表2%\n牌号\n≥100" })).toBe(false) // 有数据行但无目数档位
    expect(
      visionStructValid({
        ...base,
        remark: "本标准规定焊接用钢盘条的尺寸、外形、重量及允许偏差，技术要求规定见表。适用于盘条检验验收。",
      })
    ).toBe(true)
    expect(visionStructValid(null)).toBe(false)
  })

  it("extractGrades：从数据行提取牌号，物料名自身不算、纯数值不算、括号/数字间空格归一、带引号行可解", () => {
    const dsl = "表1%\nCaF2 S\n萤石 ≥92.0 ≤0.10\n92萤石 ≥96.0 ≤0.08\n大理石 (粗) ≥98.0 ≤0.05\n100 ≥100"
    expect(extractGrades(dsl, "萤石")).toBe("92萤石、大理石(粗)")
    expect(extractGrades("", "萤石")).toBe("")
    // 引号化 + 数字中文间空格（模型把牌号写成 "72 硅铁"）
    const quoted = '表1%\nSi C\n"72 硅铁" 72.0-80.0 ≤0.50\n"75 硅铁" 72.0-80.0 ≤0.030'
    expect(extractGrades(quoted, "硅铁")).toBe("72硅铁、75硅铁")
  })

  it("finalizeStandardFields：牌号提取 + 分类兜底 + 模板对齐不破坏数据", () => {
    const vf = parseVisionStandard(
      '{"standard_no":"Q/DGS B 208-2026","material_name":"铝矾土(药)","category":"焊条","chem_composition":[],"particle_size":[{"grade":"80铝矾土","-30目":"≥100","-170目":"≤30"}]}'
    )
    const fields = finalizeStandardFields(vf!)
    expect(fields.grade).toBe("80铝矾土")
    expect(fields.category).toBe("药芯焊丝") // 名称带 (药) 后缀优先
    expect(fields.subcategory).toBe("")
    expect(fields.particle_size).toContain("表2%")
    expect(fields.particle_size).toContain("80铝矾土")
  })

  it("模板对齐：B208 化学成分表按模板列序重排、缺列补 —", () => {
    // 故意乱序 + 缺 TiO2：模板对齐后列序恢复、缺失列补占位
    const vf = parseVisionStandard(
      '{"standard_no":"Q/DGS B 208-2026","material_name":"铝矾土","chem_composition":[{"grade":"","Fe2O3":"≤1.5","Al2O3":"≥80.0"}],"particle_size":[]}'
    )
    const fields = finalizeStandardFields(vf!)
    const header = fields.chem_composition.split("\n")[1]
    expect(header.indexOf("Al2O3")).toBeLessThan(header.indexOf("Fe2O3"))
    expect(fields.chem_composition).toContain("—") // 模板有而文档无的列补 —
  })

  it("下标列名归一：Nb₂O₅/V₂O₅ 别名补全（钛酸钾D 表头统一为 ASCII）", () => {
    const vf = parseVisionStandard(
      '{"standard_no":"Q/DGS B 2545-2025","material_name":"钛酸钾D(药)","category":"药芯焊丝","chem_composition":[{"grade":"","TiO₂":"65.0-77.0","K₂O":"16.5-21.0","Nb₂O₅":"≤0.45","V₂O₅":"≤0.45","ZrO₂":"提供数据"}],"particle_size":[{"grade":"","-60目":"100","-80目":"≥85","-200目":"≤35"}]}'
    )
    const fields = finalizeStandardFields(vf!)
    const header = fields.chem_composition.split("\n")[1]
    expect(header).toBe("TiO2 K2O Nb2O5 V2O5 ZrO2")
    expect(fields.chem_composition).not.toContain("₂")
    expect(fields.chem_composition).not.toContain("₅")
  })

  it("结构无效（列数不一致）→ parseVisionStandard 返回 null", () => {
    const vf = parseVisionStandard(
      '{"material_name":"萤石","chem_composition":[{"a":"1"},{"a":"1","b":"2"}],"particle_size":[]}'
    )
    expect(vf).toBeNull()
  })

  it("结构无效（列数同但列名不同）→ buildTableFromJson 拒绝，避免静默错列", () => {
    expect(buildTableFromJson([{ grade: "A", x: "1" }, { grade: "B", y: "2" }], "表1")).toBe("")
  })

  it("extractJsonObject 字符串内含花括号不再截断", () => {
    expect(extractJsonObject('{"remark":"a}b{c"}')).toEqual({ remark: "a}b{c" })
    expect(extractJsonObject('前言\n{"remark":"a\\"}b"}\n后语')).toEqual({ remark: 'a"}b' })
  })

  it("模板对齐保留文档独有粒度档（B201-2025B 的 -60目/-270目 不丢）", () => {
    const vf = parseVisionStandard(
      '{"standard_no":"Q/DGS B 201-2025B","material_name":"大理石","chem_composition":[],"particle_size":[{"grade":"大理石(粗)","-30目":"—","-40目":"100","-60目":"≤35","-80目":"≤5","-170目":"—","-270目":"—"},{"grade":"大理石（细）","-30目":"—","-40目":"—","-60目":"—","-80目":"—","-170目":"—","-270目":"≥80"}]}'
    )
    const fields = finalizeStandardFields(vf!)
    const header = fields.particle_size.split("\n")[1].split(" ")
    expect(header).toContain("-60目")
    expect(header).toContain("-270目")
    expect(fields.particle_size).toContain("大理石(粗) — 100 ≤5 — ≤35 —")
    expect(fields.particle_size).toContain("大理石（细） — — — — — ≥80")
  })

  it("? 不确定单元格自动标记人工复核", () => {
    const vf = parseVisionStandard(
      '{"standard_no":"Q/DGS B 201-2025B","material_name":"大理石","chem_composition":[{"grade":"大理石","CaCO3":"?≥96.0","S":"≤0.030","P":"≤0.030"}],"particle_size":[]}'
    )
    const fields = finalizeStandardFields(vf!)
    expect(hasUncertainCells(fields)).toBe(true)
    expect(fields.remark).toContain(REVIEW_NOTE)
    expect(fields.chem_composition).toContain("?≥96.0")
  })

  it("多张化学成分表按 chem_tables 独立成段，模板对齐不破坏后续表题", () => {
    const vf = parseVisionStandard(
      JSON.stringify({
        standard_no: "Q/DGS B 602-2025",
        material_name: "焊条用不锈钢丝",
        chem_composition: [],
        particle_size: [],
        chem_tables: [
          {
            title: "表1 常用不锈钢丝",
            rows: [{ grade: "H08Cr9Mo", C: "0.100", Cr: "8.5-10.0" }],
          },
          {
            title: "表2 其他不锈钢丝",
            rows: [{ grade: "H0Cr19Ni12Mo2", C: "0.060", Ni: "11.0-14.0" }],
          },
        ],
      })
    )
    const fields = finalizeStandardFields(vf!)
    expect(fields.chem_composition).toContain("表1 常用不锈钢丝 %\nC Cr\nH08Cr9Mo 0.100 8.5-10.0")
    expect(fields.chem_composition).toContain("表2 其他不锈钢丝 %\nC Ni\nH0Cr19Ni12Mo2 0.060 11.0-14.0")
  })

  it("首列行标签（新要求）保留为牌号，表头星号 Cr* 不被归一抹掉", () => {
    const vf = parseVisionStandard(
      JSON.stringify({
        standard_no: "技原2026-27",
        material_name: "喷雾硅铁(药)",
        remark: "产品化学成分按表1验收，带*符号的成分按照质保书验收。产品颗粒度按表2验收。",
        chem_composition: [
          {
            grade: "新要求",
            Mn: "≤0.50",
            Si: "43.0-47.0",
            C: "≤0.08",
            S: "≤0.020",
            P: "≤0.030",
            "Cr*": "≤0.5",
          },
        ],
        particle_size: [{ grade: "新要求", "-100目": "100", "-200目": "≤50" }],
      })
    )
    const fields = finalizeStandardFields(vf!)
    expect(fields.chem_composition).toContain("Cr*")
    expect(fields.chem_composition).toContain(
      "新要求 ≤0.50 43.0-47.0 ≤0.08 ≤0.020 ≤0.030 ≤0.5"
    )
    expect(fields.particle_size).toContain("新要求 100 ≤50")
  })
})
