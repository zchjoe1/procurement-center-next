import { describe, expect, it } from "vitest"
import {
  createFilterQuery,
  createFilterRule,
} from "@/components/reui/filters/filters-query"

import { supplierToEvent } from "@/lib/supplier-events"
import type { SupplierRecord } from "@/lib/supplier-data"
import { matchesAuditFilters } from "./audit-filters"
import {
  SUPPLIER_FILTER_FIELDS,
  SUPPLIER_OPERATOR_LABELS,
  SUPPLIER_VIEWS,
} from "./supplier-filters"

const CREATED = "2026-12-07T06:17:17.345Z"

/** 269 家合成供应商：分布钉住真实库的 269 / 129 / 140 / 140 口径。 */
function makeEvents() {
  const rows: SupplierRecord[] = Array.from({ length: 269 }, (_, i) => {
    const grade = i < 42 ? "A级" : i < 56 ? "B级" : i < 126 ? "C级" : "未分级"
    const designated = i < 129 ? "已定点" : "非定点"
    const emptyTail = i >= 129
    return {
      id: String(i + 1),
      name: i === 0 ? "成都长城钨钼新材料有限责任公司" : `供应商${i + 1}`,
      grade,
      materials: i >= 30 && i < 37 ? "钛铁" : emptyTail ? "—" : `物资${i + 1}`,
      contact: emptyTail ? "—" : i < 8 ? `王${i + 1}` : `联系人${i + 1}`,
      phone: "—",
      address: emptyTail ? "" : `地址${i + 1}号`,
      // 10 家有资质：9 家已定点 + 1 家非定点（129 号），与真实库 9 家一致。
      certCount: i < 9 ? (i % 4) + 1 : i === 129 ? 4 : 0,
      visitCount: i >= 50 && i < 56 ? 1 : 0,
      designated,
      expiringSoon: 0,
      version: 1,
      createdAt: CREATED,
    }
  })
  return rows.map((row) => supplierToEvent(row))
}

const events = makeEvents()
const countOf = (
  rules: { field: string; operator: string; value?: unknown }[]
) =>
  events.filter((event) =>
    matchesAuditFilters(
      event,
      createFilterQuery(
        rules.map((rule, index) =>
          createFilterRule({
            id: `test-${index}`,
            path: [rule.field],
            operator: rule.operator,
            value: rule.value,
          })
        )
      )
    )
  ).length

describe("供应商筛选字段与中文文案", () => {
  it("字段是供应商自己的，不带 Actor/Action/Category 审计字段", () => {
    expect(SUPPLIER_FILTER_FIELDS.map((field) => field.label)).toEqual([
      "分级",
      "定点",
      "资质（张）",
      "考察（份）",
      "联系人",
      "地址",
      "供货物资",
    ])
    const text = JSON.stringify(SUPPLIER_FILTER_FIELDS)
    for (const english of ["Actor", "Action", "Category", "IP Address", "Review"]) {
      expect(text).not.toContain(english)
    }
  })

  it("操作符为中文", () => {
    expect(SUPPLIER_OPERATOR_LABELS).toMatchObject({
      is: "是",
      is_not: "不是",
      is_any_of: "任一",
      is_none_of: "非任一",
      contains: "包含",
      not_contains: "不包含",
      starts_with: "开头是",
      ends_with: "结尾是",
      empty: "为空",
      not_empty: "不为空",
      eq: "等于",
      gt: "大于",
    })
  })
})

describe("供应商内置视图计数与筛选口径", () => {
  it("四个内置视图：全部 269 / 已定点 129 / 非定点 140 / 资料待完善 140", () => {
    expect(
      SUPPLIER_VIEWS.map((view) => [
        view.name,
        events.filter((event) => matchesAuditFilters(event, view.query)).length,
      ])
    ).toEqual([
      ["全部", 269],
      ["已定点", 129],
      ["非定点", 140],
      ["资料待完善", 140],
    ])
  })

  it("资料待完善 = 未分级 + 无地址 + 无联系人，且不混入其它未分级供应商", () => {
    const view = SUPPLIER_VIEWS.find((item) => item.name === "资料待完善")!
    const matched = events.filter((event) =>
      matchesAuditFilters(event, view.query)
    )
    expect(matched).toHaveLength(140)
    expect(
      matched.every(
        (event) =>
          event.supplier?.grade === "未分级" &&
          event.supplier?.address.trim() === "" &&
          event.supplier?.contact === "—"
      )
    ).toBe(true)
    expect(matched.some((event) => event.supplier?.name === "供应商127")).toBe(
      false
    )
  })

  it("下拉与文本字段按真实 supplier 值匹配", () => {
    expect(countOf([{ field: "grade", operator: "is", value: "C级" }])).toBe(70)
    expect(
      countOf([{ field: "designated", operator: "is", value: "已定点" }])
    ).toBe(129)
    expect(countOf([{ field: "grade", operator: "is", value: "未分级" }])).toBe(
      143
    )
    expect(
      countOf([{ field: "contact", operator: "contains", value: "王" }])
    ).toBe(8)
    expect(countOf([{ field: "address", operator: "empty" }])).toBe(140)
    expect(countOf([{ field: "address", operator: "not_empty" }])).toBe(129)
    expect(
      countOf([{ field: "materials", operator: "contains", value: "钛" }])
    ).toBe(7)
  })

  it("数值比较（大于/等于/介于）真实生效，字符串值也按数值比较", () => {
    expect(
      countOf([{ field: "certCount", operator: "gt", value: "0" }])
    ).toBe(10)
    expect(
      countOf([{ field: "visitCount", operator: "gt", value: "0" }])
    ).toBe(6)
    expect(countOf([{ field: "certCount", operator: "eq", value: "4" }])).toBe(3)
    expect(
      countOf([{ field: "certCount", operator: "between", value: [1, 2] }])
    ).toBe(5)
    expect(countOf([{ field: "certCount", operator: "gte", value: "4" }])).toBe(3)
  })

  it("组合条件按 AND 生效（已定点 + 资质>0 → 9）", () => {
    expect(
      countOf([
        { field: "designated", operator: "is", value: "已定点" },
        { field: "certCount", operator: "gt", value: "0" },
      ])
    ).toBe(9)
  })
})
