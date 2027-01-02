"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { UploadIcon } from "lucide-react"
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

type PreviewSummary = {
  year: number
  totalRows: number
  supplierCount: number
  matchedSupplierRows: number
  matchedMaterialRows: number
  unmatchedSuppliers: { name: string; rows: number; materials: string[] }[]
  invoiceSupplierOptions: string[]
}

type Binding = { supplierName: string; invoiceSupplier: string }

/**
 * 年度合格定点供方评审表导入入口（仅 admin 可见）。
 * 流程：选 .xls/.xlsx → 解析预览（供方/材料匹配率 + 未匹配供方手工绑定发票抬头）→ 确认按年度导入。
 */
export function SupplierGradeImportButton() {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [bindings, setBindings] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<PreviewSummary | null>(null)
  const [busy, setBusy] = useState<"preview" | "import" | null>(null)
  const [error, setError] = useState("")

  const reset = () => {
    setFile(null)
    setBindings({})
    setPreview(null)
    setError("")
    if (fileRef.current) fileRef.current.value = ""
  }

  const submit = async (action: "preview" | "import") => {
    if (!file) return
    setBusy(action)
    setError("")
    try {
      const form = new FormData()
      form.set("action", action)
      form.set("file", file)
      const list: Binding[] = Object.entries(bindings)
        .filter(([, v]) => v)
        .map(([supplierName, invoiceSupplier]) => ({ supplierName, invoiceSupplier }))
      if (list.length) form.set("bindings", JSON.stringify(list))
      const res = await fetch("/api/supplier-grades", { method: "POST", body: form })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "请求失败")
      }
      if (action === "preview") {
        setPreview(data as PreviewSummary)
      } else {
        toast.success(
          `已导入 ${data.year} 年 ${data.totalRows} 条材料等级（供方命中 ${data.matchedSupplierRows} 条）`
        )
        setOpen(false)
        reset()
        router.refresh()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败")
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        title="导入年度合格定点供方评审表"
        aria-label="导入年度合格定点供方评审表"
        onClick={() => setOpen(true)}
      >
        <UploadIcon className="size-3.5" aria-hidden="true" />
        <span className="max-sm:sr-only">导入</span>
      </Button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v)
          if (!v) reset()
        }}
      >
        <DialogContent className="z-[70] max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>导入年度定点供方评审表</DialogTitle>
            <DialogDescription>
              上传 .xls / .xlsx 评审表，按「发票抬头 × 具体材料」匹配等级；先预览，确认后按年度整体替换。
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".xls,.xlsx"
                className="text-muted-foreground text-xs file:mr-2 file:rounded file:border-0 file:bg-muted file:px-2 file:py-1 file:text-xs"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null)
                  setPreview(null)
                  setError("")
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!file || busy !== null}
                onClick={() => void submit("preview")}
              >
                {busy === "preview" ? <Spinner className="size-3.5" /> : null}
                解析预览
              </Button>
            </div>
            {error ? (
              <p className="text-destructive text-xs">{error}</p>
            ) : null}
            {preview ? (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div className="border-border rounded border p-2">
                    <div className="text-muted-foreground">评审年度</div>
                    <div className="font-semibold">{preview.year}</div>
                  </div>
                  <div className="border-border rounded border p-2">
                    <div className="text-muted-foreground">明细条数</div>
                    <div className="font-semibold tabular-nums">{preview.totalRows}</div>
                  </div>
                  <div className="border-border rounded border p-2">
                    <div className="text-muted-foreground">供方命中</div>
                    <div className="font-semibold tabular-nums">
                      {preview.matchedSupplierRows} / {preview.totalRows}
                    </div>
                  </div>
                  <div className="border-border rounded border p-2">
                    <div className="text-muted-foreground">材料命中</div>
                    <div className="font-semibold tabular-nums">
                      {preview.matchedMaterialRows} / {preview.totalRows}
                    </div>
                  </div>
                </div>
                {preview.unmatchedSuppliers.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-muted-foreground text-xs">
                      以下供方未自动对上发票抬头，可选对应抬头后再预览：
                    </p>
                    <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
                      {preview.unmatchedSuppliers.map((item) => (
                        <li
                          key={item.name}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <span className="min-w-0 flex-1 truncate" title={item.name}>
                            {item.name}（{item.rows} 条）
                          </span>
                          <select
                            value={bindings[item.name] ?? ""}
                            onChange={(e) =>
                              setBindings((prev) => ({
                                ...prev,
                                [item.name]: e.target.value,
                              }))
                            }
                            className="border-border bg-background max-w-56 rounded border px-2 py-1 text-xs"
                          >
                            <option value="">暂不绑定</option>
                            {preview.invoiceSupplierOptions.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </li>
                      ))}
                    </ul>
                    {Object.values(bindings).some(Boolean) ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busy !== null}
                        onClick={() => void submit("preview")}
                      >
                        按绑定重新预览
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              disabled={!preview || busy !== null}
              onClick={() => void submit("import")}
            >
              {busy === "import" ? <Spinner className="size-3.5" /> : null}
              确认导入 {preview ? `${preview.year} 年` : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
