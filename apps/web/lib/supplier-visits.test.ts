import { describe, expect, it } from "vitest"

import { isExpired, mergeVisitBody, reportTheme } from "./supplier-visits"

describe("reportTheme", () => {
  it("去掉供应商名，只留报告主题", () => {
    expect(
      reportTheme("陇西西北铝九鼎粉材有限公司供应商考察报告", "陇西西北铝九鼎粉材有限公司")
    ).toBe("供应商考察报告")
    expect(reportTheme("启东飞龙彩印包装有限公司实地考察报告", "启东飞龙彩印包装有限公司")).toBe(
      "实地考察报告"
    )
  })

  it("标题里没有公司名时原样返回，空标题有兜底", () => {
    expect(reportTheme("2026 年度考察汇总", "某公司")).toBe("2026 年度考察汇总")
    expect(reportTheme("", "某公司")).toBe("考察报告")
  })
})

describe("mergeVisitBody", () => {
  it("四个字段合成一条流，不插入字段名标签", () => {
    const blocks = mergeVisitBody({
      background: "考察背景\n\n本次考察于 6 月进行。",
      overview: "企业概况\n\n公司成立于 2010 年。",
      siteSituation: "现场情况\n\n车间运行正常。",
      conclusion: "考察结论\n\n建议纳入合格供应商。",
    })
    const texts = blocks.map((block) => block.text)
    expect(texts).not.toContain("考察背景")
    expect(texts).not.toContain("企业概况")
    expect(texts).not.toContain("现场情况")
    expect(texts).not.toContain("考察结论")
    expect(texts).toEqual([
      "本次考察于 6 月进行。",
      "公司成立于 2010 年。",
      "车间运行正常。",
      "建议纳入合格供应商。",
    ])
  })

  it("保留正文内的小标题，并识别为 h3", () => {
    const blocks = mergeVisitBody({
      background: "",
      overview: "第一节　资质与荣誉\n\n经核查资质齐全。\n\n一、营业执照\n\n副本齐全。",
      siteSituation: "",
      conclusion: "",
    })
    expect(blocks[0]).toEqual({ kind: "h3", text: "第一节　资质与荣誉" })
    expect(blocks[1]).toEqual({ kind: "p", text: "经核查资质齐全。" })
    expect(blocks[2]).toEqual({ kind: "h3", text: "一、营业执照" })
  })

  it("重复段落只留一次（字段内容互相包含时不重复打印）", () => {
    const blocks = mergeVisitBody({
      background: "同一段话。",
      overview: "同一段话。",
      siteSituation: "",
      conclusion: "另一段。",
    })
    expect(blocks).toEqual([
      { kind: "p", text: "同一段话。" },
      { kind: "p", text: "另一段。" },
    ])
  })
})

describe("isExpired", () => {
  const now = Date.parse("2026-12-07T00:00:00Z")

  it("过去的日期算过期，未来与空值不算", () => {
    expect(isExpired("2026-01-01", now)).toBe(true)
    expect(isExpired("2027-01-01", now)).toBe(false)
    expect(isExpired("", now)).toBe(false)
  })
})
