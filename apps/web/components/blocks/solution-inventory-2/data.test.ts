import { describe, expect, it } from "vitest"

import type { StandardRow } from "@/lib/standards-data"
import { buildLedgerModel } from "./data"

function row(id: number, over: Partial<StandardRow> = {}): StandardRow {
  return {
    id,
    standardNo: `NO-${id}`,
    materialName: `物料${id}`,
    grade: "",
    category: "焊条",
    subcategory: "矿石",
    status: "active",
    replaces: "",
    effectiveDate: "",
    updatedAt: "",
    docId: null,
    docPage: "",
    hasChem: false,
    ...over,
  }
}

describe("buildLedgerModel 作废标准不入明细表", () => {
  const source = [
    row(1),
    row(2, { materialName: "物料1", hasChem: true, subcategory: "铁合金" }),
    row(3, { status: "superseded" }),
    row(4, { status: "superseded", subcategory: "铁合金" }),
  ]
  const model = buildLedgerModel(source)

  it("明细行只保留生效中，KPI 仍按全量统计", () => {
    expect(model.rows.map((r) => r.id)).toEqual(["1", "2"])
    expect(model.summary.total).toBe(4)
    expect(model.summary.active).toBe(2)
    expect(model.summary.superseded).toBe(2)
    expect(model.metrics.find((m) => m.id === "total")?.value).toBe("4")
    expect(model.metrics.find((m) => m.id === "superseded")?.value).toBe("2")
  })

  it("筛选项不含已废止，且不出现仅作废行才有的类别", () => {
    expect(model.statusOptions.map((o) => o.value)).toEqual(["all", "active"])
    const onlyDead = buildLedgerModel([
      row(1),
      row(2, { status: "superseded", subcategory: "化工原料", category: "药芯" }),
    ])
    expect(onlyDead.subcategoryOptions.map((o) => o.value)).toEqual(["all", "矿石"])
    expect(onlyDead.categoryOptions.map((o) => o.value)).toEqual(["all", "焊条"])
  })

  it("全量都是作废时明细为空，模型仍可构建", () => {
    const dead = buildLedgerModel([row(1, { status: "superseded" })])
    expect(dead.rows).toEqual([])
    expect(dead.summary.active).toBe(0)
    expect(dead.summary.superseded).toBe(1)
  })
})
