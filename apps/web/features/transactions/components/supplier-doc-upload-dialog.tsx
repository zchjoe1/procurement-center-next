"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { FileTextIcon, PlusIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"

import type { OcrField } from "@/lib/cert-ocr"

/**
 * 供应商资质上传 Dialog（写操作第二个试点，仅 admin 显示）。
 *
 * 流程：选文件 → 「开始上传」→ 读取字段（/docs/ocr 异步任务，图片/扫描件送视觉模型、
 * PDF 文字层走文本模型）→ 按识别到的供应商名称自动关联 → multipart 写库（/docs）。
 * 不展示供应商选择框，也不提供手动填写；识别不出或匹配不到供应商时明确报错。
 * 外壳用标准 Dialog 卡片壳，上传区按 ReUI c-file-upload-3 的虚线拖拽条。
 */

const ALLOWED_EXT = [".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp"]
const MAX_BYTES = 20 * 1024 * 1024

type OcrTaskResult = {
  ok: boolean
  status?: string
  fields?: OcrField[]
  message?: string
  error?: string
}

export type SupplierOption = { id: string; name: string }

/** 归一化供应商名称：去空白与括号差异，容忍 OCR 常见排版噪声。 */
function normalizeName(value: string): string {
  return String(value ?? "")
    .replace(/[\s\u3000()（）]/g, "")
    .toLowerCase()
}

/** 两名称是否只差 1 次编辑（替换/插入/删除），用于容忍 OCR 单字误差。 */
function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  let j = 0
  let edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++
      j++
      continue
    }
    if (++edits > 1) return false
    if (a.length === b.length) {
      i++
      j++
    } else if (a.length > b.length) {
      i++
    } else {
      j++
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1
}

/** 按识别到的供应商名称匹配库内供应商；仅唯一命中才关联（含单字 OCR 容错）。 */
export function matchSupplier(
  raw: string,
  options: SupplierOption[]
): { option: SupplierOption; bySimilarity: boolean } | null {
  const key = normalizeName(raw)
  if (!key) return null
  const exact = options.find((item) => normalizeName(item.name) === key)
  if (exact) return { option: exact, bySimilarity: false }
  // 过短的片段（如「有限公司」）易误关联，仅对足够长的名称做包含/相似匹配。
  if (key.length < 6) return null
  const hits = options.filter((item) => {
    const name = normalizeName(item.name)
    return name.includes(key) || key.includes(name)
  })
  if (hits.length === 1) return { option: hits[0], bySimilarity: false }
  if (hits.length > 1) return null
  const near = options.filter((item) => {
    const name = normalizeName(item.name)
    return name.length >= 6 && withinOneEdit(key, name)
  })
  return near.length === 1 ? { option: near[0], bySimilarity: true } : null
}

/** 兼容旧调用与测试：只返回命中的供应商。 */
export function matchSupplierByName(
  raw: string,
  options: SupplierOption[]
): SupplierOption | null {
  return matchSupplier(raw, options)?.option ?? null
}

function validateFile(file: File): string | null {
  const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase()
  if (!ALLOWED_EXT.includes(ext)) return "仅支持 PDF / JPG / PNG / GIF / WEBP"
  if (file.size > MAX_BYTES) return "文件超过 20 MB，请压缩后重试"
  return null
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function sleepWithSignal(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"))
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException("Aborted", "AbortError"))
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    signal.addEventListener("abort", onAbort, { once: true })
  })
}

/** 扫描件 PDF → 前 3 页渲染并纵向拼成一张 JPEG（送视觉模型，无需新增依赖）。 */
async function renderScannedPdf(
  doc: import("pdfjs-dist").PDFDocumentProxy
): Promise<string> {
  const MAX_PAGES = 3
  const MAX_WIDTH = 1200
  const canvases: HTMLCanvasElement[] = []
  try {
    for (let i = 1; i <= Math.min(doc.numPages, MAX_PAGES); i++) {
      const page = await doc.getPage(i)
      const base = page.getViewport({ scale: 1 })
      const scale = Math.min(MAX_WIDTH / base.width, 2)
      const viewport = page.getViewport({ scale })
      const canvas = document.createElement("canvas")
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      const ctx = canvas.getContext("2d")
      if (!ctx) throw new Error("浏览器无法渲染 PDF 页面")
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvas, viewport }).promise
      canvases.push(canvas)
    }
  } catch (e) {
    throw new Error(
      `扫描件渲染失败（${e instanceof Error ? e.message : "未知错误"}），请换用更清晰的原件`
    )
  }
  const merged = document.createElement("canvas")
  merged.width = Math.max(...canvases.map((c) => c.width))
  merged.height = canvases.reduce((sum, c) => sum + c.height, 0)
  const ctx = merged.getContext("2d")
  if (!ctx) throw new Error("浏览器无法合成扫描件页面，请换用图片原件")
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, merged.width, merged.height)
  let y = 0
  for (const c of canvases) {
    ctx.drawImage(c, 0, y)
    y += c.height
  }
  const dataUrl = merged.toDataURL("image/jpeg", 0.85)
  if (dataUrl.length > 13.5 * 1024 * 1024) {
    throw new Error("扫描件转图后过大，请压缩后重试")
  }
  return dataUrl
}

/** 图片 → dataUrl；PDF → 有文字层走文字识别，扫描件渲染成图走视觉识别。 */
export async function preparePayload(file: File): Promise<
  { mode: "image"; dataUrl: string } | { mode: "text"; text: string }
> {
  if (file.type.startsWith("image/")) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error("读取图片失败"))
      reader.readAsDataURL(file)
    })
    return { mode: "image", dataUrl }
  }
  // PDF：浏览器侧 pdfjs 抽文字层；无文字层则在同页渲染成图送视觉模型。
  const pdfjs = await import("pdfjs-dist")
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"
  const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() })
  try {
    const doc = await loadingTask.promise
    const parts: string[] = []
    for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      parts.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "))
    }
    const text = parts.join("\n").replace(/\s+/g, " ").trim()
    if (text.length < 30) {
      return { mode: "image", dataUrl: await renderScannedPdf(doc) }
    }
    return { mode: "text", text }
  } finally {
    await loadingTask.destroy().catch(() => {})
  }
}

function SupplierDocUploadBody({
  supplierId,
  supplierName,
  supplierOptions,
  onUploaded,
  onClose,
}: {
  supplierId?: string
  supplierName?: string
  /** 独立入口传全量供应商，仅用于按识别名称自动关联，不渲染选择框。 */
  supplierOptions?: SupplierOption[]
  onUploaded?: () => void
  onClose: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const reqSeqRef = useRef(0)

  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [dragging, setDragging] = useState(false)

  const cancelUpload = useCallback(() => {
    reqSeqRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
  }, [])

  // 组件卸载（如关闭弹窗）时终止后台 OCR 轮询，防止旧响应污染新状态。
  useEffect(() => cancelUpload, [cancelUpload])

  // 后端任务只有 running / done / error，无阶段与百分比；此处只记真实等待秒数。
  useEffect(() => {
    if (!uploading) return
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [uploading])

  function close() {
    if (uploading) return
    cancelUpload()
    onClose()
  }

  function pickFile(next: File | null) {
    if (!next || uploading) return
    const error = validateFile(next)
    if (error) {
      toast.error(error)
      return
    }
    setFile(next)
  }

  async function startUpload() {
    if (!file) {
      toast.error("请先选择文件")
      return
    }
    const error = validateFile(file)
    if (error) {
      toast.error(error)
      return
    }
    cancelUpload()
    const controller = new AbortController()
    abortRef.current = controller
    const seq = reqSeqRef.current
    setElapsed(0)
    setUploading(true)
    try {
      const payload = await preparePayload(file)
      if (controller.signal.aborted || reqSeqRef.current !== seq) return
      // 抽屉模式已确定供应商；独立入口用 0 只识别，不做供应商绑定。
      const ocrId = supplierId ?? "0"
      const res = await fetch(`/api/suppliers/${ocrId}/docs/ocr`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      const started = (await res.json().catch(() => null)) as
        | { ok?: boolean; taskId?: string; error?: string }
        | null
      if (!res.ok || !started?.taskId) {
        throw new Error(started?.error || `提交读取失败（HTTP ${res.status}）`)
      }

      let result: OcrTaskResult | null = null
      for (let i = 0; i < 90; i++) {
        if (controller.signal.aborted || reqSeqRef.current !== seq) return
        const g = await fetch(
          `/api/suppliers/${ocrId}/docs/ocr?taskId=${encodeURIComponent(started.taskId)}`,
          { signal: controller.signal }
        )
        const polled = (await g.json().catch(() => null)) as OcrTaskResult | null
        if (!g.ok) {
          throw new Error(
            polled?.error || polled?.message || `读取状态查询失败（HTTP ${g.status}）`
          )
        }
        result = polled
        if (result?.status === "done") break
        if (result?.status === "error") throw new Error(result.message || "读取失败")
        await sleepWithSignal(1000, controller.signal)
      }
      if (controller.signal.aborted || reqSeqRef.current !== seq) return
      const fields = result?.fields?.[0]
      if (!fields) throw new Error("读取超时，请重试")

      let targetId = supplierId ?? ""
      let targetName = supplierName ?? ""
      let bySimilarity = false
      if (!supplierId) {
        const matched = matchSupplier(fields.supplier, supplierOptions ?? [])
        if (!matched) {
          throw new Error(
            fields.supplier
              ? `未匹配到供应商「${fields.supplier}」，请核对证件上的单位全称`
              : "未能从文件中识别出供应商名称，请换用更清晰的原件"
          )
        }
        targetId = matched.option.id
        targetName = matched.option.name
        bySimilarity = matched.bySimilarity
      }

      const body = new FormData()
      body.set("file", file)
      body.set("type", fields.type)
      body.set("name", fields.name)
      body.set("issuedDate", fields.issuedDate)
      body.set("expiryDate", fields.expiryDate)
      body.set("note", fields.note)
      body.set("docKind", fields.docKind)
      const saved = await fetch(`/api/suppliers/${targetId}/docs`, {
        method: "POST",
        body,
        signal: controller.signal,
      })
      const data = (await saved.json().catch(() => null)) as
        | {
            ok: boolean
            error?: string
            replaced?: { id: number; type: string; name: string; expiryDate: string }[]
          }
        | null
      if (!saved.ok || !data?.ok) throw new Error(data?.error || "上传失败")
      const replacedCount = data.replaced?.length ?? 0
      const kindLabel = fields.docKind === "survey" ? "过程资料" : "资质证件"
      toast.success(
        (supplierId
          ? `${kindLabel}已上传`
          : bySimilarity
            ? `已按相似名称关联到「${targetName}」并上传${kindLabel}`
            : `已关联「${targetName}」并上传${kindLabel}`) +
          (replacedCount ? `，已替换并删除 ${replacedCount} 条旧证` : "") +
          (fields.docKind === "survey"
            ? "，可在供应商档案抽屉「资质」页签查看"
            : "")
      )
      onUploaded?.()
      onClose()
    } catch (e) {
      if (
        controller.signal.aborted ||
        reqSeqRef.current !== seq ||
        (e instanceof DOMException && e.name === "AbortError")
      ) {
        return
      }
      toast.error(e instanceof Error ? e.message : "上传失败")
    } finally {
      if (reqSeqRef.current === seq) {
        abortRef.current = null
        setUploading(false)
        setElapsed(0)
      }
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>上传资质资料</DialogTitle>
        <DialogDescription>
          {supplierId
            ? `上传后自动读取字段并归到「${supplierName ?? ""}」；证照类替换同类型旧证，调查表等过程资料按原件标题保留。`
            : "上传后自动识别供应商名称并关联，无需手动选择；证照类替换同类型旧证，调查表等过程资料按原件标题保留。"}
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-3">
        <input
          ref={fileRef}
          type="file"
          accept={ALLOWED_EXT.join(",")}
          className="hidden"
          disabled={uploading}
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
        />
        <div
          onDragOver={(e) => {
            e.preventDefault()
            if (!uploading) setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            if (!uploading) pickFile(e.dataTransfer.files?.[0] ?? null)
          }}
          className={`flex flex-wrap items-center gap-3 rounded-md border border-dashed px-4 py-4 ${
            dragging ? "border-foreground bg-muted/50" : "border-border"
          }`}
        >
          <Button
            type="button"
            size="sm"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            <PlusIcon className="size-3.5" />
            选择文件
          </Button>
          <span className="text-xs text-muted-foreground">
            拖到此处，或点击选择 · PDF / 图片，≤ 20 MB
          </span>
        </div>

        {file ? (
          <div className="flex items-center gap-2 rounded-md bg-muted/60 px-3 py-2 text-xs">
            <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 truncate font-medium" title={file.name}>
              {file.name}
            </span>
            <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">
              {formatSize(file.size)}
            </span>
          </div>
        ) : null}

        {uploading ? (
          <div
            className="flex items-center justify-between text-xs text-muted-foreground"
            data-slot="read-progress"
          >
            <span className="flex items-center gap-2">
              <Spinner />
              正在识别并上传…
            </span>
            <span className="tabular-nums">已等待 {elapsed} 秒</span>
          </div>
        ) : null}
      </div>

      <DialogFooter>
        <span className="mr-auto text-xs text-muted-foreground">
          支持 PDF / JPG / PNG / GIF / WEBP
        </span>
        <Button type="button" variant="outline" onClick={close} disabled={uploading}>
          取消
        </Button>
        {uploading ? (
          <Button type="button" disabled>
            上传中…
          </Button>
        ) : file ? (
          <Button type="button" onClick={startUpload}>
            开始上传
          </Button>
        ) : null}
      </DialogFooter>
    </>
  )
}

export function SupplierDocUploadDialog({
  open,
  onOpenChange,
  supplierId,
  supplierName,
  supplierOptions,
  onUploaded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 抽屉模式：主体已固定，OCR 后直接归这家。 */
  supplierId?: string
  supplierName?: string
  /** 独立入口（如资质管理页）：传全部供应商供识别名称自动关联，不显示选择框。 */
  supplierOptions?: SupplierOption[]
  onUploaded?: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* z-[70] > 供应商 Sheet 的 z-50：Dialog 叠在抽屉之上，内容不被抽屉文字盖住。 */}
      <DialogContent className="z-[70] max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {open ? (
          <SupplierDocUploadBody
            key={supplierId ?? "standalone"}
            supplierId={supplierId}
            supplierName={supplierName}
            supplierOptions={supplierOptions}
            onUploaded={onUploaded}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
