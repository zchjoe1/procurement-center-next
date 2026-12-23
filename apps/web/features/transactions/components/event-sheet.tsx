"use client"

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { useRouter } from "next/navigation"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/reui/badge"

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
import { Kbd } from "@/components/ui/kbd"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { formatFull } from "./audit-format"
import { relatedEvents, reviewState } from "./audit-query"
import { type EntryFormState } from "./columns"
import { CopyToken, useCopyFeedback } from "./copy-token"
import { AUDIT_LINK_BASE, type AuditEvent } from "./data"
import type { SupplierSaved } from "./data-types"
import { isEditable, type EntryDraft } from "./entry-draft"
import { EntryForm } from "./entry-form"
import { ChangesTab, DetailsTab, RawTab, RelatedTab } from "./event-tabs"
import { DesignationBadge, SupplierSheetBody } from "./supplier-sheet-body"
import { UI_ICONS } from "./icons"
import { ActorFace, DotSeparator, OutcomeFace } from "./value-faces"
import { HEADER_BAND, SHEET_FOOTER } from "@/features/pnl/components/line-sheet-shared"

type SheetTab = "details" | "changes" | "raw" | "related"

const SHEET_TABS: { value: SheetTab; label: string }[] = [
  { value: "details", label: "Details" },
  { value: "changes", label: "Changes" },
  { value: "raw", label: "Raw" },
  { value: "related", label: "Related" },
]

const isSheetTab = (value: unknown): value is SheetTab =>
  SHEET_TABS.some((tab) => tab.value === value)

const TAB_TRIGGER = "h-full flex-none px-0 py-2 after:-bottom-px!"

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
  /** Where focus goes once the sheet has closed. */
  finalFocus: () => HTMLElement | boolean
}

/** What EventView reads; the form's props stay with the sheet. */
type ViewProps = Omit<
  EventSheetProps,
  | "event"
  | "open"
  | "onOpenChange"
  | "form"
  | "nextEntryNumber"
  | "onSaveEntry"
  | "onCancelEntry"
  | "finalFocus"
>

/** Keyed by event, so a "Copied" state never carries over to the next event. */
function CopyLinkButton({ id }: { id: string }) {
  const { copied, copy } = useCopyFeedback()
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => copy(`${AUDIT_LINK_BASE}/${id}`)}
    >
      {copied ? UI_ICONS.check : UI_ICONS.link}
      {copied ? "Copied" : "Copy link"}
    </Button>
  )
}

/** Ends stay focusable while disabled, so focus never drops to the page. */
function StepButton({
  label,
  shortcut,
  disabled,
  onClick,
  children,
}: {
  label: string
  shortcut: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`${label} entry`}
            aria-keyshortcuts={shortcut}
            disabled={disabled}
            focusableWhenDisabled
            className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent className="flex items-center gap-1.5">
        {label}
        <Kbd>{shortcut}</Kbd>
      </TooltipContent>
    </Tooltip>
  )
}

function EventView({
  event,
  index,
  total,
  onStep,
  tab,
  onTabChange,
  events,
  onOpenEvent,
  onToggleReview,
  onResourceHistory,
  onEdit,
  onClose,
  takeEditFocus,
  canEditSupplier,
  supplierEditing,
  onStartSupplierEdit,
  onSavedSupplier,
  onCancelSupplier,
}: ViewProps & {
  event: AuditEvent
  tab: SheetTab
  onTabChange: (tab: SheetTab) => void
  onClose: () => void
  /** 供应商抽屉是否显示「编辑」（写操作试点，仅 admin）。 */
  canEditSupplier: boolean
  supplierEditing: boolean
  onStartSupplierEdit: () => void
  onSavedSupplier: (updated: SupplierSaved) => void
  onCancelSupplier: () => void
  /** True once, when the view comes back from the form: Edit takes focus. */
  takeEditFocus: () => boolean
}) {
  const editRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (takeEditFocus()) editRef.current?.focus()
  }, [takeEditFocus])
  const related = useMemo(() => relatedEvents(event, events), [event, events])
  // One event can share both the request and the session; count it once.
  const relatedCount = new Set(
    [...related.request, ...related.session].map((other) => other.id)
  ).size
  const state = reviewState(event)
  const inGrid = index >= 0
  const supplier = event.supplier
  const router = useRouter()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletingSupplier, setDeletingSupplier] = useState(false)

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
      {supplier ? (
        /* 供应商抽屉头部对齐 house sheet：标题 + 定点状态徽章 + 关闭一行（分级只在供应质量卡里，
           不在头部重复），元信息一行点分隔；entry ID / 翻页在页脚，摘要长句删掉。 */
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
      ) : (
      <div className="flex shrink-0 flex-col gap-2 px-5 py-3.5">
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <CopyToken key={event.id} value={event.id} label="entry ID" />
            <div className="flex shrink-0 items-center gap-1">
              <span className="text-xs text-muted-foreground tabular-nums">
                {inGrid ? `第 ${index + 1} / ${total} 条` : "不在筛选范围内"}
              </span>
              <StepButton
                label="Previous"
                shortcut="K"
                disabled={!inGrid || index === 0}
                onClick={() => onStep(-1)}
              >
                {UI_ICONS.chevronUp}
              </StepButton>
              <StepButton
                label="Next"
                shortcut="J"
                disabled={!inGrid || index >= total - 1}
                onClick={() => onStep(1)}
              >
                {UI_ICONS.chevronDown}
              </StepButton>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="-me-1 shrink-0"
                onClick={onClose}
              >
                {UI_ICONS.close}
                <span className="sr-only">Close</span>
              </Button>
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <SheetTitle className="min-w-0 truncate">
              {event.action}
            </SheetTitle>
            <OutcomeFace outcome={event.outcome} />
          </div>
          <SheetDescription>
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              <ActorFace actorId={event.actorId} />
              <DotSeparator />
              <span className="tabular-nums">{formatFull(event.at)}</span>
            </span>
          </SheetDescription>
        </div>
        <p className="text-sm text-foreground">{event.summary}</p>
      </div>
      )}

      {supplier ? (
        <SupplierSheetBody
          event={event}
          editing={supplierEditing}
          canEditSupplier={canEditSupplier}
          onSaved={onSavedSupplier}
          onCancel={onCancelSupplier}
        />
      ) : (
      <>
      {/* The Tabs root ships a gap of its own, which would open a seam
          between the rule under the triggers and the panel below it. */}
      <Tabs
        value={tab}
        onValueChange={(next) => {
          if (isSheetTab(next)) onTabChange(next)
        }}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        {/* Mira's TabsList fixes its height under `group-data-horizontal/tabs:`,
            which outranks the block's h-auto and squeezes the Related badge;
            restated under the same variant. */}
        <TabsList
          variant="line"
          className="h-auto w-full shrink-0 justify-start gap-5 border-b px-5 py-0 group-data-horizontal/tabs:h-auto"
        >
          {SHEET_TABS.map((item) => (
            <TabsTrigger
              key={item.value}
              value={item.value}
              className={TAB_TRIGGER}
            >
              {item.label}
              {item.value === "related" && relatedCount > 0 ? (
                <Badge variant="outline" radius="full" className="tabular-nums">
                  {relatedCount}
                </Badge>
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* One scroll body for every panel, keyed so each event opens at the top. */}
        <div
          key={event.id}
          className="no-scrollbar min-h-0 flex-1 scroll-fade-y scroll-py-10 overflow-y-auto"
        >
          <div className="flex flex-col gap-4 px-5 py-5">
            <TabsContent value="details">
              <DetailsTab event={event} />
            </TabsContent>
            <TabsContent value="changes">
              <ChangesTab event={event} />
            </TabsContent>
            <TabsContent value="raw">
              <RawTab event={event} />
            </TabsContent>
            <TabsContent value="related">
              <RelatedTab
                event={event}
                related={related}
                onOpenEvent={onOpenEvent}
              />
            </TabsContent>
          </div>
        </div>
      </Tabs>
      </>
      )}

      {supplier ? (
        supplierEditing ? null : (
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
                  ref={editRef}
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
        )
      ) : (
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t px-5 py-3">
        {state === "reviewed" ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => onToggleReview(event)}
          >
            {UI_ICONS.reset}
            Reopen review
          </Button>
        ) : (
          <Button
            type="button"
            variant={state === "needs_review" ? "default" : "outline"}
            onClick={() => onToggleReview(event)}
          >
            {UI_ICONS.check}
            Mark reviewed
          </Button>
        )}
        <CopyLinkButton key={event.id} id={event.id} />
        {/* A person's journal only; the rest of the log is history. */}
        {isEditable(event) ? (
          <Button
            ref={editRef}
            type="button"
            variant="outline"
            onClick={() => onEdit(event)}
          >
            {UI_ICONS.edit}
            Edit entry
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          className="ms-auto"
          onClick={() => onResourceHistory(event)}
        >
          {UI_ICONS.history}
          Record history
        </Button>
      </div>
      )}

      {supplier ? (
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
                onClick={(event) => {
                  event.preventDefault()
                  void handleDeleteSupplier()
                }}
              >
                {deletingSupplier ? "删除中…" : "确认删除"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </>
  )
}

export function EventSheet({
  event,
  open,
  onOpenChange,
  form,
  nextEntryNumber,
  onSaveEntry,
  onCancelEntry,
  canEditSupplier = false,
  onSupplierSaved,
  finalFocus,
  ...view
}: EventSheetProps) {
  const popupRef = useRef<HTMLDivElement>(null)
  const firstFieldRef = useRef<HTMLButtonElement>(null)
  // Set when an edit ends, saved or cancelled, so the view's Edit takes focus.
  const editFocusRef = useRef(false)
  const [takeEditFocus] = useState(() => () => {
    const take = editFocusRef.current
    editFocusRef.current = false
    return take
  })
  // Lives here because the sheet never unmounts: J/K and reopening keep the tab.
  const [tab, setTab] = useState<SheetTab>("details")
  // 供应商档案的编辑态：记录编辑中的事件 id，换一条记录自然回到浏览态。
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null)
  const supplierEditing =
    editingSupplierId !== null && editingSupplierId === event?.id
  function handleSheetOpenChange(next: boolean) {
    if (!next) setEditingSupplierId(null)
    onOpenChange(next)
  }
  const inGrid = view.index >= 0
  const editing = form?.mode === "edit" ? event : null

  /** Leaving an edit returns to the view with Edit focused. */
  function backFromEdit<A extends unknown[]>(done: (...args: A) => void) {
    return (...args: A) => {
      if (form?.mode === "edit") editFocusRef.current = true
      done(...args)
    }
  }

  // J and K step like a mail client; typing in a field or a held modifier wins.
  function handleKeys(keyEvent: KeyboardEvent<HTMLDivElement>) {
    if (form || !event || !inGrid) return
    if (keyEvent.metaKey || keyEvent.ctrlKey || keyEvent.altKey) return
    const target = keyEvent.target
    if (
      target instanceof HTMLElement &&
      target.closest("input, textarea, [contenteditable='true']")
    )
      return
    const key = keyEvent.key.toLowerCase()
    if (key === "j" && view.index < view.total - 1) {
      keyEvent.preventDefault()
      view.onStep(1)
    } else if (key === "k" && view.index > 0) {
      keyEvent.preventDefault()
      view.onStep(-1)
    }
  }

  // The panel mounts CLOSED and keeps its event while closing: a first render
  // with `open` already true kills the enter transition.
  return (
    <Sheet open={open} onOpenChange={handleSheetOpenChange}>
      <SheetContent
        ref={popupRef}
        side="right"
        showCloseButton={false}
        // The view focuses the panel itself, since a first control would pop
        // its tooltip; the form focuses its first field, Debit.
        initialFocus={() =>
          form ? (firstFieldRef.current ?? true) : popupRef.current
        }
        finalFocus={finalFocus}
        onKeyDown={handleKeys}
        // Mira's Sheet sets a right sheet's edge, height and width under
        // `data-[side=right]:`, which outranks a plain utility, so the block's
        // inset panel is restated under the same variant.
        className="left-auto flex flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none data-[side=right]:inset-y-4 data-[side=right]:right-4 data-[side=right]:h-[calc(100svh-2rem)] data-[side=right]:w-[min(36rem,calc(100vw-2rem))] data-[side=right]:sm:max-w-none"
      >
        {form && (form.mode === "create" || editing) ? (
          <EntryForm
            // A fresh form per entry: a cancelled draft never comes back.
            key={editing ? `edit-${editing.id}` : `new-${nextEntryNumber}`}
            event={editing}
            entryNumber={nextEntryNumber}
            firstFieldRef={firstFieldRef}
            onSave={backFromEdit(onSaveEntry)}
            onCancel={backFromEdit(onCancelEntry)}
            onClose={() => onOpenChange(false)}
          />
        ) : event ? (
          <EventView
            event={event}
            tab={tab}
            onTabChange={setTab}
            onClose={() => onOpenChange(false)}
            takeEditFocus={takeEditFocus}
            canEditSupplier={canEditSupplier}
            supplierEditing={supplierEditing}
            onStartSupplierEdit={() => setEditingSupplierId(event?.id ?? null)}
            onSavedSupplier={(updated) => {
              setEditingSupplierId(null)
              onSupplierSaved?.(updated)
            }}
            onCancelSupplier={() => setEditingSupplierId(null)}
            {...view}
          />
        ) : (
          <SheetTitle className="sr-only">Ledger Entry</SheetTitle>
        )}
      </SheetContent>
    </Sheet>
  )
}
