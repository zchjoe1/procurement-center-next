import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  EMPTY_QUALITY_PAYLOAD,
  type QualityPayload,
} from "@/lib/quality-contract"

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}))
vi.mock("sonner", () => ({
  toast: {
    success: toastSuccess,
    error: toastError,
    loading: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}))

import { Chart } from "./chart"

const payload: QualityPayload = {
  available: true,
  year: "2026",
  months: [
    { key: "2026-10", batches: 100, pass: 95, fail: 5, rate: 95 },
    { key: "2026-11", batches: 120, pass: 117, fail: 3, rate: 97.5 },
  ],
  kpi: {
    scopeLabel: "2026 年",
    samples: 220,
    batches: 220,
    pass: 212,
    fail: 8,
    unknown: 0,
    rate: 96.36,
  },
  breakdown: {
    inflows: [
      { key: "material:盘条", label: "盘条", amount: 220, rate: 96.4, batches: 220 },
    ],
    outflows: [{ key: "reason:尺寸", label: "尺寸超差", amount: 5 }],
  },
  openingRate: 94,
  batches: [],
  batchTotal: 220,
  judgedTotal: 220,
  batchPage: 1,
  batchPageSize: 50,
  redline: { monthly: 220, batchList: 220, matched: true },
  lastImported: "2026-12-01 08:00:00",
  fetchedAt: "2026-12-01 09:00:00",
  source: "nc-lims",
}

beforeEach(() => {
  toastSuccess.mockReset()
  toastError.mockReset()
  Object.defineProperty(URL, "createObjectURL", {
    value: vi.fn(() => "blob:mock"),
    configurable: true,
    writable: true,
  })
  Object.defineProperty(URL, "revokeObjectURL", {
    value: vi.fn(),
    configurable: true,
    writable: true,
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("质量分析图（chart-21）", () => {
  it("用真实检测数据渲染：KPI 按数据窗口累计（212/220 → 96.4%），构成来自接口", () => {
    render(<Chart data={payload} />)

    expect(screen.getByText("质量分析")).toBeInTheDocument()
    expect(screen.getByText("近 12 个月合格率")).toBeInTheDocument()
    expect(screen.getAllByText("96.4%").length).toBeGreaterThan(0)
    expect(screen.getByText("批次净变化")).toBeInTheDocument()
    expect(screen.getByText("月均不合格")).toBeInTheDocument()
    expect(screen.getByText("最低点")).toBeInTheDocument()
    expect(screen.getByText("材料类别合格率")).toBeInTheDocument()
    expect(screen.getByText("盘条")).toBeInTheDocument()
    expect(screen.getByText("不合格原因")).toBeInTheDocument()
    expect(screen.getByText("尺寸超差")).toBeInTheDocument()
  })

  it("取数失败（available=false）：只显示加载失败，不回落演示数据", () => {
    render(<Chart data={{ ...EMPTY_QUALITY_PAYLOAD }} />)

    expect(screen.getByText("数据加载失败")).toBeInTheDocument()
    expect(screen.queryByText("批次净变化")).toBeNull()
    expect(screen.queryByText("材料类别合格率")).toBeNull()
  })

  it("更多操作 → 下载 CSV：导出当前窗口并提示", async () => {
    const user = userEvent.setup()
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {})
    render(<Chart data={payload} />)

    await user.click(screen.getByRole("button", { name: "更多操作" }))
    await user.click(await screen.findByRole("menuitem", { name: /下载 CSV/ }))

    const createObjectURL = URL.createObjectURL as unknown as ReturnType<typeof vi.fn>
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const blob = createObjectURL.mock.calls[0][0] as Blob
    expect(blob.type).toBe("text/csv")
    expect(anchorClick).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        "CSV 已下载",
        expect.objectContaining({ description: expect.stringContaining("质量分析-") }),
      ),
    )
  })
})
