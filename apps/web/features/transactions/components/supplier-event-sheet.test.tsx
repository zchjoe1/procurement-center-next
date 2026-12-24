import { fireEvent, render, screen, waitFor } from "@testing-library/react"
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
