import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { AuditEvent } from "./data-types"
import { SupplierCompactList } from "./supplier-cards-view"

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
  },
} as unknown as AuditEvent

describe("SupplierCompactList", () => {
  it("keeps each supplier row clickable with its event id", () => {
    const onOpen = vi.fn()
    render(<SupplierCompactList events={[event]} onOpen={onOpen} />)

    const row = screen.getByRole("button", {
      name: /锦州惠仁新材料科技有限公司/,
    })
    expect(row).toHaveAttribute("data-slot", "button")
    fireEvent.click(row)
    expect(onOpen).toHaveBeenCalledWith("supplier-64")
  })
})
