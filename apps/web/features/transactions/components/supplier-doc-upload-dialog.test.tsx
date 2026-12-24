import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SupplierDocUploadDialog } from "./supplier-doc-upload-dialog"

const originalFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

describe("SupplierDocUploadDialog 标准弹窗外观", () => {
  it("用标准 Dialog 卡片壳与虚线拖拽上传区，不套 Frame", () => {
    render(
      <SupplierDocUploadDialog
        open
        onOpenChange={() => {}}
        supplierId="1"
        supplierName="锦州宏达新材料有限公司"
      />
    )
    expect(screen.getByText("上传资质证件")).toBeTruthy()
    expect(screen.getByText(/归到「锦州宏达新材料有限公司」/)).toBeTruthy()
    expect(screen.getByRole("button", { name: "选择文件" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "取消" })).toBeTruthy()
    expect(screen.getByText(/拖到此处/)).toBeTruthy()
    expect(screen.getByText(/支持 PDF \/ JPG \/ PNG \/ GIF \/ WEBP/)).toBeTruthy()
    expect(document.body.textContent).not.toContain("AI 识别")
    expect(document.body.textContent).not.toContain("AI 自动识别")
    expect(document.body.querySelector('[data-slot="dialog-content"]')).not.toBeNull()
    expect(document.body.querySelector('[data-slot="frame"]')).toBeNull()
  })

  it("选中文件后显示文件名与大小，并提供读取字段动作，无二次确认框", () => {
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
    expect(screen.getByRole("button", { name: "读取字段" })).toBeTruthy()
    expect(screen.queryByText(/确定要上传|确认上传/)).toBeNull()
  })

  it("独立入口显示供应商下拉；未选主体时禁止读取", () => {
    const options = [
      { id: "1", name: "锦州宏达新材料有限公司" },
      { id: "2", name: "自贡市银鑫化工有限责任公司" },
    ]
    render(<SupplierDocUploadDialog open onOpenChange={() => {}} supplierOptions={options} />)
    expect(screen.getByText("供应商")).toBeTruthy()
    expect(screen.getByText("选择供应商")).toBeTruthy()

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(["%PDF-1.4"], "营业执照.pdf", { type: "application/pdf" })
    fireEvent.change(input, { target: { files: [file] } })
    expect((screen.getByRole("button", { name: "读取字段" }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("独立入口默认带入供应商时显示归属且允许读取", () => {
    const options = [
      { id: "1", name: "锦州宏达新材料有限公司" },
      { id: "2", name: "自贡市银鑫化工有限责任公司" },
    ]
    render(
      <SupplierDocUploadDialog
        open
        onOpenChange={() => {}}
        supplierOptions={options}
        defaultSupplierId="2"
      />
    )
    expect(screen.getByText(/归到「自贡市银鑫化工有限责任公司」/)).toBeTruthy()

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(["%PDF-1.4"], "营业执照.pdf", { type: "application/pdf" })
    fireEvent.change(input, { target: { files: [file] } })
    expect((screen.getByRole("button", { name: "读取字段" }) as HTMLButtonElement).disabled).toBe(false)
  })

  it("支持跳过识别直接「手动填写」进入核对表单，避免无 Key 或扫描件死锁", () => {
    render(
      <SupplierDocUploadDialog
        open
        onOpenChange={() => {}}
        supplierId="1"
        supplierName="锦州宏达新材料有限公司"
      />
    )
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(["%PDF-1.4"], "营业执照副本.pdf", { type: "application/pdf" })
    fireEvent.change(input, { target: { files: [file] } })

    fireEvent.click(screen.getByRole("button", { name: "手动填写" }))
    expect(screen.getByRole("button", { name: "确认上传" })).toBeTruthy()
    expect((screen.getByDisplayValue("营业执照副本") as HTMLInputElement).value).toBe("营业执照副本")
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
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const img = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "cert.png", {
      type: "image/png",
    })
    fireEvent.change(input, { target: { files: [img] } })
    fireEvent.click(screen.getByRole("button", { name: "读取字段" }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(2)
      expect(screen.getByRole("button", { name: "读取字段" })).toBeTruthy()
    })
  })
})
