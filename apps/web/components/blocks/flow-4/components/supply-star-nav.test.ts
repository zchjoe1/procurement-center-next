import { describe, expect, it } from "vitest"

import {
  clearExpanded,
  isExpandableId,
  parseStarNodeId,
  STAR_MAP_SECTION_HREF,
  toggleExpanded,
} from "./supply-star-nav"

const CAT = "cat|钢材"
const MAT = "mat|钢材|盘条"
const SUP = "sup|钢材|盘条|钢厂"
const LEAF = "mat2|钢材|盘条|钢厂|盘条"
const OTHER_CAT = "cat|矿石"
const OTHER_MAT = "mat|矿石|铁矿"
const OTHER_SUP = "sup|矿石|铁矿|矿厂"

describe("供应星图节点 id 判定", () => {
  it("解析四层节点与根/叶子", () => {
    expect(parseStarNodeId("root")).toEqual({ kind: "root" })
    expect(parseStarNodeId(CAT)).toEqual({ kind: "cat", cat: "钢材" })
    expect(parseStarNodeId(MAT)).toEqual({
      kind: "mat",
      cat: "钢材",
      mat: "盘条",
    })
    expect(parseStarNodeId(SUP)).toEqual({
      kind: "sup",
      cat: "钢材",
      mat: "盘条",
      sup: "钢厂",
    })
    expect(parseStarNodeId(LEAF)).toEqual({
      kind: "mat2",
      cat: "钢材",
      mat: "盘条",
      sup: "钢厂",
      leaf: "盘条",
    })
  })

  it("只有大类/材料/供应商可展开，根与供货材料叶子不可展开", () => {
    expect(isExpandableId(CAT)).toBe(true)
    expect(isExpandableId(MAT)).toBe(true)
    expect(isExpandableId(SUP)).toBe(true)
    expect(isExpandableId("root")).toBe(false)
    expect(isExpandableId(LEAF)).toBe(false)
    expect(isExpandableId("unknown")).toBe(false)
  })
})

describe("供应星图展开/收起集合", () => {
  it("展开大类、材料、供应商只追加自身，原集合不变", () => {
    const start = new Set<string>()
    const one = toggleExpanded(start, CAT)
    const two = toggleExpanded(one, MAT)
    const three = toggleExpanded(two, SUP)
    expect([...start]).toEqual([])
    expect([...one]).toEqual([CAT])
    expect([...two]).toEqual([CAT, MAT])
    expect([...three]).toEqual([CAT, MAT, SUP])
  })

  it("收起大类会连同其材料/供应商一起移除，不影响其它分支", () => {
    const expanded = new Set([CAT, MAT, SUP, OTHER_CAT, OTHER_MAT])
    const next = toggleExpanded(expanded, CAT)
    expect([...next].sort()).toEqual([OTHER_CAT, OTHER_MAT].sort())
    expect(expanded.has(CAT)).toBe(true)
  })

  it("收起材料只移除该材料及其供应商，保留所属大类与同级材料", () => {
    const sibling = "mat|钢材|焊丝"
    const expanded = new Set([CAT, MAT, SUP, sibling])
    const next = toggleExpanded(expanded, MAT)
    expect([...next].sort()).toEqual([CAT, sibling].sort())
  })

  it("收起供应商只移除该供应商", () => {
    const expanded = new Set([CAT, MAT, SUP, OTHER_SUP])
    const next = toggleExpanded(expanded, SUP)
    expect([...next].sort()).toEqual([CAT, MAT, OTHER_SUP].sort())
  })

  it("叶子节点与根节点不会改变展开集合", () => {
    const expanded = new Set([CAT])
    expect(toggleExpanded(expanded, LEAF)).toBe(expanded)
    expect(toggleExpanded(expanded, "root")).toBe(expanded)
  })

  it("收起全部得到空集合", () => {
    expect([...clearExpanded()]).toEqual([])
  })
})

describe("供应星图面包屑路由", () => {
  it("采购分析入口指向真实路由，不是 # 占位", () => {
    expect(STAR_MAP_SECTION_HREF).toBe("/analysis/procurement")
    expect(STAR_MAP_SECTION_HREF).not.toBe("#")
  })
})
