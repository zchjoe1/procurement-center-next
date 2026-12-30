import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  SupplierDocUploadDialog,
  matchSupplier,
  matchSupplierByName,
} from "./supplier-doc-upload-dialog"

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

const originalFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

const png = () =>
  new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "cert.png", {
    type: "image/png",
  })

const options = [
  { id: "1", name: "锦州宏达新材料有限公司" },
  { id: "2", name: "自贡市银鑫化工有限责任公司" },
]

function ocrResponse(supplier: string, type = "营业执照") {
  return {
    ok: true,
    status: "done",
    fields: [
      {
        supplier,
        type,
        name: "营业执照",
        issuedDate: "2023-06-01",
        expiryDate: "2027-06-01",
        note: "",
        docKind: "cert",
      },
    ],
  }
}

function mockUploadFlow(ocr: Record<string, unknown>) {
  return vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, taskId: "task-1" }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ocr,
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    })
}

describe("SupplierDocUploadDialog 标准弹窗", () => {
  it("标准 Dialog 卡片壳与虚线拖拽区，无供应商选择框、无手动填写、无读取字段", () => {
    render(
      <SupplierDocUploadDialog
        open
        onOpenChange={() => {}}
        supplierOptions={options}
      />
    )
    expect(screen.getByText("上传资质资料")).toBeTruthy()
    expect(screen.getByText(/自动识别供应商名称并关联/)).toBeTruthy()
    expect(screen.getByText(/调查表等过程资料按原件标题保留/)).toBeTruthy()
    expect(screen.getByRole("button", { name: "选择文件" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "取消" })).toBeTruthy()
    expect(screen.getByText(/拖到此处/)).toBeTruthy()
    expect(screen.getByText(/支持 PDF \/ JPG \/ PNG \/ GIF \/ WEBP/)).toBeTruthy()
    expect(screen.queryByLabelText("供应商")).toBeNull()
    expect(screen.queryByRole("button", { name: "手动填写" })).toBeNull()
    expect(screen.queryByRole("button", { name: "读取字段" })).toBeNull()
    expect(document.body.querySelector('[data-slot="dialog-content"]')).not.toBeNull()
    expect(document.body.querySelector('[data-slot="frame"]')).toBeNull()
  })

  it("选中文件后显示文件名与大小，提供「开始上传」，无二次确认", () => {
    render(
      <SupplierDocUploadDialog
        open
        onOpenChange={() => {}}
        supplierId="1"
        supplierName="锦州宏达新材料有限公司"
      />
    )
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(["%PDF-1.4"], "营业执照_锦州宏达.pdf", { type: "application/pdf" })
    fireEvent.change(input, { target: { files: [file] } })

    expect(screen.getByText("营业执照_锦州宏达.pdf")).toBeTruthy()
    expect(screen.getByRole("button", { name: "开始上传" })).toBeTruthy()
    expect(screen.queryByText(/确定要上传|确认上传/)).toBeNull()
  })

  it("抽屉模式：识别后直接写库到当前供应商，不弹核对表单", async () => {
    const fetchSpy = mockUploadFlow(ocrResponse("其他公司"))
    globalThis.fetch = fetchSpy as unknown as typeof fetch
    const onUploaded = vi.fn()
    const onOpenChange = vi.fn()

    render(
      <SupplierDocUploadDialog
        open
        onOpenChange={onOpenChange}
        supplierId="1"
        supplierName="锦州宏达新材料有限公司"
        onUploaded={onUploaded}
      />
    )
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [png()] },
    })
    fireEvent.click(screen.getByRole("button", { name: "开始上传" }))

    await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1))
    expect(fetchSpy.mock.calls[0][0]).toContain("/api/suppliers/1/docs/ocr")
    expect(fetchSpy.mock.calls[2][0]).toContain("/api/suppliers/1/docs")
    expect(screen.queryByText("请核对以下字段后确认")).toBeNull()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("独立入口：按识别到的供应商名称自动关联并写库", async () => {
    const fetchSpy = mockUploadFlow(ocrResponse("自贡市银鑫化工有限责任公司"))
    globalThis.fetch = fetchSpy as unknown as typeof fetch
    const onUploaded = vi.fn()

    render(
      <SupplierDocUploadDialog
        open
        onOpenChange={() => {}}
        supplierOptions={options}
        onUploaded={onUploaded}
      />
    )
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [png()] },
    })
    fireEvent.click(screen.getByRole("button", { name: "开始上传" }))

    await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1))
    expect(fetchSpy.mock.calls[0][0]).toContain("/api/suppliers/0/docs/ocr")
    expect(fetchSpy.mock.calls[2][0]).toContain("/api/suppliers/2/docs")
  })

  it("识别名称匹配不到供应商时明确报错，不写库", async () => {
    const fetchSpy = mockUploadFlow(ocrResponse("未登记的新公司"))
    globalThis.fetch = fetchSpy as unknown as typeof fetch

    render(
      <SupplierDocUploadDialog
        open
        onOpenChange={() => {}}
        supplierOptions={options}
      />
    )
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [png()] },
    })
    fireEvent.click(screen.getByRole("button", { name: "开始上传" }))

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2))
    expect(fetchSpy.mock.calls.length).toBe(2)
    expect(screen.getByRole("button", { name: "开始上传" })).toBeTruthy()
  })

  it("轮询 OCR 返回非 2xx 时立刻短路报错，不空转 90 次", async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, taskId: "task-1" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ ok: false, error: "服务异常" }),
      })
    globalThis.fetch = fetchSpy as unknown as typeof fetch

    render(
      <SupplierDocUploadDialog
        open
        onOpenChange={() => {}}
        supplierId="1"
        supplierName="锦州宏达新材料有限公司"
      />
    )
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [png()] },
    })
    fireEvent.click(screen.getByRole("button", { name: "开始上传" }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(2)
      expect(screen.getByRole("button", { name: "开始上传" })).toBeTruthy()
    })
  })
})

describe("SupplierDocUploadDialog 单入口自动归类", () => {
  it("调查表识别为 survey 时按原件标题写库，并提示去供应商抽屉查看", async () => {
    vi.mocked(toast.success).mockClear()
    const fetchSpy = mockUploadFlow({
      ok: true,
      status: "done",
      fields: [
        {
          supplier: "锦州宏达新材料有限公司",
          type: "供方质保能力调查评价表",
          name: "供方质保能力调查表（生产企业）.pdf",
          issuedDate: "",
          expiryDate: "",
          note: "",
          docKind: "survey",
        },
      ],
    })
    globalThis.fetch = fetchSpy as unknown as typeof fetch
    const onUploaded = vi.fn()

    render(
      <SupplierDocUploadDialog
        open
        onOpenChange={() => {}}
        supplierId="1"
        supplierName="锦州宏达新材料有限公司"
        onUploaded={onUploaded}
      />
    )
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [png()] },
    })
    fireEvent.click(screen.getByRole("button", { name: "开始上传" }))

    await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1))
    const body = fetchSpy.mock.calls[2][1]?.body as FormData
    expect(body.get("docKind")).toBe("survey")
    expect(body.get("name")).toBe("供方质保能力调查表（生产企业）.pdf")
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining("过程资料已上传"))
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining("供应商档案抽屉"))
  })
})

describe("matchSupplierByName", () => {
  it("精确匹配、容忍空白与括号差异，歧义不猜", () => {
    expect(matchSupplierByName("锦州宏达新材料有限公司", options)?.id).toBe("1")
    expect(matchSupplierByName(" 自贡市银鑫化工 有限责任公司 ", options)?.id).toBe("2")
    expect(matchSupplierByName("锦州宏达新材料（有限公司）", options)?.id).toBe("1")
    expect(matchSupplierByName("有限公司", options)).toBeNull()
    expect(matchSupplierByName("未知公司", options)).toBeNull()
  })

  it("仅唯一命中时容忍 1 个 OCR 错字，并标记相似关联", () => {
    const list = [
      { id: "19", name: "成都核八五七新材料有限公司" },
      { id: "20", name: "成都锦淳金属材料有限公司" },
    ]
    expect(matchSupplier("成都栋八五七新材料有限公司", list)).toEqual({
      option: list[0],
      bySimilarity: true,
    })
    expect(matchSupplier("成都核八五七新材料有限公司", list)).toEqual({
      option: list[0],
      bySimilarity: false,
    })
    expect(matchSupplier("成都核八五七新材抖有限公司有限", list)).toBeNull()
  })
})
