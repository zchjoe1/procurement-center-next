import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type {
  ContractRow,
  InvoiceRow,
  LedgerInitial,
  LedgerPage,
  LedgerSummary,
} from "@/lib/ledger-data"

const { toastError, toastSuccess } = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}))
vi.mock("sonner", () => ({ toast: { error: toastError, success: toastSuccess } }))

import { LedgerView } from "./ledger-view"

const summary: LedgerSummary = {
  scope: "2026-11",
  months: ["2026-10", "2026-11"],
  contracts: { n: 2, amountCents: 123456789 },
  invoices: { n: 3, amountCents: 98765432 },
  contractByStatus: [
    { code: "1", label: "生效", n: 1 },
    { code: "3", label: "审批通过", n: 1 },
    { code: "2", label: "审批中", n: 0 },
  ],
  monthly: [
    { month: "2026-10", contractN: 1, contractCents: 50000000, invoiceN: 2, invoiceCents: 40000000 },
    { month: "2026-11", contractN: 1, contractCents: 73456789, invoiceN: 1, invoiceCents: 58765432 },
  ],
  topSuppliers: [{ name: "自贡市银鑫化工有限责任公司", cents: 58765432, n: 1 }],
}

const contract = (over: Partial<ContractRow> = {}): ContractRow => ({
  pk: "C-1",
  billcode: "HT202611001",
  makedate: "2026-11-20 10:00:00",
  name: "年度原料采购合同",
  amountCents: 73456789,
  statusCode: "3",
  status: "审批通过",
  vendorName: "自贡市银鑫化工有限责任公司",
  month: "2026-11",
  makerName: "张三",
  payTerm: "月结30天",
  buyMethod: "招标",
  payProtocol: "电汇",
  attCount: 0,
  ...over,
})

const invoice: InvoiceRow = {
  pk: "I-1",
  billcode: "FP202611008",
  billdate: "2026-11-25 09:00:00",
  amountCents: 58765432,
  statusCode: "3",
  status: "已开票",
  supplierName: "湖南建湾铁合金贸易有限责任公司",
  currency: "CNY",
  buyMethod: "招标",
  month: "2026-11",
  bizName: "采购",
  attCount: 2,
}

const initial: LedgerInitial = {
  needBind: false,
  summary,
  month: "2026-11",
  contracts: {
    rows: [contract()],
    total: 75,
    page: 1,
    pageSize: 50,
    pages: 2,
  },
}

const page2Contracts: LedgerPage<ContractRow> = {
  rows: [contract({ pk: "C-2", billcode: "HT202611002", name: "辅料采购合同" })],
  total: 75,
  page: 2,
  pageSize: 50,
  pages: 2,
}

const invoicesPage: LedgerPage<InvoiceRow> = {
  rows: [invoice],
  total: 1,
  page: 1,
  pageSize: 50,
  pages: 1,
}

const jsonOf = (body: unknown, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
})

const fetchMock = vi.fn()
let syncBody: { ok?: boolean; error?: string } = { ok: true }

beforeEach(() => {
  toastError.mockReset()
  toastSuccess.mockReset()
  syncBody = { ok: true }
  fetchMock.mockReset()
  fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url === "/api/ledger/sync-status") {
      return jsonOf({ lastAt: "2026-12-20T08:30:00", running: false, lastOk: true })
    }
    if (url === "/api/ledger/sync" && init?.method === "POST") {
      return jsonOf(syncBody)
    }
    if (url.startsWith("/api/ledger/contracts?")) {
      return jsonOf(url.includes("page=2") ? page2Contracts : initial.contracts)
    }
    if (url.startsWith("/api/ledger/invoices?")) return jsonOf(invoicesPage)
    if (url.startsWith("/api/ledger/summary?")) return jsonOf(summary)
    return jsonOf({ error: "not found" }, 404)
  })
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const callUrls = () => fetchMock.mock.calls.map(([input]) => String(input))

/** 分页器里还有一组 DataGridPagination 的同名按钮（onPaginationChange 是空函数）；
 *  真正触发取数的是页脚那组，DOM 里排在最后。 */
const pagerButton = (name: "上一页" | "下一页") =>
  screen.getAllByRole("button", { name }).at(-1)!

describe("台账页（合同 / 发票）", () => {
  it("首屏直接渲染合同行与分页，不额外拉列表；导出链接带当前期间", () => {
    render(<LedgerView initial={initial} />)

    expect(screen.getByText("单据明细")).toBeInTheDocument()
    expect(screen.getByLabelText("台账概览")).toBeInTheDocument()

    const table = screen.getByRole("table")
    expect(within(table).getByText("年度原料采购合同")).toBeInTheDocument()
    expect(within(table).getByText("自贡市银鑫化工有限责任公司")).toBeInTheDocument()
    expect(within(table).getByText("¥734,567.89")).toBeInTheDocument()

    // 首屏只读一次同步状态，不重新拉合同列表
    expect(callUrls()).toEqual(["/api/ledger/sync-status"])

    expect(pagerButton("上一页")).toBeDisabled()
    expect(pagerButton("下一页")).toBeEnabled()
    expect(screen.getByRole("link", { name: /导出 CSV/ })).toHaveAttribute(
      "href",
      "/api/ledger/export?kind=contract&month=2026-11",
    )
  })

  it("切到发票 tab：按期间请求 invoices + summary，表格换成发票并更新导出链接", async () => {
    const user = userEvent.setup()
    render(<LedgerView initial={initial} />)

    await user.click(screen.getByRole("tab", { name: /发票/ }))
    await waitFor(() => expect(screen.getByText("FP202611008")).toBeInTheDocument())

    const urls = callUrls()
    expect(
      urls.some(
        (u) =>
          u.startsWith("/api/ledger/invoices?") &&
          u.includes("page=1") &&
          u.includes("month=2026-11"),
      ),
    ).toBe(true)
    expect(
      urls.some((u) => u.startsWith("/api/ledger/summary?") && u.includes("month=2026-11")),
    ).toBe(true)

    const table = screen.getByRole("table")
    expect(within(table).getByText("湖南建湾铁合金贸易有限责任公司")).toBeInTheDocument()
    expect(screen.queryByText("年度原料采购合同")).toBeNull()
    expect(screen.getByRole("link", { name: /导出 CSV/ })).toHaveAttribute(
      "href",
      "/api/ledger/export?kind=invoice&month=2026-11",
    )
  })

  it("翻页：点下一页按 page=2 重取，上一页可用、行随之更新", async () => {
    const user = userEvent.setup()
    render(<LedgerView initial={initial} />)

    await user.click(pagerButton("下一页"))
    await waitFor(() => expect(screen.getByText("辅料采购合同")).toBeInTheDocument())

    const contractCall = callUrls().find((u) => u.startsWith("/api/ledger/contracts?"))
    expect(contractCall).toContain("page=2")
    expect(screen.queryByText("年度原料采购合同")).toBeNull()
    expect(pagerButton("上一页")).toBeEnabled()
    expect(pagerButton("下一页")).toBeDisabled()
  })

  it("搜索：防抖后跨全期间查询（不带 month），并提示期间已暂停", async () => {
    const user = userEvent.setup()
    render(<LedgerView initial={initial} />)

    await user.type(screen.getByRole("textbox", { name: "搜索单据" }), "湖南")
    await waitFor(
      () => {
        const hit = callUrls().find(
          (u) => u.startsWith("/api/ledger/contracts?") && u.includes("q="),
        )
        expect(hit).toBeTruthy()
        expect(decodeURIComponent(hit!)).toContain("q=湖南")
        expect(hit!).not.toContain("month=")
      },
      { timeout: 2000 },
    )
    expect(screen.getByText("搜索跨越全部月份，期间已暂停")).toBeInTheDocument()
  })

  it("同步台账失败：toast 给出服务端原因，按钮恢复可点", async () => {
    syncBody = { ok: false, error: "NC 未连接" }
    const user = userEvent.setup()
    render(<LedgerView initial={initial} />)

    await user.click(screen.getByRole("button", { name: "同步台账" }))
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("NC 未连接"))
    expect(screen.getByRole("button", { name: "同步台账" })).toBeEnabled()
    expect(screen.queryByText("同步中…")).toBeNull()
  })

  it("归档列由 Button 承载，保留标题与可用状态", async () => {
    render(<LedgerView initial={initial} />)

    const archive = await screen.findByRole("button", { name: "未归档" })
    expect(archive).toHaveAttribute("data-slot", "button")
    expect(archive).toHaveAttribute("title", "查看或上传附件")
    expect(archive).toBeEnabled()
  })

  it("同步台账成功：轮询到结束提示已同步并刷新当前列表", async () => {
    const user = userEvent.setup()
    render(<LedgerView initial={initial} />)

    await user.click(screen.getByRole("button", { name: "同步台账" }))
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("台账已同步"), {
      timeout: 4000,
    })
    await waitFor(() =>
      expect(callUrls().some((u) => u.startsWith("/api/ledger/contracts?"))).toBe(true),
    )
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) => String(input) === "/api/ledger/sync" && init?.method === "POST",
      ),
    ).toBe(true)
  })
})
