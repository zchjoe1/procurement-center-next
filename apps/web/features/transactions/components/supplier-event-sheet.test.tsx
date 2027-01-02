import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SupplierEventSheet, type EventSheetProps } from "./supplier-event-sheet"
import type { AuditEvent } from "./data-types"

const refresh = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}))

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

const event = {
  id: "supplier-64",
  at: "2026-12-07T00:00:00.000Z",
  actorId: "usr_admin",
  action: "supplier",
  category: "supplier",
  resource: "supplier",
  environment: "production",
  source: "manual",
  ip: "",
  authMethod: "session",
  sessionId: "",
  requestId: "",
  traceId: "",
  outcome: "success",
  summary: "锦州惠仁新材料科技有限公司",
  supplier: {
    id: "64",
    name: "锦州惠仁新材料科技有限公司",
    grade: "A级",
    designated: "已定点",
    version: 3,
    certCount: 0,
    visitCount: 0,
    expiringSoon: 0,
    contact: "王建阳",
    phone: "0813-1234567",
    address: "辽宁省锦州市",
    materials: "钛铁",
    createdAt: "2026-12-07T00:00:00.000Z",
    yearSupplyCents: 0,
    yearInvoiceCount: 0,
    yearMaterials: [],
    yearMaterialAmounts: [],
    yearTotals: [],
    certs: [],
    visits: [],
  },
} as unknown as AuditEvent

function makeProps(overrides: Partial<EventSheetProps> = {}): EventSheetProps {
  return {
    event,
    open: true,
    onOpenChange: vi.fn(),
    index: 0,
    total: 1,
    onStep: vi.fn(),
    events: [event],
    onOpenEvent: vi.fn(),
    onToggleReview: vi.fn(),
    onResourceHistory: vi.fn(),
    form: null,
    nextEntryNumber: 1,
    onEdit: vi.fn(),
    onSaveEntry: vi.fn(),
    onCancelEntry: vi.fn(),
    canEditSupplier: true,
    finalFocus: () => true,
    ...overrides,
  }
}

function mockFetch(status: number, body: unknown) {
  const spy = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
  vi.stubGlobal("fetch", spy)
  return spy
}

beforeEach(() => {
  refresh.mockReset()
  vi.unstubAllGlobals()
})

describe("SupplierEventSheet 删除回调", () => {
  it("删除成功后回调供应商 id，并刷新 RSC 的 KPI", async () => {
    const spy = mockFetch(200, { ok: true })
    const onSupplierDeleted = vi.fn()
    render(<SupplierEventSheet {...makeProps({ onSupplierDeleted })} />)

    fireEvent.click(screen.getByRole("button", { name: "删除" }))
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }))

    await waitFor(() => {
      expect(onSupplierDeleted).toHaveBeenCalledWith("64")
    })
    expect(spy).toHaveBeenCalledWith("/api/suppliers/64", { method: "DELETE" })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("409 拒绝时不触发移除回调，避免列表误删", async () => {
    mockFetch(409, { ok: false, error: "该供应商关联 1 张资质，不能删除" })
    const onSupplierDeleted = vi.fn()
    render(<SupplierEventSheet {...makeProps({ onSupplierDeleted })} />)

    fireEvent.click(screen.getByRole("button", { name: "删除" }))
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }))

    await waitFor(() => {
      expect(screen.getByText(/不能删除/)).toBeTruthy()
    })
    expect(onSupplierDeleted).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe("SupplierSheetBody 资质页签", () => {
  it("证书与过程资料分卡展示，仅保留一个「上传资料」入口", () => {
    const detailEvent = {
      ...event,
      supplier: {
        ...event.supplier,
        certCount: 2,
        certs: [
          {
            id: 47,
            type: "营业执照",
            name: "营业执照",
            certNo: "",
            expiryDate: "2029-09-30",
            expired: false,
            expiring: false,
            filename: "suppliers/成渝钒钛/营业执照.pdf",
          },
        ],
        surveys: [
          {
            id: 49,
            type: "供方质保能力调查评价表",
            name: "供方质保能力调查表（生产企业）.pdf",
            filename: "suppliers/成渝钒钛/供方质保能力调查表（生产企业）.pdf",
          },
        ],
      },
    } as unknown as AuditEvent
    render(<SupplierEventSheet {...makeProps({ event: detailEvent, events: [detailEvent] })} />)
    fireEvent.click(screen.getByRole("tab", { name: /资质/ }))

    expect(screen.getAllByRole("button", { name: "上传资料" })).toHaveLength(1)
    expect(screen.queryByRole("button", { name: "上传证件" })).toBeNull()
    expect(screen.getByText("资质证件")).toBeTruthy()
    expect(screen.getAllByText("过程资料").length).toBeGreaterThan(0)
    expect(screen.queryByText(/原件已归档/)).toBeNull()
    expect(screen.getByText("供方质保能力调查表（生产企业）.pdf")).toBeTruthy()
    expect(
      screen.getByRole("link", { name: "查看 供方质保能力调查表（生产企业）.pdf 原件" })
    ).toHaveAttribute("href", "/api/suppliers/64/docs/49/file")
  })

  it("无过程资料时不显示过程资料卡", () => {
    render(<SupplierEventSheet {...makeProps()} />)
    fireEvent.click(screen.getByRole("tab", { name: /资质/ }))

    expect(screen.getByRole("button", { name: "上传资料" })).toBeTruthy()
    expect(screen.queryByText("过程资料")).toBeNull()
  })
})

describe("SupplierSheetBody 开票抬头 Autocomplete", () => {
  function mockAliasCandidates(
    candidates: {
      name: string
      cents: number
      docs: number
      hasProfile: boolean
    }[]
  ) {
    const spy = vi.fn().mockImplementation(
      async (_url: string, init?: RequestInit) => {
        if (init?.method === "POST") {
          return { ok: true, status: 200, json: async () => ({ ok: true }) }
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, aliases: [], candidates }),
        }
      }
    )
    vi.stubGlobal("fetch", spy)
    return spy
  }

  it("候选展示已有档案，输入过滤后点击关联会提交所选抬头", async () => {
    const user = userEvent.setup()
    const spy = mockAliasCandidates([
      {
        name: "锦州惠仁新材料科技有限公司",
        cents: 123400,
        docs: 2,
        hasProfile: true,
      },
      {
        name: "锦州惠仁代理有限公司",
        cents: 5000,
        docs: 1,
        hasProfile: false,
      },
    ])
    render(<SupplierEventSheet {...makeProps()} />)

    const input = await screen.findByLabelText("输入或选择开票抬头")
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith("/api/suppliers/64/aliases")
    )
    const trigger = screen.getByRole("button", { name: "展开开票抬头候选" })
    await user.click(trigger)
    expect(await screen.findAllByRole("option")).toHaveLength(2)
    await user.click(trigger)
    await waitFor(() =>
      expect(screen.queryAllByRole("option")).toHaveLength(0)
    )
    await user.click(input)
    expect(await screen.findAllByRole("option")).toHaveLength(2)
    expect(
      screen.getByRole("option", {
        name: /锦州惠仁新材料科技有限公司.*已有档案/,
      })
    ).toBeInTheDocument()

    await user.type(input, "代理")
    const option = await screen.findByRole("option", {
      name: /锦州惠仁代理有限公司/,
    })
    expect(screen.getAllByRole("option")).toHaveLength(1)
    await user.click(option)

    await waitFor(() => {
      const post = spy.mock.calls.find(
        (call) =>
          (call[1] as { method?: string } | undefined)?.method === "POST"
      )
      expect(post).toBeDefined()
      expect(String(post?.[0])).toBe("/api/suppliers/64/aliases")
      expect(JSON.parse(String((post?.[1] as { body?: string }).body))).toEqual(
        { alias: "锦州惠仁代理有限公司" }
      )
    })
  })

  it("候选最多显示 30 条，无匹配时显示空态", async () => {
    const user = userEvent.setup()
    mockAliasCandidates(
      Array.from({ length: 35 }, (_, index) => ({
        name: `候选抬头 ${index + 1}`,
        cents: 0,
        docs: 0,
        hasProfile: false,
      }))
    )
    render(<SupplierEventSheet {...makeProps()} />)

    const input = await screen.findByLabelText("输入或选择开票抬头")
    await waitFor(() =>
      expect(screen.queryByRole("option")).not.toBeInTheDocument()
    )
    await user.click(input)
    expect(await screen.findAllByRole("option")).toHaveLength(30)

    await user.type(input, "不存在")
    expect(
      await screen.findByText("无匹配抬头，可直接点「关联」新增")
    ).toBeInTheDocument()
    expect(screen.queryAllByRole("option")).toHaveLength(0)
  })

  it("供应质量卡显示材料等级分布（A2 C1），无等级时回退主体等级", () => {
    const withGrades = {
      ...event,
      supplier: {
        ...event.supplier,
        yearMaterials: ["钼铁", "金属铬", "金属铬(药)", "钒铁"],
        yearMaterialAmounts: [],
        materialGrades: {
          "钼铁": { grade: "A", year: 2026 },
          "金属铬": { grade: "A", year: 2026 },
          "金属铬(药)": { grade: "C", year: 2026 },
        },
      },
    } as unknown as AuditEvent
    render(<SupplierEventSheet {...makeProps({ event: withGrades })} />)
    fireEvent.click(screen.getByRole("tab", { name: /资质/ }))
    expect(screen.getByText("A2 C1")).toBeTruthy()
    expect(screen.getByText(/已定级 3 \/ 4 种/)).toBeTruthy()
    expect(screen.getAllByText("A级")).toHaveLength(2)
    expect(screen.getByText("C级")).toBeTruthy()
    // 主体等级是 A级，但分布含 C：卡片底色按短板取 destructive
    expect(
      screen.getByText("供应质量").closest("[class*='border-destructive/30']")
    ).not.toBeNull()
  })

  it("供应质量卡无材料等级时回退主体等级与主体色调", () => {
    render(<SupplierEventSheet {...makeProps({ event })} />)
    fireEvent.click(screen.getByRole("tab", { name: /资质/ }))
    expect(screen.getByText("A级")).toBeTruthy()
    expect(
      screen.getByText("供应质量").closest("[class*='border-success/30']")
    ).not.toBeNull()
  })
})