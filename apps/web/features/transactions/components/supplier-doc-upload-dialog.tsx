"use client"

import { useRef, useState } from "react"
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
 * 流程：选文件 → AI 识别（/docs/ocr 异步任务，图片直接送视觉模型 / PDF 走文字层）
 * → 识别字段回填表单供确认/修正 → 确认后 multipart 写库（/docs）。
 * 全部用 ReUI 原生组件；识别失败或用户不改也能手动填写字段。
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
}

/** 图片 → dataUrl；PDF → 文字层（最简版：扫描件无文字层则提示改用图片）。 */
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
  const doc = await loadingTask.promise
  const parts: string[] = []
  for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    parts.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "))
  }
  const text = parts.join("\n").replace(/\s+/g, " ").trim()
  await loadingTask.destroy()
  if (text.length < 30) {
    throw new Error("该 PDF 没有文字层（扫描件），请改用图片格式上传")
  }
  return { mode: "text", text }
}

export function SupplierDocUploadDialog({
  open,
  onOpenChange,
  supplierId,
  supplierName,
  onUploaded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  supplierId: string
  supplierName: string
  onUploaded?: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [form, setForm] = useState<OcrField>(EMPTY)
  const [step, setStep] = useState<"pick" | "review" | "saving">("pick")
  const [recognizing, setRecognizing] = useState(false)

  function reset() {
    setFile(null)
    setForm(EMPTY)
    setStep("pick")
    if (fileRef.current) fileRef.current.value = ""
  }

  function close() {
    if (step === "saving") return
    reset()
    onOpenChange(false)
  }

  function set<K extends keyof OcrField>(key: K, value: OcrField[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function recognize() {
    if (!file) {
      toast.error("请先选择文件")
      return
    }
    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase()
    if (!ALLOWED_EXT.includes(ext)) {
      toast.error("仅支持 PDF / JPG / PNG / GIF / WEBP")
      return
    }
    if (file.size > MAX_BYTES) {
      toast.error("文件超过 20 MB，请压缩后重试")
      return
    }
    setRecognizing(true)
    try {
      const payload = await preparePayload(file)
      const res = await fetch(`/api/suppliers/${supplierId}/docs/ocr`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      })
      const started = (await res.json()) as { ok: boolean; taskId?: string; error?: string }
      if (!res.ok || !started.taskId) throw new Error(started.error || "提交识别失败")

      let result: OcrTaskResult | null = null
      for (let i = 0; i < 90; i++) {
        const g = await fetch(`/api/suppliers/${supplierId}/docs/ocr?taskId=${encodeURIComponent(started.taskId)}`)
        result = (await g.json()) as OcrTaskResult
        if (result.status === "done") break
        if (result.status === "error") throw new Error(result.message || "识别失败")
        await new Promise((r) => setTimeout(r, 1000))
      }
      const fields = result?.fields?.[0]
      if (!fields) throw new Error("识别超时，请重试或手动填写")
      setForm({ ...fields, supplier: supplierName }) // 强制归当前供应商
      setStep("review")
      toast.success("识别完成，请核对字段")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "识别失败")
    } finally {
      setRecognizing(false)
    }
  }

  async function save() {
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
      const res = await fetch(`/api/suppliers/${supplierId}/docs`, { method: "POST", body })
      const data = (await res.json()) as { ok: boolean; error?: string }
      if (!res.ok || !data.ok) throw new Error(data.error || "上传失败")
      toast.success("资质证件已上传")
      onUploaded?.()
      reset()
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "上传失败")
      setStep("review")
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(v) : close())}>
      {/* z-[70] > 供应商 Sheet 的 z-50：Dialog 叠在抽屉之上，内容不被抽屉文字盖住。 */}
      <DialogContent className="z-[70] max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>上传资质证件</DialogTitle>
          <DialogDescription>
            上传后 AI 自动识别字段，请核对后确认。归到「{supplierName}」。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          <Field>
            <FieldLabel>证件文件（PDF / 图片）</FieldLabel>
            <input
              ref={fileRef}
              type="file"
              accept={ALLOWED_EXT.join(",")}
              className="text-sm"
              disabled={step !== "pick"}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>

          {step === "pick" ? (
            <Button type="button" onClick={recognize} disabled={!file || recognizing}>
              {recognizing ? "识别中…" : "AI 识别"}
            </Button>
          ) : null}

          {step === "review" || step === "saving" ? (
            <div className="flex flex-col gap-3">
              <p className="text-xs text-muted-foreground">请核对识别结果（可修改）</p>
              <Field>
                <FieldLabel>类型</FieldLabel>
                <Input value={form.type} onChange={(e) => set("type", e.target.value)} placeholder="营业执照 / ISO9001 …" />
              </Field>
              <Field>
                <FieldLabel>名称</FieldLabel>
                <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel>发证日期</FieldLabel>
                  <Input value={form.issuedDate} onChange={(e) => set("issuedDate", e.target.value)} placeholder="YYYY-MM-DD" />
                </Field>
                <Field>
                  <FieldLabel>到期日期</FieldLabel>
                  <Input value={form.expiryDate} onChange={(e) => set("expiryDate", e.target.value)} placeholder="YYYY-MM-DD" />
                </Field>
              </div>
              <Field>
                <FieldLabel>资料类别</FieldLabel>
                <Select value={form.docKind} onValueChange={(v) => set("docKind", v as OcrField["docKind"])}>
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
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={step === "saving"}>
            取消
          </Button>
          {step === "review" ? (
            <Button type="button" onClick={save}>
              确认上传
            </Button>
          ) : null}
          {step === "saving" ? <Button type="button" disabled>保存中…</Button> : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
