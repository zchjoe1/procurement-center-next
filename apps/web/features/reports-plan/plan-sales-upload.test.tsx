import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { RebuildPlanData } from "./rebuild-plan-data"
import type { SalesPlanPreview } from "./sales-plan-2027"

const refresh = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}))

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

import { PlanReport } from "./plan-report"
import { PlanSalesUploadDialog } from "./plan-sales-upload-dialog"
import { toast } from "sonner"

const rebuildFixture: RebuildPlanData = {
  year: 2027,
  generatedAt: "2026-12-18T00:00:00.000Z",
  rows: [{
    no: 1, category: "碳钢盘条", code: "12010100000001", name: "盘条H08A", spec: "", unit: "吨",
    price: 3500, need: 20186.6, reserve: 0, total: 20186.6, stock: 0, qty: 20186.6,
    amount: 70653100, years: { 2026: 31865 }, source: "",
  }],
  categories: [{
    name: "碳钢盘条", qty: 20186.6, amount: 70653100, rows: 1, color: "sky",
    monthlyQty: 1682.22, monthlyAmount: 5887758.33,
    quarterlyQty: 5046.65, quarterlyAmount: 17663275,
  }],
  total: 70653100, detailTotal: 70653100, bTotal: 0,
  bridgeRows: 1, rawmatRows: 1, invoiceRows: 1,
}

const preview: SalesPlanPreview = {
  originalName: "2027年内销销售计划.xlsx",
  size: 147970,
  totalVolume: 102242.45,
  declaredTotal: 102242.45,
  defaultsUsed: true,
  categories: [],
  groups: [
    { key: "盘条H08A", product: "普通焊条 → 盘条H08A", category: "普通", volume: 28838, material: "盘条H08A", consumption: 0.7, target: 20186.6 },
    { key: "盘条H08A(Y)", product: "低氢焊条 → 盘条H08A(Y)", category: "低氢", volume: 47000, material: "盘条H08A(Y)", consumption: 0.7, target: 32900 },
    { key: "不锈钢丝", product: "不锈钢焊条 → 不锈钢丝", category: "不锈钢", volume: 5600, material: "不锈钢丝", consumption: 0.8, target: 4480 },
    { key: "碳钢钢带", product: "低合金钢药芯焊丝 → 碳钢钢带", category: "低合金钢药芯焊丝（本部产）", volume: 8990, material: "碳钢钢带", consumption: 0.8, target: 7192 },
    { key: "不锈钢钢带", product: "不锈钢药芯焊丝 → 不锈钢钢带", category: "不锈钢药芯焊丝", volume: 1289, material: "不锈钢钢带", consumption: 0.8, target: 1031.2 },
    { key: "有色金属", product: "有色焊丝 → 有色金属", category: "有色焊丝", volume: 636, material: "有色金属", consumption: 0.36, target: 228.96 },
    { key: "焊带", product: "焊带 → 加工原材料（焊带）", category: "焊带", volume: 288, material: "焊带", consumption: 1, target: 288 },
  ],
  unmapped: [
    { category: "铸铁", volume: 17.85 },
    { category: "纯镍", volume: 66.7 },
  ],
}

function mockPreviewResponse() {
  const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
    const form = init?.body as FormData
    const mode = form.get("mode")
    if (mode === "preview") {
      return { ok: true, json: async () => ({ ok: true, preview }) }
    }
    return { ok: true, json: async () => ({ ok: true, saved: {}, preview }) }
  })
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

beforeEach(() => {
  refresh.mockReset()
  vi.mocked(toast.success).mockReset()
  vi.mocked(toast.error).mockReset()
  vi.unstubAllGlobals()
})

describe("年度计划 · 上传销售计划入口与弹窗", () => {
  it("admin 且 2027 年时按钮显示在年份下拉与导出之间", async () => {
    render(<PlanReport initialData={rebuildFixture} canUpload />)
    await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
    const upload = screen.getByRole("button", { name: /上传销售计划/ })
    const exportBtn = screen.getByRole("button", { name: /导出 Excel/ })
    const yearSelect = screen.getByRole("combobox", { name: "计划年度" })
    expect(yearSelect.compareDocumentPosition(upload) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(upload.compareDocumentPosition(exportBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(yearSelect.compareDocumentPosition(exportBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("非 admin 不显示上传按钮，点击按钮打开弹窗", async () => {
    const { unmount } = render(<PlanReport initialData={rebuildFixture} />)
    await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
    expect(screen.queryByRole("button", { name: /上传销售计划/ })).not.toBeInTheDocument()
    unmount()

    mockPreviewResponse()
    render(<PlanReport initialData={rebuildFixture} canUpload />)
    await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
    const user = userEvent.setup()
    await user.click(screen.getByRole("button", { name: /上传销售计划/ }))
    const dialog = await screen.findByRole("dialog")
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByText("上传销售计划")).toBeInTheDocument()
  })

  it("切到非 2027 年时上传按钮隐藏", async () => {
    render(<PlanReport initialData={rebuildFixture} canUpload />)
    await waitFor(() => expect(screen.getByText("计划明细")).toBeInTheDocument())
    const user = userEvent.setup()
    await user.click(screen.getByRole("combobox", { name: "计划年度" }))
    const option = await screen.findByRole("option", { name: "2026 年" })
    await user.click(option)
    expect(screen.queryByRole("button", { name: /上传销售计划/ })).not.toBeInTheDocument()
  })

  it("选文件自动 preview 并显示组目标与未映射大类，确认后 save 并 refresh", async () => {
    const fetchMock = mockPreviewResponse()
    const onOpenChange = vi.fn()
    render(<PlanSalesUploadDialog open onOpenChange={onOpenChange} />)
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    const file = new File(["xlsx-bytes"], "2027年内销销售计划.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    fireEvent.change(screen.getByLabelText("销售计划文件"), { target: { files: [file] } })

    await waitFor(() => expect(screen.getByText("20,186.6")).toBeInTheDocument())
    expect(screen.getByText(/识别结果：2027年内销销售计划\.xlsx/)).toBeInTheDocument()
    expect(screen.getByText(/按内置默认的 7 组消耗量计算/)).toBeInTheDocument()
    expect(screen.getByText(/未参与自动计算：铸铁/)).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const firstForm = fetchMock.mock.calls[0][1]?.body as FormData
    expect(firstForm.get("mode")).toBe("preview")
    expect((firstForm.get("file") as File).name).toBe("2027年内销销售计划.xlsx")

    const confirm = screen.getByRole("button", { name: "确认并重算" })
    expect(confirm).toBeEnabled()
    fireEvent.click(confirm)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const secondForm = fetchMock.mock.calls[1][1]?.body as FormData
    expect(secondForm.get("mode")).toBe("save")
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1))
    expect(toast.success).toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("解析失败显示中文错误、确认按钮禁用；非 xlsx 文件本地拦截", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ ok: false, error: "「合计」行销量与各类销量之和不一致" }),
      })
    )
    render(<PlanSalesUploadDialog open onOpenChange={() => {}} />)
    const file = new File(["x"], "bad.xlsx")
    fireEvent.change(screen.getByLabelText("销售计划文件"), { target: { files: [file] } })
    expect(await screen.findByRole("alert")).toHaveTextContent("不一致")
    expect(screen.getByRole("button", { name: "确认并重算" })).toBeDisabled()

    const oldXls = new File(["x"], "old.xls")
    fireEvent.change(screen.getByLabelText("销售计划文件"), { target: { files: [oldXls] } })
    expect(await screen.findByRole("alert")).toHaveTextContent(/仅支持 \.xlsx/)
    expect(screen.getByRole("button", { name: "确认并重算" })).toBeDisabled()
  })

  it("上传区为隐藏 input + 自定义按钮/拖放区，拖放文件同样触发预览", async () => {
    const fetchMock = mockPreviewResponse()
    render(<PlanSalesUploadDialog open onOpenChange={() => {}} />)

    const input = screen.getByLabelText("销售计划文件")
    expect(input).toHaveAttribute("type", "file")
    expect(input).toHaveClass("hidden")
    expect(
      screen.getByRole("button", { name: /选择文件/ })
    ).toBeInTheDocument()

    const file = new File(["xlsx-bytes"], "2027年内销销售计划.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    fireEvent.drop(
      screen.getByText(/拖到此处，或点击选择/).closest("div")!,
      { dataTransfer: { files: [file] } }
    )

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(
      screen.getByText(/识别结果：2027年内销销售计划\.xlsx/)
    ).toBeInTheDocument()
  })
})
