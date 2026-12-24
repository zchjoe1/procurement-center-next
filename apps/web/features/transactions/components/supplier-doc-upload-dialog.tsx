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
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import type { OcrField } from "@/lib/cert-ocr"

/**
 * 供应商资质上传 Dialog（写操作第二个试点，仅 admin 显示）。
 *
 * 流程：选文件 → 读取字段（/docs/ocr 异步任务，图片直接送视觉模型 / PDF 走文字层）
 * 或跳过识别直接「手动填写」 → 字段回填表单供确认/修正 → 确认后 multipart 写库（/docs）。
 * 外壳用标准 Dialog 卡片壳，上传区按 ReUI c-file-upload-3 的虚线拖拽条。
 */

const ALLOWED_EXT = [".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp"]
const MAX_BYTES = 20 * 1024 * 1024

const EMPTY: OcrField = {
  supplier: "",
  type: "",
  name: "",
  issuedDate: "",
  expiryDate: "",
  note: "",
  docKind: "cert",
}

type OcrTaskResult = {
  ok: boolean
  status?: string
  fields?: OcrField[]
  message?: string
  error?: string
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

/** 图片 → dataUrl；PDF → 文字层（扫描件无文字层则提示改用图片或手动填写）。 */
async function preparePayload(file: File): Promise<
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
  // PDF：浏览器侧 pdfjs 抽文字层（服务端不渲染扫描件）。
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
      throw new Error("该 PDF 没有文字层（扫描件），可改用图片上传或点击「手动填写」")
    }
    return { mode: "text", text }
  } finally {
    await loadingTask.destroy().catch(() => {})
  }
}

export type SupplierOption = { id: string; name: string }

function SupplierDocUploadBody({
  supplierId,
  supplierName,
  supplierOptions,
  defaultSupplierId,
  onUploaded,
  onClose,
}: {
  supplierId?: string
  supplierName?: string
  supplierOptions?: SupplierOption[]
  defaultSupplierId?: string
  onUploaded?: () => void
  onClose: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const reqSeqRef = useRef(0)

  const [file, setFile] = useState<File | null>(null)
  const [form, setForm] = useState<OcrField>(EMPTY)
  const [step, setStep] = useState<"pick" | "review" | "saving">("pick")
  const [recognizing, setRecognizing] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [selectedId, setSelectedId] = useState(defaultSupplierId ?? supplierId ?? "")

  const activeId = supplierOptions ? selectedId : supplierId ?? ""
  const activeName = supplierOptions
    ? supplierOptions.find((item) => item.id === selectedId)?.name ?? ""
    : supplierName ?? ""

  const cancelRecognition = useCallback(() => {
    reqSeqRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
  }, [])

  // 组件卸载（如关闭弹窗）时终止后台 OCR 轮询，防止旧响应污染新状态。
  useEffect(() => cancelRecognition, [cancelRecognition])

  // 后端任务只有 running / done / error，无阶段与百分比；此处只记真实等待秒数。
  useEffect(() => {
    if (!recognizing) return
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [recognizing])

  function reset() {
    cancelRecognition()
    setFile(null)
    setForm(EMPTY)
    setStep("pick")
    setRecognizing(false)
    setElapsed(0)
    setDragging(false)
    if (fileRef.current) fileRef.current.value = ""
  }

  function close() {
    if (step === "saving") return
    cancelRecognition()
    onClose()
  }

  function set<K extends keyof OcrField>(key: K, value: OcrField[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function pickFile(next: File | null) {
    if (!next) return
    const error = validateFile(next)
    if (error) {
      toast.error(error)
      return
    }
    setFile(next)
  }

  function enterManualReview() {
    if (!activeId) {
      toast.error("请先选择供应商")
      return
    }
    if (!file) {
      toast.error("请先选择文件")
      return
    }
    const error = validateFile(file)
    if (error) {
      toast.error(error)
      return
    }
    cancelRecognition()
    setRecognizing(false)
    setElapsed(0)
    const fallbackName = file.name.replace(/\.[^.]+$/, "").trim()
    setForm({ ...EMPTY, supplier: activeName, name: fallbackName })
    setStep("review")
  }

  async function recognize() {
    if (!activeId) {
      toast.error("请先选择供应商")
      return
    }
    if (!file) {
      toast.error("请先选择文件")
      return
    }
    const error = validateFile(file)
    if (error) {
      toast.error(error)
      return
    }
    cancelRecognition()
    const controller = new AbortController()
    abortRef.current = controller
    const seq = reqSeqRef.current
    setElapsed(0)
    setRecognizing(true)
    try {
      const payload = await preparePayload(file)
      if (controller.signal.aborted || reqSeqRef.current !== seq) return
      const res = await fetch(`/api/suppliers/${activeId}/docs/ocr`, {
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
          `/api/suppliers/${activeId}/docs/ocr?taskId=${encodeURIComponent(started.taskId)}`,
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
      if (!fields) throw new Error("读取超时，请重试或点击「手动填写」")
      setForm({ ...fields, supplier: activeName }) // 强制归当前供应商
      setStep("review")
      toast.success("字段已填入，请核对")
    } catch (e) {
      if (
        controller.signal.aborted ||
        reqSeqRef.current !== seq ||
        (e instanceof DOMException && e.name === "AbortError")
      ) {
        return
      }
      toast.error(e instanceof Error ? e.message : "读取失败，请点击「手动填写」")
    } finally {
      if (reqSeqRef.current === seq) {
        abortRef.current = null
        setRecognizing(false)
        setElapsed(0)
      }
    }
  }

  async function save() {
    if (!activeId) {
      toast.error("请先选择供应商")
      return
    }
    if (!file || (!form.type && !form.name)) {
      toast.error("请填写证书类型或名称")
      return
    }
    setStep("saving")
    try {
      const body = new FormData()
      body.set("file", file)
      body.set("type", form.type)
      body.set("name", form.name)
      body.set("issuedDate", form.issuedDate)
      body.set("expiryDate", form.expiryDate)
      body.set("note", form.note)
      body.set("docKind", form.docKind)
      const res = await fetch(`/api/suppliers/${activeId}/docs`, { method: "POST", body })
      const data = (await res.json()) as { ok: boolean; error?: string }
      if (!res.ok || !data.ok) throw new Error(data.error || "上传失败")
      toast.success("资质证件已上传")
      onUploaded?.()
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "上传失败")
      setStep("review")
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>上传资质证件</DialogTitle>
        <DialogDescription>
          上传后可自动读取字段，也可直接手动填写并确认。
          {activeName ? `归到「${activeName}」。` : ""}
        </DialogDescription>
      </DialogHeader>

      {supplierOptions ? (
        <Field>
          <FieldLabel htmlFor="supplier-doc-target">供应商</FieldLabel>
          <Select
            value={selectedId}
            onValueChange={(value) => {
              setSelectedId(value ?? "")
              reset()
            }}
          >
            <SelectTrigger id="supplier-doc-target" className="w-full">
              <SelectValue placeholder="选择供应商" />
            </SelectTrigger>
            <SelectContent>
              {supplierOptions.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}

      {step === "pick" ? (
        <div className="flex flex-col gap-3">
          <input
            ref={fileRef}
            type="file"
            accept={ALLOWED_EXT.join(",")}
            className="hidden"
            disabled={recognizing}
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />
          <div
            onDragOver={(e) => {
              e.preventDefault()
              if (!recognizing) setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              if (!recognizing) pickFile(e.dataTransfer.files?.[0] ?? null)
            }}
            className={`flex flex-wrap items-center gap-3 rounded-md border border-dashed px-4 py-4 ${
              dragging ? "border-foreground bg-muted/50" : "border-border"
            }`}
          >
            <Button
              type="button"
              size="sm"
              disabled={recognizing}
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

          {recognizing ? (
            <div
              className="flex items-center justify-between text-xs text-muted-foreground"
              data-slot="read-progress"
            >
              <span className="flex items-center gap-2">
                <Spinner />
                正在读取字段…
              </span>
              <span className="tabular-nums">已等待 {elapsed} 秒</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {step === "review" || step === "saving" ? (
        <div className="flex flex-col gap-3">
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
          <p className="text-xs text-muted-foreground">请核对以下字段后确认</p>
          <Field>
            <FieldLabel>类型</FieldLabel>
            <Input
              value={form.type}
              onChange={(e) => set("type", e.target.value)}
              placeholder="营业执照 / ISO9001 …"
            />
          </Field>
          <Field>
            <FieldLabel>名称</FieldLabel>
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel>发证日期</FieldLabel>
              <Input
                value={form.issuedDate}
                onChange={(e) => set("issuedDate", e.target.value)}
                placeholder="YYYY-MM-DD"
              />
            </Field>
            <Field>
              <FieldLabel>到期日期</FieldLabel>
              <Input
                value={form.expiryDate}
                onChange={(e) => set("expiryDate", e.target.value)}
                placeholder="YYYY-MM-DD"
              />
            </Field>
          </div>
          <Field>
            <FieldLabel>资料类别</FieldLabel>
            <Select
              value={form.docKind}
              onValueChange={(v) => set("docKind", v as OcrField["docKind"])}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cert">资质证件（有有效期）</SelectItem>
                <SelectItem value="survey">过程资料（无有效期）</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel>备注</FieldLabel>
            <Input value={form.note} onChange={(e) => set("note", e.target.value)} />
          </Field>
        </div>
      ) : null}

      <DialogFooter>
        <span className="mr-auto text-xs text-muted-foreground">
          支持 PDF / JPG / PNG / GIF / WEBP
        </span>
        <Button type="button" variant="outline" onClick={close} disabled={step === "saving"}>
          取消
        </Button>
        {step === "pick" && file ? (
          <Button
            type="button"
            variant="outline"
            onClick={enterManualReview}
            disabled={!activeId}
          >
            手动填写
          </Button>
        ) : null}
        {recognizing ? (
          <Button type="button" disabled>
            读取中…
          </Button>
        ) : null}
        {step === "pick" && file && !recognizing ? (
          <Button type="button" onClick={recognize} disabled={!activeId}>
            读取字段
          </Button>
        ) : null}
        {step === "review" ? (
          <Button type="button" onClick={save}>
            确认上传
          </Button>
        ) : null}
        {step === "saving" ? (
          <Button type="button" disabled>
            保存中…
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
  defaultSupplierId,
  onUploaded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 抽屉模式：主体已固定，不显示供应商下拉。 */
  supplierId?: string
  supplierName?: string
  /** 独立入口（如资质管理页）：传全部供应商供选择，显示下拉。 */
  supplierOptions?: SupplierOption[]
  /** 打开时默认选中的供应商 id（来自当前筛选/点中的那家）。 */
  defaultSupplierId?: string
  onUploaded?: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* z-[70] > 供应商 Sheet 的 z-50：Dialog 叠在抽屉之上，内容不被抽屉文字盖住。 */}
      <DialogContent className="z-[70] max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {open ? (
          <SupplierDocUploadBody
            key={`${defaultSupplierId ?? ""}:${supplierId ?? ""}`}
            supplierId={supplierId}
            supplierName={supplierName}
            supplierOptions={supplierOptions}
            defaultSupplierId={defaultSupplierId}
            onUploaded={onUploaded}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
