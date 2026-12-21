import { render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { CertPayload } from "@/features/dashboard/ops-types"

import { SupplierCerts } from "./supplier-certs"

const payload: CertPayload = {
  rows: Array.from({ length: 6 }, (_, i) => ({
    id: i + 1,
    supplier: `供应商${i + 1}`,
    type: "ISO",
    name: "ISO9001",
    expiryDate: "2026-12-30",
    daysLeft: i - 2,
    designated: "定点",
  })),
  count: 6,
  expiredCount: 1,
  urgentCount: 3,
  fetchedAt: "2026-12-21T00:00:00.000Z",
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("首页资质到期卡（P2-4 服务端预取）", () => {
  it("有服务端预取数据时直接渲染，挂载后不再请求 /api/cert-alerts，且只展示前 4 行", () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    render(<SupplierCerts initial={payload} />)

    expect(screen.getByText("供应商1")).toBeInTheDocument()
    expect(screen.getByText("供应商4")).toBeInTheDocument()
    expect(screen.queryByText("供应商5")).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("预取失败（null）时回退客户端取数并渲染", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => payload }))
    vi.stubGlobal("fetch", fetchMock)

    render(<SupplierCerts initial={null} />)

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/cert-alerts", { cache: "no-store" })
    )
    expect(await screen.findByText("供应商1")).toBeInTheDocument()
  })
})
