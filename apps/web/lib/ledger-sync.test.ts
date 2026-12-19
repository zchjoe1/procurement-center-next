import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  bridgeGet: vi.fn(),
  upsertContract: vi.fn(),
  upsertInvoice: vi.fn(),
  deleteContract: vi.fn(async () => ({ count: 0 })),
  deleteInvoice: vi.fn(async () => ({ count: 0 })),
}))

vi.mock("./nc-bridge", () => ({ bridgeGet: mocks.bridgeGet }))
vi.mock("./db", () => ({
  prisma: {
    ledgerContract: { upsert: mocks.upsertContract, deleteMany: mocks.deleteContract },
    ledgerInvoice: { upsert: mocks.upsertInvoice, deleteMany: mocks.deleteInvoice },
  },
}))

import { ledgerMonths, rollingMonths, syncLedger } from "./ledger-sync"

const CONTRACT_COLS = [
  "pk_ct_pu", "vbillcode", "dmakedate", "ctname", "ntotalorigmny",
  "fstatusflag", "cvendorid", "depid", "billmaker", "maker_name",
  "maker_code", "buy_method", "pay_term", "pay_protocol",
]
const OWN_DEPT = "1001E4100000004H6J14"
const OTHER_DEPT = "1001E41000000009999"
const contractRow = (pk: string, dept = OWN_DEPT) => [
  pk, "RC001", "2026-11-02 15:34:59", "测试合同", "12345.6", "1",
  "VENDORPK", dept, "maker", "制单人", "000001", "单一来源采购", "货到付款", "票到付清",
]
const INVOICE_COLS = [
  "pk_invoice", "vbillcode", "dbilldate", "ntotalorigmny", "fbillstatus",
  "pk_supplier", "supplier_name", "currency_name", "purchase_method",
  "pk_bizpsn", "biz_name", "biz_code",
]
const invoiceRow = (pk: string) => [
  pk, "5297435971", "2026-11-27 11:01:08", "151232.8", "2",
  "SUPPK", "供应商甲", "人民币", "自主公开招标", "BIZPK", "张三", "000001",
]

beforeEach(() => {
  mocks.bridgeGet.mockReset()
  mocks.upsertContract.mockReset().mockImplementation(async () => ({}))
  mocks.upsertInvoice.mockReset().mockImplementation(async () => ({}))
  mocks.deleteContract.mockClear()
  mocks.deleteInvoice.mockClear()
  delete process.env.LEDGER_MONTHS
})

afterEach(() => {
  delete process.env.LEDGER_MONTHS
})

describe("月份窗口", () => {
  it("默认上月+当月，跨年正确", () => {
    expect(rollingMonths(new Date(2026, 0, 15))).toEqual(["2025-12", "2026-01"])
    expect(rollingMonths(new Date(2026, 10, 30))).toEqual(["2026-10", "2026-11"])
  })

  it("LEDGER_MONTHS 钉死优先", () => {
    process.env.LEDGER_MONTHS = "2015-09,2026-11"
    expect(ledgerMonths()).toEqual(["2015-09", "2026-11"])
  })
})

describe("整月同步口径", () => {
  it("合同按部门白名单过滤，金额元→分，供应商名走桥映射", async () => {
    mocks.bridgeGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/query")) {
        return { columns: ["pk_supplier", "name"], rows: [["VENDORPK", "大西洋集团"]] }
      }
      if (path.startsWith("/contract")) {
        return {
          head_columns: CONTRACT_COLS,
          heads: [contractRow("OWN1"), contractRow("OTHER", OTHER_DEPT)],
        }
      }
      return { head_columns: INVOICE_COLS, heads: [invoiceRow("INV1")] }
    })

    const result = await syncLedger(["2026-11"])
    expect(result.ok).toBe(true)
    expect(mocks.upsertContract).toHaveBeenCalledTimes(1)
    expect(mocks.upsertContract.mock.calls[0][0].create).toMatchObject({
      pk: "OWN1",
      amountCents: BigInt("1234560"),
      vendorName: "大西洋集团",
      deptPk: OWN_DEPT,
      month: "2026-11",
    })
    // 非本部门不入库，也不进 keep ⇒ 会被对账删除。
    expect(mocks.deleteContract).toHaveBeenCalledWith({
      where: { month: "2026-11", pk: { notIn: ["OWN1"] } },
    })
    expect(mocks.upsertInvoice.mock.calls[0][0].create).toMatchObject({
      pk: "INV1",
      amountCents: BigInt("15123280"),
      deptPk: "",
    })
  })

  it("桥返回空壳（head_columns 缺失）时抛错，不做对账删除", async () => {
    mocks.bridgeGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/query")) return { columns: ["pk_supplier", "name"], rows: [] }
      return { heads: [] }
    })
    const result = await syncLedger(["2026-11"])
    expect(result.ok).toBe(false)
    expect(result.message).toContain("桥响应结构异常")
    expect(mocks.deleteContract).not.toHaveBeenCalled()
    expect(mocks.deleteInvoice).not.toHaveBeenCalled()
  })

  it("某月失败不影响其余月份", async () => {
    mocks.bridgeGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/query")) return { columns: ["pk_supplier", "name"], rows: [] }
      if (path.includes("month=2026-10")) return { error: "桥故障" }
      return {
        head_columns: path.startsWith("/contract") ? CONTRACT_COLS : INVOICE_COLS,
        heads: path.startsWith("/contract") ? [contractRow("C1")] : [invoiceRow("I1")],
      }
    })
    const result = await syncLedger(["2026-10", "2026-11"])
    expect(result.ok).toBe(false)
    expect(result.months).toEqual(["2026-11"])
    expect(mocks.upsertContract).toHaveBeenCalledTimes(1)
  })
})
