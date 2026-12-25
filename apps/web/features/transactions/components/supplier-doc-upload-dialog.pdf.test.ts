// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"

const { render, getTextContent, getViewport, getPage, destroy } = vi.hoisted(() => {
  const render = vi.fn(() => ({ promise: Promise.resolve() }))
  const getTextContent = vi.fn(() => ({ items: [] as unknown[] }))
  const getViewport = vi.fn(() => ({ width: 595, height: 842 }))
  const getPage = vi.fn(() => ({ getViewport, getTextContent, render }))
  const destroy = vi.fn(() => Promise.resolve())
  return { render, getTextContent, getViewport, getPage, destroy }
})

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: () => ({
    promise: Promise.resolve({ numPages: 4, getPage }),
    destroy,
  }),
}))

import { preparePayload } from "./supplier-doc-upload-dialog"

const originalGetContext = HTMLCanvasElement.prototype.getContext
const originalToDataURL = HTMLCanvasElement.prototype.toDataURL

afterEach(() => {
  HTMLCanvasElement.prototype.getContext = originalGetContext
  HTMLCanvasElement.prototype.toDataURL = originalToDataURL
  vi.clearAllMocks()
})

function stubCanvas() {
  HTMLCanvasElement.prototype.getContext = vi.fn(
    () => ({ fillRect: vi.fn(), drawImage: vi.fn() })
  ) as unknown as typeof HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.toDataURL = vi.fn(
    () => "data:image/jpeg;base64,AAAA"
  )
}

describe("preparePayload PDF 识别路径", () => {
  it("无文字层扫描件渲染前 3 页并转成图片送视觉识别", async () => {
    stubCanvas()
    getTextContent.mockImplementation(() => ({ items: [] }))
    const file = new File(["%PDF-1.4"], "资质证明.pdf", { type: "application/pdf" })

    const payload = await preparePayload(file)

    expect(payload.mode).toBe("image")
    if (payload.mode === "image") {
      expect(payload.dataUrl).toBe("data:image/jpeg;base64,AAAA")
    }
    // 4 页先抽文字层判空，再渲染前 3 页
    expect(getPage).toHaveBeenCalledTimes(7)
    expect(render).toHaveBeenCalledTimes(3)
  })

  it("有文字层 PDF 仍走文字识别", async () => {
    stubCanvas()
    getTextContent.mockImplementation(() => ({
      items: [{ str: "营业执照".repeat(10) }],
    }))
    const file = new File(["%PDF-1.4"], "营业执照.pdf", { type: "application/pdf" })

    const payload = await preparePayload(file)

    expect(payload.mode).toBe("text")
    if (payload.mode === "text") {
      expect(payload.text).toContain("营业执照")
    }
    expect(render).not.toHaveBeenCalled()
  })
})
