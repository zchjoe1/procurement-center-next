"use client"

import { useEffect, useRef, useState } from "react"
import {
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/reui/alert"
import { Badge } from "@/components/reui/badge"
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

import type { LedgerAttachmentRow } from "@/lib/ledger-attach"

const ACCEPT =
  ".pdf,.ofd,.jpg,.jpeg,.png,.webp,.gif,.bmp,.doc,.docx,.xls,.xlsx,.zip,.rar,.7z,.txt"
const MAX_BYTES = 30 * 1024 * 1024

const KIND_LABEL: Record<"contract" | "invoice", string> = {
  contract: "合同",
  invoice: "发票",
}

function formatSize(bytes: number): string {
  if (!bytes || bytes < 0) return "0 B"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

function formatTime(value: string): string {
  // 库里是 ISO 串（2026-12-19T02:03:04.000Z）；展示到分钟，用本地时间。
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value || "—"
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export type AttachmentTarget = {
  kind: "contract" | "invoice"
  billcode: string
}

async function fetchLedgerAttachments(
  kind: "contract" | "invoice",
  billcode: string,
  signal?: AbortSignal
): Promise<LedgerAttachmentRow[]> {
  const query = new URLSearchParams({ kind, billcode })
  const res = await fetch(`/api/ledger/attachments?${query.toString()}`, {
    cache: "no-store",
    signal,
  })
  const data = (await res.json().catch(() => ({}))) as {
    rows?: LedgerAttachmentRow[]
    error?: string
  }
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
  return data.rows ?? []
}

/**
 * 单据附件弹窗：列表 / 上传 / 预览（新窗口打开原件）/ 下载 / 删除。
 * 入口是台账表格「归档」列（已归档 N / 未归档 都可点）。
 */
export function LedgerAttachmentsDialog({
  target,
  onOpenChange,
  onChanged,
}: {
  target: AttachmentTarget | null
  onOpenChange: (open: boolean) => void
  onChanged?: () => void
}) {
  const open = Boolean(target)
  const [loadedKey, setLoadedKey] = useState("")
  const [rows, setRows] = useState<LedgerAttachmentRow[]>([])
  const [reloading, setReloading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const [error, setError] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)

  const kind = target?.kind ?? "contract"
  const billcode = target?.billcode ?? ""
  const currentKey = target ? `${target.kind}:${target.billcode}` : ""
  const isCurrent = Boolean(currentKey) && loadedKey === currentKey

  const visibleRows = isCurrent ? rows : []
  const visibleError = isCurrent ? error : ""
  const visibleConfirmId = isCurrent ? confirmId : null
  const visibleDeletingId = isCurrent ? deletingId : null
  const loading = open && (!isCurrent || reloading)

  const reload = async (
    nextKind: "contract" | "invoice",
    nextBillcode: string
  ) => {
    if (!nextBillcode) return
    const key = `${nextKind}:${nextBillcode}`
    setReloading(true)
    setError("")
    try {
      const nextRows = await fetchLedgerAttachments(nextKind, nextBillcode)
      setRows(nextRows)
      setLoadedKey(key)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setLoadedKey(key)
    } finally {
      setReloading(false)
    }
  }

  useEffect(() => {
    if (!open || !billcode) return
    const controller = new AbortController()
    const key = `${kind}:${billcode}`
    void fetchLedgerAttachments(kind, billcode, controller.signal)
      .then((nextRows) => {
        if (controller.signal.aborted) return
        setRows(nextRows)
        setError("")
        setConfirmId(null)
        setDeletingId(null)
        setLoadedKey(key)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setRows([])
        setError(err instanceof Error ? err.message : String(err))
        setConfirmId(null)
        setDeletingId(null)
        setLoadedKey(key)
      })
    return () => controller.abort()
  }, [open, kind, billcode])

  const onPickFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file || !target) return
    if (file.size > MAX_BYTES) {
      toast.error("单个文件不能超过 30MB")
      return
    }
    setUploading(true)
    setError("")
    try {
      const form = new FormData()
      form.append("kind", target.kind)
      form.append("billcode", target.billcode)
      form.append("file", file)
      const res = await fetch("/api/ledger/attachments", {
        method: "POST",
        body: form,
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        dup?: boolean
        message?: string
        error?: string
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "上传失败，请稍后重试")
        return
      }
      if (data.dup) {
        toast.info(data.message || "该文件已在归档中，无需重复上传")
      } else {
        toast.success("附件已上传")
      }
      await reload(target.kind, target.billcode)
      onChanged?.()
    } catch {
      setError("网络异常，上传失败")
    } finally {
      setUploading(false)
    }
  }

  const onDelete = async (id: number) => {
    setDeletingId(id)
    setError("")
    try {
      const res = await fetch("/api/ledger/attachments/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
      }
      if (!res.ok || !data.ok) {
        setError(data.error || "删除失败，请稍后重试")
        return
      }
      toast.success("附件已删除")
      setConfirmId(null)
      await reload(kind, billcode)
      onChanged?.()
    } catch {
      setError("网络异常，删除失败")
    } finally {
      setDeletingId(null)
    }
  }

  const handleOpenChange = (next: boolean) => {
    if (uploading) return
    if (!next) setLoadedKey("")
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>附件归档</DialogTitle>
          <DialogDescription>
            {KIND_LABEL[kind]} · {billcode}
            <span className="text-muted-foreground/70">
              {" "}— 原件按单据月份归档，供财务留档与核对。
            </span>
          </DialogDescription>
        </DialogHeader>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={onPickFile}
          aria-label="选择要上传的附件"
        />

        <div className={`flex flex-col gap-2 ${visibleRows.length ? "" : "min-h-40"}`}>
          {visibleError ? (
            <Alert variant="destructive">
              <AlertDescription>{visibleError}</AlertDescription>
            </Alert>
          ) : null}

          {loading && !visibleRows.length ? (
            <div className="text-muted-foreground flex flex-1 items-center justify-center gap-2 py-8 text-xs">
              <Spinner className="size-4" />
              读取附件…
            </div>
          ) : null}

          {!loading && !visibleRows.length && !visibleError ? (
            <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-1 py-8 text-xs">
              <FileTextIcon aria-hidden="true" className="size-5 opacity-50" />
              <span>还没有上传附件</span>
            </div>
          ) : null}

          {visibleRows.length ? (
            <ul className="flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-0.5">
              {visibleRows.map((row) => (
                <li
                  key={row.id}
                  className="border-border flex items-center gap-2.5 rounded-md border px-2.5 py-2"
                >
                  <FileTextIcon
                    aria-hidden="true"
                    className="text-muted-foreground size-4 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium" title={row.name}>
                        {row.name || "未命名附件"}
                      </span>
                      {row.source === "mail" ? (
                        <Badge variant="outline" className="shrink-0">
                          邮件归档
                        </Badge>
                      ) : null}
                    </div>
                    <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs">
                      <span>{formatSize(row.size)}</span>
                      {row.uploader ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{row.uploader}</span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span>{formatTime(row.createdAt)}</span>
                    </div>
                  </div>

                  {visibleConfirmId === row.id ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="xs"
                        variant="destructive"
                        disabled={visibleDeletingId === row.id}
                        onClick={() => void onDelete(row.id)}
                      >
                        {visibleDeletingId === row.id ? "删除中…" : "确认删除"}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        disabled={visibleDeletingId === row.id}
                        onClick={() => setConfirmId(null)}
                      >
                        取消
                      </Button>
                    </div>
                  ) : (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        title="预览"
                        aria-label={`预览 ${row.name}`}
                        onClick={() => window.open(row.url, "_blank", "noopener")}
                      >
                        <EyeIcon aria-hidden="true" />
                      </Button>
                      <a
                        href={row.downloadUrl}
                        title="下载"
                        aria-label={`下载 ${row.name}`}
                        className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex size-6 items-center justify-center rounded-sm transition-colors [&_svg]:size-3"
                      >
                        <DownloadIcon aria-hidden="true" />
                      </a>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        title="删除"
                        aria-label={`删除 ${row.name}`}
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => setConfirmId(row.id)}
                      >
                        <Trash2Icon aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={uploading}
            onClick={() => handleOpenChange(false)}
          >
            关闭
          </Button>
          <Button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? (
              <>
                <Spinner data-icon="inline-start" />
                上传中…
              </>
            ) : (
              <>
                <UploadIcon aria-hidden="true" />
                上传附件
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
