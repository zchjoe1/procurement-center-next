import { describe, expect, it } from "vitest"

import { gradeOf } from "./inventory-sync"
import { assertNotTruncated, columnIndex, toKg, type BridgeTable } from "./nc-bridge"

/** 六档分级与老系统 helpers.js 逐字对齐 —— 改这里等于改全站预警口径。 */
describe("gradeOf（六档分级）", () => {
  it("未设安全库存一律 na，即使库存为 0", () => {
    expect(gradeOf(0, 0)).toBe("na")
    expect(gradeOf(500, 0)).toBe("na")
  })

  it("缺货/低于安全线", () => {
    expect(gradeOf(0, 10)).toBe("out")
    expect(gradeOf(9.999, 10)).toBe("low")
  })

  // 单位换成千克整数后，1.3 / 1.6 倍边界要落在整千克上。
  it("黄档 1.3 倍与蓝档 1.6 倍边界", () => {
    expect(gradeOf(10, 10)).toBe("warn")
    expect(gradeOf(12.999, 10)).toBe("warn")
    expect(gradeOf(13, 10)).toBe("watch")
    expect(gradeOf(15.999, 10)).toBe("watch")
    expect(gradeOf(16, 10)).toBe("ok")
  })
})

describe("columnIndex（列定位）", () => {
  const payload: BridgeTable = {
    columns: ["A", "B", "C"],
    zh_columns: ["物料编码", "现存量", "安全库存"],
    rows: [],
  }

  it("中文名优先，全等匹配", () => {
    expect(columnIndex(payload, ["现存量", "物料编码"])).toEqual([1, 0])
  })

  it("缺列抛错，不用位置兜底", () => {
    expect(() => columnIndex(payload, ["不存在的列"])).toThrow(/缺列/)
  })

  it("重名列抛错，不静默取第一个", () => {
    const dup = { ...payload, zh_columns: ["物料编码", "物料编码", "安全库存"] }
    expect(() => columnIndex(dup, ["物料编码"])).toThrow(/命中 2 次/)
  })

  it("zh_columns 与 columns 数量不符时拒绝（防错位）", () => {
    const broken = { ...payload, zh_columns: ["物料编码", "现存量"] }
    expect(() => columnIndex(broken, ["现存量"])).toThrow(/数量不符/)
  })
})

describe("assertNotTruncated（截断防护）", () => {
  it("truncated=true 直接拒绝", () => {
    expect(() =>
      assertNotTruncated({ columns: [], rows: [], truncated: true, total: 100 }, 10, "/inventory")
    ).toThrow(/截断/)
  })

  it("0 行拒绝，防止清空本地表", () => {
    expect(() =>
      assertNotTruncated({ columns: [], rows: [], total: 0 }, 0, "/inventory")
    ).toThrow(/0 行/)
  })

  it("实收与 total 一致时通过", () => {
    expect(() =>
      assertNotTruncated({ columns: [], rows: [[], []], total: 2 }, 2, "/rawmat")
    ).not.toThrow()
  })
})

describe("toKg（吨 → 千克整数）", () => {
  it("空串归 0，千分位剥离，四舍五入", () => {
    expect(toKg("")).toBe(0)
    expect(toKg(null)).toBe(0)
    expect(toKg("1,234.567")).toBe(1234567)
    expect(toKg(0.0004)).toBe(0)
  })
})
