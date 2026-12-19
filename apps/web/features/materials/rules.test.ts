import { describe, expect, it } from "vitest"

import { MATERIALS } from "./data"
import { fmtNum } from "./format"
import { gapOf, gradeOf, kpiOf, matchStatus, pageTotals, sortMaterials } from "./rules"
import type { Material } from "./types"

describe("gradeOf 分级口径", () => {
  it("未设安全库存 → na", () => expect(gradeOf(100, 0)).toBe("na"))
  it("归零 → out", () => expect(gradeOf(0, 10)).toBe("out"))
  it("低于安全 → low", () => expect(gradeOf(9, 10)).toBe("low"))
  it("1.0~1.3 倍 → warn", () => expect(gradeOf(12, 10)).toBe("warn"))
  it("1.3~1.6 倍 → watch", () => expect(gradeOf(14, 10)).toBe("watch"))
  it("1.6 倍以上 → ok", () => expect(gradeOf(16, 10)).toBe("ok"))
})

describe("gapOf 缺口口径", () => {
  it("按常规量算，不是含留货的 qty", () => expect(gapOf(80, 100)).toBe(20))
  it("未设安全线 → 0", () => expect(gapOf(0, 0)).toBe(0))
  it("常规量已达线 → 0", () => expect(gapOf(120, 100)).toBe(0))
})

describe("matchStatus 五档筛选", () => {
  it("alert = out + low，不含 warn/watch", () => {
    expect(matchStatus("out", "alert")).toBe(true)
    expect(matchStatus("low", "alert")).toBe(true)
    expect(matchStatus("warn", "alert")).toBe(false)
  })
  it("ok = ok + warn + watch", () => {
    expect(matchStatus("ok", "ok")).toBe(true)
    expect(matchStatus("warn", "ok")).toBe(true)
    expect(matchStatus("watch", "ok")).toBe(true)
    expect(matchStatus("out", "ok")).toBe(false)
  })
  it("na 只在全部出现", () => {
    expect(matchStatus("na", "all")).toBe(true)
    for (const f of ["alert", "out", "low", "ok"] as const) {
      expect(matchStatus("na", f)).toBe(false)
    }
  })
})

describe("kpiOf 冻结口径", () => {
  it("KPI 统计全量，不随状态筛选变化", () => {
    const all = kpiOf(MATERIALS)
    const alertOnly = MATERIALS.filter((r) => matchStatus(r.status, "alert"))
    const afterChip = kpiOf(alertOnly)
    expect(all.sumQty).toBeGreaterThan(afterChip.sumQty)
    expect(all.belowSafety).toBe(afterChip.belowSafety + kpiOf(
      MATERIALS.filter((r) => r.status === "warn" || r.status === "watch")
    ).belowSafety)
  })
})

describe("pageTotals 本页合计", () => {
  it("gap 只累加设了安全线的行", () => {
    const rows: Material[] = [
      { ...MATERIALS[0], safety_stock: 0, qty: 100, gap: 0 },
      { ...MATERIALS[1], safety_stock: 10, qty: 5, gap: 5 },
    ]
    expect(pageTotals(rows).gap).toBe(5)
  })
})

describe("sortMaterials", () => {
  it("默认按严重度，缺货置顶", () => {
    const sorted = sortMaterials(MATERIALS, "default", "asc", false)
    expect(sorted[0].status).toBe("out")
  })
  it("手动排序时不强制缺货置顶", () => {
    const sorted = sortMaterials(MATERIALS, "qty", "desc", true)
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i - 1].qty).toBeGreaterThanOrEqual(sorted[i].qty)
    }
  })
})

describe("fmtNum", () => {
  it("空值显示破折号", () => expect(fmtNum(null)).toBe("—"))
  it("千分位且最多两位小数", () => expect(fmtNum(12345.6789)).toBe("12,345.68"))
})
