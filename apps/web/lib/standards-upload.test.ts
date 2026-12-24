import { describe, expect, it } from "vitest"

import {
  classifyCategory,
  conflictLevel,
  findCategoryMismatches,
  matchSubcategory,
  mergeSupplement,
  normMatName,
  normNo,
} from "./standards-upload"

describe("标准上传规则（照老项目 lib/stdparse.js 口径）", () => {
  it("标准号归一化忽略大小写与全部空白", () => {
    expect(normNo(" Q/DGS B 208-2026 ")).toBe(normNo("q/dgsb208-2026"))
    expect(normNo(null)).toBe("")
  })

  it("物料名归一化忽略空白与全半角括号", () => {
    expect(normMatName(" 高碳铬铁（药） ")).toBe(normMatName("高碳铬铁(药)"))
  })

  it("大类：带（药）后缀或原文含药芯焊丝 ⇒ 药芯焊丝，其余焊条", () => {
    expect(classifyCategory("高碳铬铁(药)")).toBe("药芯焊丝")
    expect(classifyCategory("萤石", "本标准适用于药芯焊丝")).toBe("药芯焊丝")
    expect(classifyCategory("萤石")).toBe("焊条")
    // 硫酸适用范围只提「焊丝盘条」，原文无药芯焊丝字样 ⇒ 焊条
    expect(
      classifyCategory("硫酸", "本标准规定了焊丝生产用硫酸。适用于焊丝盘条酸洗、化学镀铜生产。")
    ).toBe("焊条")
  })

  it("分类一致性巡检：只报误判为药芯焊丝的单向异常", () => {
    const mismatches = findCategoryMismatches([
      {
        id: 168,
        materialName: "硫酸",
        applicableScope: "本标准适用于焊丝盘条酸洗、化学镀铜生产。",
        category: "药芯焊丝",
      },
      {
        id: 181,
        materialName: "高碳铬铁(药)",
        applicableScope: "本标准适用于高碳铬铁(药)的采购及验收",
        category: "药芯焊丝",
      },
      {
        id: 1,
        materialName: "萤石",
        applicableScope: "本标准适用于电焊条涂料用萤石",
        category: "焊条",
      },
    ])
    expect(mismatches).toEqual([
      { id: 168, materialName: "硫酸", category: "药芯焊丝", expected: "焊条" },
    ])
  })

  it("类别兜底：库存名优先，关键词兜底且长词优先", () => {
    expect(
      matchSubcategory("92萤石", [{ code: "1", name: "萤石", category: "矿石粉" }])
    ).toBe("矿石")
    expect(matchSubcategory("中碳锰铁")).toBe("铁合金")
    // 纯关键词兜底时「钛铁矿」先命中铁合金规则的「钛铁」——与老项目规则顺序一致；
    // 库存里建过钛系列科目时，前面的库存名匹配会把它纠正成「钛系列」。
    expect(matchSubcategory("钛铁矿")).toBe("铁合金")
    expect(
      matchSubcategory("钛铁矿", [{ code: "2", name: "钛铁矿", category: "钛系列粉" }])
    ).toBe("钛系列")
    expect(matchSubcategory("不认识的东西")).toBe("")
  })

  it("冲突分档：新日期更新/相同/更早/缺日期", () => {
    expect(conflictLevel("2026-01-01", "2026-12-03")).toBe("newer")
    expect(conflictLevel("2026-12-03", "2026-12-03")).toBe("same")
    expect(conflictLevel("2026-12-03", "2026-01-01")).toBe("older")
    expect(conflictLevel("", "2026-12-03")).toBe("date_unknown")
  })

  it("补充合并：只追加原文没有的行，不重复打来源标记", () => {
    const once = mergeSupplement("Al₂O₃≥83", "Fe₂O₃≤2.5\nAl₂O₃≥83", "Q/DGS B 1-2026")
    expect(once.added).toBe(true)
    expect(once.merged).toContain("Fe₂O₃≤2.5")
    expect(once.merged.match(/【补充来源：Q\/DGS B 1-2026/g)).toHaveLength(1)

    const again = mergeSupplement(once.merged, "Al₂O₃≥83", "Q/DGS B 1-2026")
    expect(again.added).toBe(false)
    expect(again.merged).toBe(once.merged)
  })
})
