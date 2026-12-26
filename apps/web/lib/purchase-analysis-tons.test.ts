import { DatabaseSync } from "node:sqlite"
import { describe, expect, it } from "vitest"

import { SUPPLIER_TONS_CASE } from "./purchase-analysis"

/**
 * 供应商排行「数量」吨位口径回归：用真实的 SQLite 引擎执行线上同一段 CASE 表达式，
 * 防止只对 unit='吨' 求和、或把 NC 丢失单位但实为吨位的发票漏掉。
 */
function tonsOf(
  rows: { qty: number | string; unit: string | null; cents: number; code?: string }[]
) {
  const db = new DatabaseSync(":memory:")
  db.exec(
    `CREATE TABLE purchase_invoice (
       supplier TEXT, invoice_no TEXT, material_code TEXT, qty TEXT, unit TEXT, total_amount_cents INTEGER
     )`
  )
  const insert = db.prepare(
    `INSERT INTO purchase_invoice (supplier, invoice_no, material_code, qty, unit, total_amount_cents)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
  rows.forEach((r, i) =>
    insert.run("甲供应商", `INV-${i}`, r.code ?? "12010101", String(r.qty), r.unit, r.cents)
  )
  const sql = `SELECT SUM(${SUPPLIER_TONS_CASE}) AS tons FROM purchase_invoice`
  const result = db.prepare(sql).get() as { tons: number | null }
  db.close()
  return Number(result.tons ?? 0)
}

// 单价（元/单位）= total_amount_cents / 100 / qty
const tonPrice = (qty: number, yuanPerUnit: number) => Math.round(qty * yuanPerUnit * 100)

describe("供应商排行吨位口径", () => {
  it("吨与公斤换算都计入", () => {
    expect(
      tonsOf([
        { qty: 10, unit: "吨", cents: tonPrice(10, 4000) },
        { qty: 2500, unit: "公斤", cents: tonPrice(2500, 4) },
        { qty: 500, unit: "千克", cents: tonPrice(500, 4) },
        { qty: 2, unit: "KG", cents: tonPrice(2, 4) },
        { qty: 3, unit: "kg", cents: tonPrice(3, 4) },
      ])
    ).toBeCloseTo(13.005)
  })

  it("NC 丢 unit 的大额吨位发票按单价 ≥100 元/单位补回", () => {
    expect(
      tonsOf([
        { qty: 8, unit: "", cents: tonPrice(8, 314000) }, // 钼铁：31.4 万/吨
        { qty: 5, unit: null, cents: tonPrice(5, 1200) },
      ])
    ).toBeCloseTo(13)
  })

  it("空单位的计件材料（单价 <100）不计入吨位", () => {
    expect(
      tonsOf([
        { qty: 1000, unit: "", cents: tonPrice(1000, 30) }, // 托盘 30 元/只
        { qty: 5000, unit: "张", cents: tonPrice(5000, 3000) }, // 标明非吨的单位不靠单价推断
      ])
    ).toBe(0)
  })

  it("qty<=0 的发票行一律不计", () => {
    expect(
      tonsOf([
        { qty: 0, unit: "吨", cents: 100000 },
        { qty: -3, unit: "", cents: tonPrice(-3, 5000) },
        { qty: 4, unit: "吨", cents: tonPrice(4, 4000) },
      ])
    ).toBe(4)
  })

  it("9900 费用虚拟物料（运杂费/委托加工费等）一律不计吨位", () => {
    expect(
      tonsOf([
        { qty: 1, unit: "", cents: tonPrice(1, 171912), code: "99000000000001" }, // 运杂费
        { qty: 250, unit: "", cents: tonPrice(250, 320), code: "99000000000006" }, // 委托加工费
        { qty: 10, unit: "吨", cents: tonPrice(10, 4000), code: "99000000000001" },
        { qty: 6, unit: "", cents: tonPrice(6, 417), code: "14010101" }, // 大理石：真吨料
      ])
    ).toBeCloseTo(6)
  })
})
