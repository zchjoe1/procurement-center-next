"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { PlusIcon } from "lucide-react"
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
import type { SalesPlanPreview } from "./sales-plan-2027"

const MAX_BYTES = 10 * 1024 * 1024

function formatNumber(value: number) {
  return value.toLocaleString("zh-CN", { maximumFractionDigits: 2 })
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

type PreviewResponse = { ok: boolean; preview?: SalesPlanPreview; error?: string }
type SaveResponse = { ok: boolean; error?: string; warning?: string }

/**
 * 上传销售计划 Dialog（仅 admin 且 2027 年显示）。
 * 选 .xlsx → 自动调 preview 解析 → 展示 7 组目标与未映射大类 → 确认后 save → router.refresh()。
 */
export function PlanSalesUploadDialog({
  open,
  onOpenChange,
  onBusyChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onBusyChange?: (busy: boolean) => void
}) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<SalesPlanPreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dragging, setDragging] = useState(false)

  const busy = previewing || saving

  useEffect(() => {
    onBusyChange?.(busy)
  }, [busy, onBusyChange])

  function reset() {
    setFile(null)
    setPreview(null)
    setError(null)
    setPreviewing(false)
    setSaving(false)
    setDragging(false)
    if (fileRef.current) fileRef.current.value = ""
  }

  function close() {
    if (saving) return
    reset()
    onOpenChange(false)
  }

  async function handleFile(nextFile: File | null) {
    setFile(nextFile)
    setPreview(null)
    setError(null)
    if (!nextFile) return
    const lower = nextFile.name.toLowerCase()
    if (!lower.endsWith(".xlsx")) {
      const message = lower.endsWith(".xls")
        ? "仅支持 .xlsx 文件，请将 .xls 另存为 .xlsx 后再上传"
        : "仅支持 .xlsx 文件"
      setError(message)
      return
    }
    if (nextFile.size > MAX_BYTES) {
      setError("文件超过 10 MB，请压缩或拆分后再上传")
      return
    }
    if (!nextFile.size) {
      setError("上传文件为空，请重新选择")
      return
    }
    setPreviewing(true)
    try {
      const body = new FormData()
      body.set("mode", "preview")
      body.set("file", nextFile)
      const res = await fetch("/api/plan-sales", { method: "POST", body })
      let data: PreviewResponse
      try {
        data = (await res.json()) as PreviewResponse
      } catch {
        throw new Error("服务器返回异常，请稍后重试")
      }
      if (!res.ok || !data.ok || !data.preview) {
        throw new Error(data.error || "销售计划解析失败")
      }
      setPreview(data.preview)
    } catch (e) {
      setError(e instanceof Error ? e.message : "销售计划解析失败")
    } finally {
      setPreviewing(false)
    }
  }

  async function confirmSave() {
    if (!file || !preview || saving || previewing) return
    setSaving(true)
    setError(null)
    try {
      const body = new FormData()
      body.set("mode", "save")
      body.set("file", file)
      const res = await fetch("/api/plan-sales", { method: "POST", body })
      let data: SaveResponse
      try {
        data = (await res.json()) as SaveResponse
      } catch {
        throw new Error("服务器返回异常，请稍后重试")
      }
      if (!res.ok || !data.ok) throw new Error(data.error || "保存销售计划失败")
      if (data.warning) toast.warning(data.warning)
      else toast.success("销售计划已保存，正在按新销量重算计划")
      reset()
      onOpenChange(false)
      router.refresh()
    } catch (e) {
      const message = e instanceof Error ? e.message : "保存销售计划失败"
      setError(message)
      toast.error(message)
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(value) => (value ? onOpenChange(value) : close())}>
      <DialogContent className="z-[70] max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>上传销售计划</DialogTitle>
          <DialogDescription>
            选择内销销售计划 .xlsx（≤10MB），读取「地区分布量」工作表后预览确认；确认后按新销量重新计算 2027 年计划。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          <Field>
            <FieldLabel>销售计划文件（.xlsx）</FieldLabel>
            <input
              ref={fileRef}
              type="file"
              name="sales-plan-file"
              aria-label="销售计划文件"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              disabled={busy}
              onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
            />
            <div
              onDragOver={(event) => {
                event.preventDefault()
                if (!busy) setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault()
                setDragging(false)
                if (!busy) void handleFile(event.dataTransfer.files?.[0] ?? null)
              }}
              className={`flex flex-wrap items-center gap-3 rounded-md border border-dashed px-4 py-4 ${
                dragging ? "border-foreground bg-muted/50" : "border-border"
              }`}
            >
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                <PlusIcon className="size-3.5" aria-hidden="true" />
                选择文件
              </Button>
              <span className="text-muted-foreground text-xs">
                拖到此处，或点击选择 · .xlsx，≤ 10 MB
              </span>
            </div>
          </Field>

          {file ? (
            <p className="text-muted-foreground text-xs">
              已选择：{file.name}（{formatSize(file.size)}）
            </p>
          ) : null}

          {previewing ? (
            <p className="text-muted-foreground text-xs" role="status">
              正在解析销售计划…
            </p>
          ) : null}

          {error ? (
            <p className="text-destructive text-xs" role="alert">
              {error}
            </p>
          ) : null}

          {preview ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="font-medium">识别结果：{preview.originalName}</span>
                <span className="text-muted-foreground tabular-nums">
                  {preview.categories.length} 个成品大类，销量合计 {formatNumber(preview.totalVolume)} 吨
                </span>
              </div>
              {preview.defaultsUsed ? (
                <p className="text-muted-foreground text-xs">
                  文件内没有「材料牌号 / 消耗量」列，按内置默认的 7 组消耗量计算。
                </p>
              ) : null}

              <div className="rounded-lg border">
                <div className="text-muted-foreground grid grid-cols-[1fr_auto] gap-2 border-b px-3 py-2 text-xs">
                  <span>成品大类 → 材料牌号 / 销量 × 消耗量</span>
                  <span className="text-right">原料组目标（吨）</span>
                </div>
                <div className="divide-y">
                  {preview.groups.map((group) => (
                    <div
                      key={group.key}
                      className="grid grid-cols-[1fr_auto] items-center gap-2 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {group.category} → {group.material}
                        </div>
                        <div className="text-muted-foreground tabular-nums">
                          销量 {formatNumber(group.volume)} 吨 × 消耗量 {formatNumber(group.consumption)}
                        </div>
                      </div>
                      <div className="text-right font-medium tabular-nums">
                        {formatNumber(group.target)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {preview.unmapped.length ? (
                <p className="text-muted-foreground text-xs">
                  未参与自动计算：{preview.unmapped
                    .map((item) => `${item.category}（${formatNumber(item.volume)} 吨）`)
                    .join("、")}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={saving}>
            取消
          </Button>
          <Button
            type="button"
            onClick={() => void confirmSave()}
            disabled={!file || !preview || busy}
          >
            {saving ? "保存中…" : "确认并重算"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
