"use client"

import {
  useRef,
  useState,
  type KeyboardEvent,
} from "react"
import { useRouter } from "next/navigation"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"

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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import { HEADER_BAND, SHEET_FOOTER } from "@/components/sheet-chrome"

import type { EntryFormState } from "./columns"
import type { AuditEvent } from "./data"
import type { SupplierSaved } from "./data-types"
import type { EntryDraft } from "./entry-draft"
import { UI_ICONS } from "./icons"
import { DesignationBadge, SupplierSheetBody } from "./supplier-sheet-body"

export type EventSheetProps = {
  event: AuditEvent | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Position in the filtered, sorted grid; -1 when the filters exclude it. */
  index: number
  total: number
  onStep: (direction: 1 | -1) => void
  /** The full log, for request and session correlation. */
  events: AuditEvent[]
  onOpenEvent: (id: string) => void
  onToggleReview: (event: AuditEvent) => void
  onResourceHistory: (event: AuditEvent) => void
  /** The sheet as the entry form, or null for the view. */
  form: EntryFormState | null
  /** The number a new entry will take, for the form's header. */
  nextEntryNumber: number
  onEdit: (event: AuditEvent) => void
  onSaveEntry: (draft: EntryDraft) => void
  onCancelEntry: () => void
  /** 供应商抽屉是否显示「编辑」（写操作试点，仅 admin）。 */
  canEditSupplier?: boolean
  /** 保存成功后把最新字段交给上层（刷新抽屉与表格）。 */
  onSupplierSaved?: (updated: SupplierSaved) => void
  /** 删除成功后把 id 交给上层，从本地列表 state 移除该行。 */
  onSupplierDeleted?: (id: string) => void
  /** 抽屉内证件/别名变更后刷新本家明细，保持抽屉与列表同步。 */
  onSupplierRefresh?: (id: string) => Promise<void> | void
  /** Where focus goes once the sheet has closed. */
  finalFocus: () => HTMLElement | boolean
}

function SupplierEventView({
  event,
  index,
  total,
  onStep,
  onClose,
  canEditSupplier,
  supplierEditing,
  onStartSupplierEdit,
  onSavedSupplier,
  onDeletedSupplier,
  onRefreshSupplier,
  onCancelSupplier,
}: {
  event: AuditEvent
  index: number
  total: number
  onStep: (direction: 1 | -1) => void
  onClose: () => void
  canEditSupplier: boolean
  supplierEditing: boolean
  onStartSupplierEdit: () => void
  onSavedSupplier: (updated: SupplierSaved) => void
  onDeletedSupplier: (id: string) => void
  onRefreshSupplier?: (id: string) => Promise<void> | void
  onCancelSupplier: () => void
}) {
  const inGrid = index >= 0
  const supplier = event.supplier
  const router = useRouter()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletingSupplier, setDeletingSupplier] = useState(false)

  if (!supplier) {
    return <SheetTitle className="sr-only">供应商详情</SheetTitle>
  }

  async function handleDeleteSupplier() {
    if (!supplier) return
    setDeletingSupplier(true)
    try {
      const res = await fetch(`/api/suppliers/${supplier.id}`, {
        method: "DELETE",
      })
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "删除供应商失败")
      }
      toast.success(`已删除供应商「${supplier.name}」`)
      onDeletedSupplier(supplier.id)
      setDeleteOpen(false)
      onClose()
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除供应商失败")
    } finally {
      setDeletingSupplier(false)
    }
  }

  return (
    <>
      <div className={HEADER_BAND}>
        <div className="flex h-7 min-w-0 items-center gap-2">
          <SheetTitle className="min-w-0 flex-1 truncate">
            {supplier.name}
          </SheetTitle>
          <DesignationBadge designated={supplier.designated} />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            onClick={onClose}
          >
            {UI_ICONS.close}
            <span className="sr-only">关闭供应商详情</span>
          </Button>
        </div>
        <SheetDescription
          render={<div />}
          className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs"
        >
          <span>已建档</span>
        </SheetDescription>
      </div>

      <SupplierSheetBody
        event={event}
        editing={supplierEditing}
        canEditSupplier={canEditSupplier}
        onSaved={onSavedSupplier}
        onRefresh={
          onRefreshSupplier ? () => onRefreshSupplier(supplier.id) : undefined
        }
        onCancel={onCancelSupplier}
      />

      {supplierEditing ? null : (
        <div className={SHEET_FOOTER}>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="上一家供应商"
              aria-keyshortcuts="K"
              disabled={!inGrid || index === 0}
              onClick={() => onStep(-1)}
            >
              {UI_ICONS.chevronLeft}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="下一家供应商"
              aria-keyshortcuts="J"
              disabled={!inGrid || index >= total - 1}
              onClick={() => onStep(1)}
            >
              {UI_ICONS.chevronRight}
            </Button>
            <span className="text-muted-foreground ml-1 text-xs tabular-nums">
              {inGrid ? `${index + 1} / ${total}` : "不在筛选范围内"}
            </span>
          </div>
          {canEditSupplier ? (
            <div className="ms-auto flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="default"
                className="text-destructive hover:text-destructive"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                删除
              </Button>
              <Button
                type="button"
                variant="outline"
                size="default"
                onClick={onStartSupplierEdit}
              >
                编辑
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(next) => {
          if (!deletingSupplier) setDeleteOpen(next)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>删除这家供应商？</AlertDialogTitle>
            <AlertDialogDescription>
              将删除供应商{" "}
              <span className="text-foreground font-medium">
                {supplier.name}
              </span>{" "}
              的档案及其抬头关联，此操作不可撤销。有资质证件或考察报告的供应商不能删除，发票数据不受影响。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingSupplier}>
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deletingSupplier}
              onClick={(clickEvent) => {
                clickEvent.preventDefault()
                void handleDeleteSupplier()
              }}
            >
              {deletingSupplier ? "删除中…" : "确认删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/**
 * 供应商档案专用侧边抽屉：不引入审计日志的 event-tabs / CodeBlock / shiki，
 * 切断 /ledger/suppliers 对 shiki 语法包（~2.2MB 客户端 + ~2.7MB 服务端）的死依赖链。
 */
export function SupplierEventSheet({
  event,
  open,
  onOpenChange,
  canEditSupplier = false,
  onSupplierSaved,
  onSupplierDeleted,
  onSupplierRefresh,
  finalFocus,
  index,
  total,
  onStep,
}: EventSheetProps) {
  const popupRef = useRef<HTMLDivElement>(null)
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null)
  const supplierEditing =
    editingSupplierId !== null && editingSupplierId === event?.id
  const inGrid = index >= 0

  function handleSheetOpenChange(next: boolean) {
    if (!next) setEditingSupplierId(null)
    onOpenChange(next)
  }

  function handleKeys(keyEvent: KeyboardEvent<HTMLDivElement>) {
    if (!event || !inGrid) return
    if (keyEvent.metaKey || keyEvent.ctrlKey || keyEvent.altKey) return
    const target = keyEvent.target
    if (
      target instanceof HTMLElement &&
      target.closest("input, textarea, [contenteditable='true']")
    ) {
      return
    }
    const key = keyEvent.key.toLowerCase()
    if (key === "j" && index < total - 1) {
      keyEvent.preventDefault()
      onStep(1)
    } else if (key === "k" && index > 0) {
      keyEvent.preventDefault()
      onStep(-1)
    }
  }

  return (
    <Sheet open={open} onOpenChange={handleSheetOpenChange}>
      <SheetContent
        ref={popupRef}
        side="right"
        showCloseButton={false}
        initialFocus={() => popupRef.current}
        finalFocus={finalFocus}
        onKeyDown={handleKeys}
        className="left-auto flex flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none data-[side=right]:top-[calc(1rem+env(safe-area-inset-top))] data-[side=right]:bottom-[calc(1rem+var(--sheet-safe-bottom))] data-[side=right]:right-[calc(1rem+env(safe-area-inset-right))] data-[side=right]:!h-auto data-[side=right]:w-[min(36rem,calc(100vw-2rem-env(safe-area-inset-left)-env(safe-area-inset-right)))] data-[side=right]:sm:max-w-none"
      >
        {event ? (
          <SupplierEventView
            event={event}
            index={index}
            total={total}
            onStep={onStep}
            onClose={() => handleSheetOpenChange(false)}
            canEditSupplier={canEditSupplier}
            supplierEditing={supplierEditing}
            onStartSupplierEdit={() => setEditingSupplierId(event.id)}
            onSavedSupplier={(updated) => {
              setEditingSupplierId(null)
              onSupplierSaved?.(updated)
            }}
            onDeletedSupplier={(id) => onSupplierDeleted?.(id)}
            onRefreshSupplier={onSupplierRefresh}
            onCancelSupplier={() => setEditingSupplierId(null)}
          />
        ) : (
          <SheetTitle className="sr-only">供应商详情</SheetTitle>
        )}
      </SheetContent>
    </Sheet>
  )
}
