"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { DatabaseBackup } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { SettingRow } from "@/components/ui/setting-row"

/**
 * 数据备份板块（系统设置页）。
 *
 * 展示备份份数、总占用、保留天数与每份快照（名字/大小/时间），并提供「立即备份」。
 * 数据来自 GET /api/backup（只读目录），「立即备份」走 POST /api/backup，
 * 内部复用调度器同款 runDbBackup：VACUUM INTO 一致快照 + quick_check + 3 天滚动保留，
 * 当天已有快照时按既有幂等语义跳过并提示。
 */

type BackupFile = { name: string; size: number; mtimeMs: number }

type BackupListing = {
  ok?: boolean
  dir?: string
  keepDays?: number
  count?: number
  totalBytes?: number
  files?: BackupFile[]
  error?: string
}

function humanSize(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function formatTime(mtimeMs: number) {
  if (!Number.isFinite(mtimeMs)) return "—"
  return new Date(mtimeMs).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

async function fetchBackupListing(): Promise<{
  listing: BackupListing
  error?: string
}> {
  try {
    const res = await fetch("/api/backup")
    const data = (await res.json()) as BackupListing
    if (data.ok) return { listing: data }
    return {
      listing: { files: [] },
      error: data.error ?? "备份清单读取失败",
    }
  } catch {
    return { listing: { files: [] }, error: "备份清单读取失败" }
  }
}

export function BackupFrame() {
  const [listing, setListing] = useState<BackupListing | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    let active = true
    void fetchBackupListing().then(({ listing: next, error }) => {
      if (!active) return
      if (error) toast.error(error)
      setListing(next)
    })
    return () => {
      active = false
    }
  }, [])

  async function runBackup() {
    setRunning(true)
    try {
      const res = await fetch("/api/backup", { method: "POST" })
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string }
      if (!data.ok) throw new Error(data.error ?? "备份失败")
      toast.success(data.message || "备份完成")
      const { listing: next, error } = await fetchBackupListing()
      if (error) toast.error(error)
      setListing(next)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "备份失败")
    } finally {
      setRunning(false)
    }
  }

  const files = listing?.files ?? []
  const count = listing?.count ?? files.length
  const totalBytes = listing?.totalBytes ?? 0
  const keepDays = listing?.keepDays ?? 3

  return (
    <Frame spacing="sm" dense className="w-full">
      <FrameHeader className="flex-row items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile size="sm" aria-hidden="true">
            <DatabaseBackup />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>数据备份</FrameTitle>
            <FrameDescription className="text-sm">
              每日一份 SQLite 一致快照（VACUUM INTO + 完整性校验），按保留天数滚动清理。
            </FrameDescription>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={running}
          onClick={() => setConfirming(true)}
        >
          {running ? "备份中…" : "立即备份"}
        </Button>
      </FrameHeader>

      <FramePanel className="bg-card p-0! shadow-none!">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b px-4 py-3 text-sm">
          <span className="tabular-nums">
            共 <strong>{count}</strong> 份
          </span>
          <span className="tabular-nums">
            占用 <strong>{humanSize(totalBytes)}</strong>
          </span>
          <span className="tabular-nums">保留 {keepDays} 天</span>
          {listing?.dir ? (
            <span className="text-muted-foreground truncate text-xs">
              {listing.dir}
            </span>
          ) : null}
        </div>

        {listing === null ? (
          <div className="text-muted-foreground px-4 py-8 text-center text-sm">加载中…</div>
        ) : files.length === 0 ? (
          <div className="text-muted-foreground px-4 py-8 text-center text-sm">
            还没有备份文件
          </div>
        ) : (
          <FieldGroup className="gap-0">
            {files.map((file, index) => (
              <SettingRow
                key={file.name}
                title={<span className="text-sm">{file.name}</span>}
                titleAddon={<Badge variant="secondary">{humanSize(file.size)}</Badge>}
                last={index === files.length - 1}
                description={<span className="tabular-nums">备份时间 {formatTime(file.mtimeMs)}</span>}
              >{null}</SettingRow>
            ))}
          </FieldGroup>
        )}
      </FramePanel>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>立即备份数据库？</AlertDialogTitle>
            <AlertDialogDescription>
              会生成一份一致快照并做完整性校验；今天已有快照时按既有规则跳过，不会重复占用空间。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirming(false)
                void runBackup()
              }}
            >
              立即备份
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Frame>
  )
}
