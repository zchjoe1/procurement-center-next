"use client"

/**
 * 标准文件自动识别 —— 浏览器侧准备 + 轮询（配合 /api/standards/extract 异步任务）。
 *
 * - 图片：FileReader 转 dataURL，直接送视觉模型。
 * - DOCX：FileReader 转 dataURL，服务端确定性还原 Word 表格（不调模型）。
 * - PDF：pdfjs 先抽全文文本（文本层可用的电子版走文本模型，快且稳）；
 *   无文本层（扫描件）则把首页渲染成 JPEG 送视觉模型（与老栈「首页转图」同口径，
 *   但渲染在浏览器侧完成，服务端不需要 canvas 依赖）。
 */

export type ExtractResult = {
  fields: Record<string, string>
  raw: string
  method: string
}

const TEXT_MIN_CHARS = 200
const MAX_PDF_PAGES = 30
const RENDER_TARGET_WIDTH = 1600

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error("读取文件失败"))
    reader.readAsDataURL(file)
  })
}

type PdfModule = typeof import("pdfjs-dist")

let pdfPromise: Promise<PdfModule> | null = null
async function loadPdfjs(): Promise<PdfModule> {
  if (!pdfPromise) {
    pdfPromise = import("pdfjs-dist").then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"
      return mod
    })
  }
  return pdfPromise
}

/** PDF → 识别载荷：优先全文文本；无文本层退回首页渲染图。 */
async function pdfToPayload(file: File): Promise<
  { mode: "text"; text: string } | { mode: "image"; dataUrl: string }
> {
  const pdfjs = await loadPdfjs()
  const data = await file.arrayBuffer()
  const loadingTask = pdfjs.getDocument({ data })
  try {
    const doc = await loadingTask.promise
    const parts: string[] = []
    const pageCount = Math.min(doc.numPages, MAX_PDF_PAGES)
    for (let i = 1; i <= pageCount; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      parts.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "))
    }
    const text = parts.join("\n").replace(/\s+/g, " ").trim()
    if (text.length >= TEXT_MIN_CHARS) {
      return { mode: "text", text }
    }
    // 扫描件：首页渲染成图（宽度约 1600px，保证表格数字可辨）
    const page = await doc.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const scale = Math.min(3, RENDER_TARGET_WIDTH / base.width)
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement("canvas")
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("无法创建画布渲染 PDF 首页")
    await page.render({ canvas, canvasContext: ctx, viewport }).promise
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9)
    return { mode: "image", dataUrl }
  } finally {
    await loadingTask.destroy().catch(() => {})
  }
}

async function startExtract(
  payload:
    | { mode: "image"; dataUrl: string }
    | { mode: "docx"; dataUrl: string }
    | { mode: "text"; text: string }
): Promise<string> {
  const resp = await fetch("/api/standards/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
  const data = (await resp.json()) as { ok: boolean; taskId?: string; error?: string }
  if (!data.ok || !data.taskId) throw new Error(data.error || "提交识别任务失败")
  return data.taskId
}

async function pollExtract(taskId: string, initialDelayMs = 2000): Promise<ExtractResult> {
  const deadline = Date.now() + 200_000 // 与服务端视觉 180s 上限对齐，留轮询余量
  let delayMs = initialDelayMs
  while (Date.now() < deadline) {
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs))
    delayMs = 2000
    const resp = await fetch(`/api/standards/extract?taskId=${encodeURIComponent(taskId)}`)
    if (!resp.ok) throw new Error("查询识别状态失败")
    const data = (await resp.json()) as {
      ok: boolean
      status: "running" | "done" | "error"
      fields?: Record<string, string>
      raw?: string
      method?: string
      message?: string
    }
    if (data.status === "done" && data.fields) {
      return { fields: data.fields, raw: data.raw || "", method: data.method || "" }
    }
    if (data.status === "error") throw new Error(data.message || "识别失败")
  }
  throw new Error("识别超时，请重试或手工填写")
}

/** 选完文件一键识别：内部自动决定图片/文本通道。 */
export async function extractStandard(file: File): Promise<ExtractResult> {
  const ext = (file.name.split(".").pop() || "").toLowerCase()
  const payload =
    ext === "docx"
      ? ({ mode: "docx" as const, dataUrl: await fileToDataUrl(file) })
      : ext === "pdf"
        ? await pdfToPayload(file)
        : { mode: "image" as const, dataUrl: await fileToDataUrl(file) }
  const taskId = await startExtract(payload)
  // DOCX 服务端几毫秒内同步完成，首次轮询不白等 2 秒。
  return pollExtract(taskId, payload.mode === "docx" ? 0 : 2000)
}
