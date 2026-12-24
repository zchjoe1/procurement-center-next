import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SupplierEditForm } from "./supplier-edit-form"
import type { AuditEvent } from "./data-types"

const refresh = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}))

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

type Supplier = NonNullable<AuditEvent["supplier"]>

const supplier: Supplier = {
  id: "64",
  name: "锦州惠仁新材料科技有限公司",
  grade: "A级",
  designated: "已定点",
  version: 3,
  certCount: 1,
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
}

function mockFetch(response: { status: number; body: unknown }) {
  const spy = vi.fn().mockResolvedValue({
    status: response.status,
    json: async () => response.body,
  })
  vi.stubGlobal("fetch", spy)
  return spy
}

beforeEach(() => {
  refresh.mockReset()
  vi.unstubAllGlobals()
})

describe("SupplierEditForm", () => {
  it("用真值预填 6 个字段，装在原生 Field/Input/Select 里", () => {
    render(<SupplierEditForm supplier={supplier} onSaved={() => {}} onCancel={() => {}} />)

    expect(screen.getByLabelText("分级")).toBeTruthy()
    expect(screen.getByLabelText("定点状态")).toBeTruthy()
    expect(screen.getByLabelText("联系人")).toHaveValue("王建阳")
    expect(screen.getByLabelText("电话")).toHaveValue("0813-1234567")
    expect(screen.getByLabelText("地址")).toHaveValue("辽宁省锦州市")
    expect(screen.getByLabelText("供货物资")).toHaveValue("钛铁")
    expect(screen.getByRole("button", { name: "保存" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "取消" })).toBeTruthy()
  })

  it("保存成功：PATCH 带 6 字段与 version，回调后刷新", async () => {
    const user = userEvent.setup()
    const fetchSpy = mockFetch({
      status: 200,
      body: {
        ok: true,
        supplier: { ...supplier, contact: "李四", phone: "13900001111", version: 4 },
      },
    })
    const onSaved = vi.fn()
    render(<SupplierEditForm supplier={supplier} onSaved={onSaved} onCancel={() => {}} />)

    const contact = screen.getByLabelText("联系人")
    await user.clear(contact)
    await user.type(contact, "李四")
    const phone = screen.getByLabelText("电话")
    await user.clear(phone)
    await user.type(phone, "13900001111")
    await user.click(screen.getByRole("button", { name: "保存" }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(onSaved.mock.calls[0][0]).toMatchObject({ phone: "13900001111" })
    expect(refresh).toHaveBeenCalled()
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("/api/suppliers/64")
    expect(init.method).toBe("PATCH")
    const body = JSON.parse(String(init.body)) as Record<string, unknown>
    expect(body).toMatchObject({
      category: "A",
      status: "已定点",
      contact: "李四",
      phone: "13900001111",
      address: "辽宁省锦州市",
      materials: "钛铁",
      version: 3,
    })
  })

  it("409 冲突：不退出编辑，表单回填服务端最新值", async () => {
    const user = userEvent.setup()
    mockFetch({
      status: 409,
      body: {
        ok: false,
        conflict: true,
        error: "该供应商已被其他人修改，已刷新最新数据，请重试",
        supplier: { ...supplier, contact: "赵六", phone: "0813-9999999", version: 5 },
      },
    })
    const onSaved = vi.fn()
    render(<SupplierEditForm supplier={supplier} onSaved={onSaved} onCancel={() => {}} />)

    const contact = screen.getByLabelText("联系人")
    await user.clear(contact)
    await user.type(contact, "李四")
    await user.click(screen.getByRole("button", { name: "保存" }))

    await waitFor(() => expect(screen.getByLabelText("联系人")).toHaveValue("赵六"))
    expect(screen.getByLabelText("电话")).toHaveValue("0813-9999999")
    expect(onSaved).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalled()
  })

  it("503 未开启写操作：提示但不退出编辑", async () => {
    const user = userEvent.setup()
    mockFetch({
      status: 503,
      body: {
        ok: false,
        error: "供应商编辑功能尚未开启（需设置 ALLOW_SUPPLIER_WRITES=1）",
      },
    })
    const onSaved = vi.fn()
    render(<SupplierEditForm supplier={supplier} onSaved={onSaved} onCancel={() => {}} />)

    await user.click(screen.getByRole("button", { name: "保存" }))
    await waitFor(() => expect(onSaved).not.toHaveBeenCalled())
    expect(screen.getByRole("button", { name: "保存" })).toBeTruthy()
  })
})
