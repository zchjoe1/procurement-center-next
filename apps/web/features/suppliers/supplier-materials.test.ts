import { describe, expect, it } from "vitest"

import { supplierMaterialList } from "./supplier-materials"

describe("供应商供应材料口径（近 5 年发票优先）", () => {
  it("有发票材料时按金额降序展示，不受档案字段限制", () => {
    expect(supplierMaterialList("钼粉", ["钼粉", "钨粉"])).toEqual({
      items: ["钼粉", "钨粉"],
      fromInvoice: true,
    })
  })

  it("无发票时退回档案登记材料，支持顿号/逗号分隔并去空白", () => {
    expect(supplierMaterialList("钨粉、钼粉", [])).toEqual({
      items: ["钨粉", "钼粉"],
      fromInvoice: false,
    })
    expect(supplierMaterialList("钨粉，钼粉， 铬粉", undefined)).toEqual({
      items: ["钨粉", "钼粉", "铬粉"],
      fromInvoice: false,
    })
  })

  it("档案与发票都空时返回空列表", () => {
    expect(supplierMaterialList("—", [])).toEqual({ items: [], fromInvoice: false })
  })
})
