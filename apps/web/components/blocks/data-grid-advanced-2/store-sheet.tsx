/**
 * One floating sheet, three modes: a tabbed store view, the edit form and the
 * New Store form. It stays mounted while closed, so it always opens and closes
 * through its own transition; the parent keeps the last record shown.
 */
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  ButtonGroup,
  ButtonGroupText,
} from "@/components/ui/button-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { TOAST_ERROR_ICON, type StoreFormat } from "./data"
import { UI_ICONS } from "./icons"
import { STATUS_ACTION } from "./store-cells"
import {
  NAME_FIELD,
  SHEET_BODY,
  SHEET_SHELL,
  StoreForm,
  type StoreFormActions,
} from "./store-form"
import { type FormatBand, type StoreRecord } from "./store-metrics"
import {
  StoreOverviewTab,
  type CostShares,
  type SectionState,
} from "./store-overview-tab"
import { peersOf, StorePeersTab } from "./store-peers-tab"
import { StoreTrendTab } from "./store-trend-tab"
import {
  BAR_TOKENS,
  DotSeparator,
  GeoPathFace,
  ManagerFace,
  StatusFace,
} from "./value-faces"

export type StoreSheetState =
  { mode: "view" | "edit"; id: string } | { mode: "create" }

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "trend", label: "Trend" },
  { value: "peers", label: "Peers" },
] as const

type SheetTab = (typeof TABS)[number]["value"]

/** Every section opens first; the choice holds while stepping stores. */
const ALL_SECTIONS = ["pnl", "details", "quarters", "trend", "versus", "peers"]

export interface StoreSheetActions extends StoreFormActions {
  onEdit: (store: StoreRecord) => void
  onSetStatus: (store: StoreRecord) => void
  onDuplicate: (store: StoreRecord) => void
  onExport: (store: StoreRecord) => void
  onDelete: (store: StoreRecord) => void
  /** Shows another store in the open sheet. */
  onOpenStore: (id: string) => void
}

/** Mono id with an inline copy swap; a refused clipboard says so. */
function StoreIdChip({ id }: { id: string }) {
  const [copied, setCopied] = useState(false)
  const resetTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (resetTimer.current) window.clearTimeout(resetTimer.current)
    }
  }, [])

  function handleCopy() {
    const failed = () =>
      toast.error("Copy failed", {
        icon: TOAST_ERROR_ICON,
        className: "pointer-events-auto",
        description: "Clipboard access was blocked.",
      })
    if (!navigator.clipboard) {
      failed()
      return
    }
    navigator.clipboard.writeText(id).then(() => {
      setCopied(true)
      if (document.documentElement.dataset.demo === "frozen") return
      if (resetTimer.current) window.clearTimeout(resetTimer.current)
      resetTimer.current = window.setTimeout(() => setCopied(false), 2000)
    }, failed)
  }

  return (
    <div className="flex min-w-0 items-center gap-1">
      <span className="text-muted-foreground min-w-0 truncate font-mono text-xs">
        {id}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={copied ? "Store ID copied" : "Copy store ID"}
        onClick={handleCopy}
      >
        {copied ? UI_ICONS.check : UI_ICONS.copy}
      </Button>
    </div>
  )
}

/** Steps through the grid's rows in their current filter and sort. */
function RecordNavigator({
  position,
  onStep,
}: {
  position: { index: number; total: number }
  onStep: (direction: 1 | -1) => void
}) {
  return (
    <ButtonGroup aria-label="Stores in view">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Previous store"
              disabled={position.index === 0}
              onClick={() => onStep(-1)}
            />
          }
        >
          {UI_ICONS.previous}
        </TooltipTrigger>
        <TooltipContent>Previous store</TooltipContent>
      </Tooltip>
      <ButtonGroupText className="min-w-16 justify-center text-xs tabular-nums">
        {position.index + 1} of {position.total}
      </ButtonGroupText>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Next store"
              disabled={position.index === position.total - 1}
              onClick={() => onStep(1)}
            />
          }
        >
          {UI_ICONS.next}
        </TooltipTrigger>
        <TooltipContent>Next store</TooltipContent>
      </Tooltip>
    </ButtonGroup>
  )
}

function StoreView({
  store,
  count,
  peers,
  groupShares,
  position,
  onStep,
  tab,
  onTabChange,
  sections,
  actions,
}: {
  store: StoreRecord
  count: number
  peers: StoreRecord[]
  groupShares: CostShares | null
  position: { index: number; total: number } | null
  onStep: (direction: 1 | -1) => void
  tab: SheetTab
  onTabChange: (tab: SheetTab) => void
  sections: SectionState
  actions: StoreSheetActions
}) {
  const statusAction = STATUS_ACTION[store.status]

  return (
    <>
      {/* Header band */}
      <div className="flex shrink-0 flex-col border-b px-5 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <StoreIdChip id={store.id} />
          <div className="flex shrink-0 items-center gap-1">
            {position ? (
              <RecordNavigator position={position} onStep={onStep} />
            ) : null}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="More actions"
                  />
                }
              >
                {UI_ICONS.more}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Store</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => actions.onDuplicate(store)}>
                    {UI_ICONS.duplicate}
                    Duplicate
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => actions.onExport(store)}>
                    {UI_ICONS.download}
                    Export P&L
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => actions.onDelete(store)}
                  >
                    {UI_ICONS.trash}
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <SheetClose
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Close"
                />
              }
            >
              {UI_ICONS.close}
            </SheetClose>
          </div>
        </div>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2">
          <SheetTitle className="min-w-0 truncate text-lg">
            {store.name}
          </SheetTitle>
          <StatusFace status={store.status} />
        </div>
        <SheetDescription className="mt-1">
          {/* Each dot leads its item, so a wrap never ends a line on one;
            phones give the path its own line. */}
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="flex min-w-0 max-sm:basis-full">
              <GeoPathFace place={store} />
            </span>
            <span className="flex items-center gap-1.5">
              <DotSeparator className="max-sm:hidden" />
              <span>{store.format}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <DotSeparator />
              <ManagerFace managerId={store.managerId} />
            </span>
          </span>
        </SheetDescription>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => actions.onEdit(store)}>
            {UI_ICONS.edit}
            Edit
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => actions.onSetStatus(store)}
          >
            {statusAction.icon === "refit" ? UI_ICONS.refit : UI_ICONS.open}
            {statusAction.label}
          </Button>
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = TABS.find((item) => item.value === value)
          if (next) onTabChange(next.value)
        }}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <div className="shrink-0 border-b px-5">
          <TabsList
            variant="line"
            className="no-scrollbar -mb-px h-10! max-w-full gap-5 overflow-x-auto bg-transparent p-0 max-sm:gap-3"
          >
            {TABS.map((item) => (
              <TabsTrigger
                key={item.value}
                value={item.value}
                className="h-full! flex-none gap-1.5 px-0 text-sm font-medium after:-bottom-px!"
              >
                {item.label}
                {item.value === "peers" ? (
                  <Badge
                    variant="outline"
                    radius="full"
                    className="tabular-nums"
                  >
                    {peers.length}
                  </Badge>
                ) : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <div className={SHEET_BODY}>
          <div className="flex flex-col gap-3 px-5 py-5">
            <TabsContent value="overview" className="flex flex-col gap-3">
              <StoreOverviewTab
                store={store}
                count={count}
                groupShares={groupShares}
                sections={sections}
                onViewTrend={() => onTabChange("trend")}
                onSetStatus={() => actions.onSetStatus(store)}
              />
            </TabsContent>
            <TabsContent value="trend" className="flex flex-col gap-3">
              <StoreTrendTab store={store} sections={sections} />
            </TabsContent>
            <TabsContent value="peers" className="flex flex-col gap-3">
              <StorePeersTab
                store={store}
                peers={peers}
                sections={sections}
                onOpenStore={actions.onOpenStore}
              />
            </TabsContent>
          </div>
        </div>
      </Tabs>
    </>
  )
}

// ── Shell ──

export function StoreSheet({
  state,
  store,
  stores,
  order,
  groupShares,
  bands,
  names,
  open,
  onOpenChange,
  returnFocus,
  actions,
}: {
  /** The retained state: still set while the sheet animates out. */
  state: StoreSheetState | null
  store: StoreRecord | null
  /** Every store: the rank denominator and the region peers. */
  stores: StoreRecord[]
  /** The grid's rows in view, in order, for the record navigator. */
  order: string[]
  groupShares: CostShares | null
  bands: Record<StoreFormat, FormatBand | null>
  names: Set<string>
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Where focus lands on close: an element, true for the default, false for none. */
  returnFocus: () => HTMLElement | boolean
  actions: StoreSheetActions
}) {
  const popupRef = useRef<HTMLDivElement>(null)
  // Both live outside the keyed view, so they hold while stepping stores.
  const [tab, setTab] = useState<SheetTab>("overview")
  const [openSections, setOpenSections] = useState(ALL_SECTIONS)
  const [announcement, setAnnouncement] = useState("")
  const viewing = state?.mode === "view"

  // Each fresh open starts on Overview; stepping and editing keep the tab.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setTab("overview")
  }

  const sections: SectionState = {
    isOpen: (id) => openSections.includes(id),
    setOpen: (id, next) =>
      setOpenSections((current) =>
        next
          ? [...current.filter((item) => item !== id), id]
          : current.filter((item) => item !== id)
      ),
  }

  let body: ReactNode = <SheetTitle className="sr-only">Store</SheetTitle>
  if (state?.mode === "create") {
    body = (
      <StoreForm
        key="create"
        store={null}
        names={names}
        bands={bands}
        actions={actions}
      />
    )
  } else if (state && store) {
    const index = order.indexOf(store.id)
    const position = index >= 0 ? { index, total: order.length } : null
    body =
      state.mode === "edit" ? (
        <StoreForm
          key={`edit-${store.id}`}
          store={store}
          names={names}
          bands={bands}
          actions={actions}
        />
      ) : (
        <StoreView
          key={store.id}
          store={store}
          count={stores.length}
          peers={peersOf(store, stores)}
          groupShares={groupShares}
          position={position}
          onStep={(direction) => {
            const next = order[index + direction]
            if (!next) return
            setAnnouncement(`Store ${index + direction + 1} of ${order.length}`)
            actions.onOpenStore(next)
          }}
          tab={tab}
          onTabChange={setTab}
          sections={sections}
          actions={actions}
        />
      )
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={popupRef}
        side="right"
        showCloseButton={false}
        // The view focuses the panel itself; a form opens on its Name field.
        initialFocus={() =>
          viewing
            ? (popupRef.current ?? true)
            : (popupRef.current?.querySelector<HTMLElement>(NAME_FIELD) ?? true)
        }
        finalFocus={returnFocus}
        className={cn(SHEET_SHELL, BAR_TOKENS)}
      >
        {body}
        <span role="status" className="sr-only">
          {announcement}
        </span>
      </SheetContent>
    </Sheet>
  )
}