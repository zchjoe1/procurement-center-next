"use client"

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import {
  DataGrid,
  dataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import type { FilterQuery } from "@/components/reui/filters/filters-types"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { useTable, type ExpandedState } from "@tanstack/react-table"
import { cn } from "cn"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { TooltipProvider } from "@/components/ui/tooltip"

import { CellTooltip } from "./cell-tip"
import { RowMenu } from "./cells"
import { createColumns, DEFAULT_SHOWN, visibilityOf } from "./columns"
import { railRowsFor } from "./country-rail"
import {
  applyDraft,
  COUNTRY_NAME,
  draftOf,
  foldText,
  KPIS,
  LATEST_MONTH,
  monthLabel,
  REGION_LABEL,
  storeFromDraft,
  STORES,
  type CountryCode,
  type Store,
  type StoreDraft,
  type StoreFormat,
} from "./data"
import { DeleteDialog, type PendingDelete } from "./delete-dialog"
import { useDemoState } from "./demo-state"
import { formatChange, formatKpi, formatPace, plural } from "./format"
import {
  GRID_ACTIONS,
  GridViewContext,
  RailViewContext,
  type GridActions,
  type GridView,
  type RailView,
} from "./grid-context"
import {
  ColumnsMenu,
  ExportMenu,
  FilterButton,
  HeaderSearch,
  MonthSelect,
} from "./grid-toolbar"
import {
  ICON_ON_PHONE,
  TOAST_ERROR_ICON,
  TOAST_SUCCESS_ICON,
  UI_ICONS,
} from "./icons"
import { baseLabel } from "./kpi-headers"
import {
  buildRows,
  countryRowsOf,
  formatRowId,
  maximaOf,
  padCountries,
  railSpans,
  readingOf,
  seriesOf,
  sourceOf,
  storeRowOf,
  TOTAL_ROW_ID,
  type Compare,
  type GridRow,
  type Reading,
  type SplitBy,
} from "./model"
import {
  EMPTY_FILTER_QUERY,
  matchesStoreFilters,
  type StoreItem,
} from "./store-filters"
import {
  StoreSheet,
  type StoreSheetActions,
  type StoreSheetState,
} from "./store-sheet"
import { TotalsRow } from "./totals-row"
import { CAP_BOX, DotSeparator, LEVEL_LABEL } from "./value-faces"

const UNDO_TOAST_MS = 8000
/** The one country open on load; the rest start folded. */
const OPEN_COUNTRY: CountryCode = "US"
const DEMO_STATES = ["empty", "loading", "error"] as const
const PHONE_QUERY = "(max-width: 767px)"

const SPLIT_UNIT: Record<SplitBy, string> = {
  store: "stores",
  market: "markets",
  region: "regions",
}

/** One body row height; the rail spans whole rows. */
const ROW_HEIGHT = 36

/** The totals stay in view at the scroll area's floor, on the format rows'
 *  grey, opaque so the rows pass under them. */
const STICKY_TOTALS =
  "[&_tfoot_td]:sticky [&_tfoot_td]:bottom-0 [&_tfoot_td]:z-40 [&_tfoot_td]:bg-[color-mix(in_oklab,var(--muted)_55%,var(--background))] dark:[&_tfoot_td]:text-foreground/85"

/** Format rows sit on a very light grey band, premixed so pinned cells keep
 *  it; it holds on hover, so ghost buttons keep their own hover fill. */
const FORMAT_BAND =
  " [&[data-row-id^=pad-]]:pointer-events-none [&[data-row-id^=pad-]]:hover:bg-transparent [&[data-row-id^=fmt-]>td:not([data-col-id=rail])]:bg-[color-mix(in_oklab,var(--muted)_55%,var(--background))]!"

/** Hairline scrollbars, as data-grid-advanced-7 draws them: a 1px rule for
 *  the track and a flush thumb, no gaps. */
const SCROLLBARS = cn(
  "[--data-grid-scrollbar-size:6px]",
  "[&_[data-slot=data-grid-scrollbar]]:m-0 [&_[data-slot=data-grid-scrollbar]]:p-0 [&_[data-slot=data-grid-scrollbar][data-orientation=horizontal]]:border-t-border",
  // Over the sticky totals (z 40), which would otherwise hide the sideways bar.
  "[&_[data-slot=data-grid-scrollbar][data-orientation=horizontal]]:z-50",
  "[&_[data-slot=data-grid-thumb]]:bg-neutral-200 dark:[&_[data-slot=data-grid-thumb]]:bg-neutral-700",
  // With a sticky header the bar is an overlay with no edge of its own. It
  // sits over the pinned cells (z-30 and up), which would otherwise cover it.
  "[&>div>[aria-hidden=true]]:inset-e-0 [&>div>[aria-hidden=true]]:z-50 [&>div>[aria-hidden=true]>div]:p-0",
  // The lane beside the header and the totals is unused, so it is hatched,
  // and their rules run on across it, so the grid stays whole.
  "[&>div>[aria-hidden=true]]:before:absolute [&>div>[aria-hidden=true]]:before:inset-x-0 [&>div>[aria-hidden=true]]:before:bottom-full [&>div>[aria-hidden=true]]:before:h-(--data-grid-scrollbar-header-height) [&>div>[aria-hidden=true]]:before:border-b [&>div>[aria-hidden=true]]:before:border-border [&>div>[aria-hidden=true]]:before:bg-[repeating-linear-gradient(45deg,color-mix(in_oklab,var(--border)_50%,transparent)_0_1px,transparent_1px_2px)]",
  "[&>div>[aria-hidden=true]]:after:absolute [&>div>[aria-hidden=true]]:after:inset-x-0 [&>div>[aria-hidden=true]]:after:top-full [&>div>[aria-hidden=true]]:after:h-20 [&>div>[aria-hidden=true]]:after:border-t [&>div>[aria-hidden=true]]:after:border-border [&>div>[aria-hidden=true]]:after:bg-[repeating-linear-gradient(45deg,color-mix(in_oklab,var(--border)_50%,transparent)_0_1px,transparent_1px_2px)]",
  // Over the header the track carries the band's two rules, as BandRules does.
  "[&>div>[aria-hidden=true]>div]:before:pointer-events-none [&>div>[aria-hidden=true]>div]:before:absolute [&>div>[aria-hidden=true]>div]:before:inset-x-0 [&>div>[aria-hidden=true]>div]:before:top-[calc(--spacing(16)-var(--data-grid-scrollbar-header-height))] [&>div>[aria-hidden=true]>div]:before:box-content [&>div>[aria-hidden=true]>div]:before:h-10 [&>div>[aria-hidden=true]>div]:before:border-y [&>div>[aria-hidden=true]>div]:before:border-border",
  // Isolated, so these layers stay under the sheets and dialogs above the grid.
  "relative isolate",
  // Overflowing rows give the bar its own lane, as wide as it, so the cell
  // border beside it stays clear; keyed on the root's attribute, never :has().
  "[&_[data-overflow-vertical=true]>[data-slot=scroll-area-viewport]]:pe-[6px]",
  "[&>div>[aria-hidden=true]>div>div]:end-0 [&>div>[aria-hidden=true]>div>div]:w-full [&>div>[aria-hidden=true]>div>div]:bg-neutral-200 dark:[&>div>[aria-hidden=true]>div>div]:bg-neutral-700"
)

/** A very light blue under the pointer, on every cell of the row, pinned and
 *  banded ones too, so the row reads as one line. */
const ROW_HOVER =
  " hover:[&>td]:bg-sky-50! dark:hover:[&>td]:bg-sky-950/40! [&[data-row-id^=fmt-]:hover>td:not([data-col-id=rail])]:bg-sky-50! dark:[&[data-row-id^=fmt-]:hover>td:not([data-col-id=rail])]:bg-sky-950/40!"

/** Rows hold one height, so a country rail lands on their lines. */
const TABLE_CLASS_NAMES = {
  base: `text-xs ${STICKY_TOTALS}`,
  edgeCell:
    "first:ps-(--frame-panel-header-px) last:pe-(--frame-panel-header-px)",
  // Dark mode steps the figures and store names back a touch.
  bodyRow: `[&>td]:h-9 [&>td]:py-0 dark:[&>td]:text-foreground/85 [&>td[data-col-id=rail]]:bg-transparent!${FORMAT_BAND}${ROW_HOVER}`,
}

function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE_QUERY)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

/** Phones freeze only the name, so the figures keep some room. */
function useIsPhone() {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false
  )
}

function notify(title: string, description: string, undo?: () => void) {
  toast.success(title, {
    icon: TOAST_SUCCESS_ICON,
    description,
    duration: undo ? UNDO_TOAST_MS : undefined,
    action: undo ? { label: "Undo", onClick: undo } : undefined,
  })
}

function warn(title: string, description: string) {
  toast.error(title, { icon: TOAST_ERROR_ICON, description })
}

const csvCell = (value: string) =>
  /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value

/** One line per row as shown, for the CSV and the clipboard. */
function tableOf(rows: GridRow[], month: number, compare: Compare) {
  const versus = baseLabel(month, compare)
  return [
    [
      "Name",
      "Level",
      "Market",
      ...KPIS.flatMap((kpi) => [
        `${kpi.label} ${monthLabel(month)}`,
        `${kpi.label} ${versus}`,
      ]),
      "Goal Pace",
      "Return Level",
      "KPIs Up",
    ],
    ...rows.map((row) => {
      const reading = row.reading
      return [
        row.label,
        row.kind === "store"
          ? "Store"
          : row.kind === "market"
            ? "Market"
            : "Region",
        row.market
          ? COUNTRY_NAME[row.market]
          : row.region
            ? REGION_LABEL[row.region]
            : "",
        ...KPIS.flatMap((kpi) => [
          formatKpi(kpi.id, reading.kpis[kpi.id].value),
          formatChange(kpi.id, reading.kpis[kpi.id].change),
        ]),
        reading.goal ? formatPace(reading.goal.pace) : "",
        reading.returnLevel ? LEVEL_LABEL[reading.returnLevel] : "",
        String(reading.momentum.up),
      ]
    }),
  ]
}

function downloadCsv(lines: string[][], name: string) {
  const csv = lines.map((line) => line.map(csvCell).join(",")).join("\n")
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" })
  )
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

const slugOf = (value: string) =>
  foldText(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

/** The grid's empty cell mutes its text; the title takes its weight back. */
function StateMessage({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action: ReactNode
}) {
  return (
    <Empty className="py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyTitle className="text-foreground">{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>{action}</EmptyContent>
    </Empty>
  )
}

/** The row's own actions button, where focus lands after a sheet or dialog. */
const actionsTriggerOf = (id: string | null) =>
  id
    ? document.querySelector<HTMLElement>(
        `[data-row-id="${id}"] [data-row-actions]`
      )
    : null

export function DataGridView() {
  const demo = useDemoState(DEMO_STATES)
  const [retried, setRetried] = useState(false)
  const failed = demo === "error" && !retried
  const [stores, setStores] = useState<Store[]>(STORES)
  // The empty demo starts with no stores; anything added afterwards stays.
  const emptiedRef = useRef(false)
  useEffect(() => {
    if (demo !== "empty" || emptiedRef.current) return
    emptiedRef.current = true
    setStores([])
  }, [demo])

  const [month, setMonth] = useState(LATEST_MONTH)
  // Every change reads against the same month last year.
  const compare: Compare = "yoy"
  const [split, setSplit] = useState<SplitBy>("store")
  const [shown, setShown] = useState<string[]>(DEFAULT_SHOWN)
  const [searchQuery, setSearchQuery] = useState("")
  const [filterQuery, setFilterQuery] =
    useState<FilterQuery>(EMPTY_FILTER_QUERY)
  // Format rows a fold closed: the board opens on the United States only.
  const [browseClosed, setBrowseClosed] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        STORES.flatMap((store) =>
          store.market === OPEN_COUNTRY
            ? []
            : [formatRowId(store.market, store.format)]
        )
      )
  )
  const [sheetState, setSheetState] = useState<StoreSheetState | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const originRef = useRef<HTMLElement | null>(null)
  const nextIndexRef = useRef(STORES.length)
  // A store just added inline, its name field open until committed.
  const [naming, setNaming] = useState<string | null>(null)
  const isPhone = useIsPhone()
  const headRef = useRef<HTMLDivElement>(null)

  // The rails' content sticks under the header, however tall it lays out.
  useLayoutEffect(() => {
    const root = headRef.current
    const head = root?.querySelector("thead")
    if (!root || !head) return
    const read = () =>
      root.style.setProperty(
        "--dga16-head",
        `${Math.round(head.getBoundingClientRect().height)}px`
      )
    read()
    const observer = new ResizeObserver(read)
    observer.observe(head)
    return () => observer.disconnect()
  }, [])

  // ── Derived ──

  const readings = useMemo(
    () =>
      new Map(
        stores.map((store) => [
          store.id,
          readingOf(sourceOf([store]), month, compare),
        ])
      ),
    [stores, month, compare]
  )

  const query = foldText(searchQuery.trim())
  // A search opens every format, so no match hides in a folded country;
  // folds made mid search last for it, and clearing it restores the board's.
  const [searchFold, setSearchFold] = useState<{
    query: string
    closed: ReadonlySet<string>
  }>({ query: "", closed: new Set() })
  if (searchFold.query !== query) setSearchFold({ query, closed: new Set() })
  const closed = query ? searchFold.closed : browseClosed
  const setClosed = (
    update:
      | ReadonlySet<string>
      | ((current: ReadonlySet<string>) => ReadonlySet<string>)
  ) => {
    if (!query) return setBrowseClosed(update)
    setSearchFold((current) => ({
      query: current.query,
      closed: typeof update === "function" ? update(current.closed) : update,
    }))
  }
  const filtered = useMemo(
    () =>
      stores.filter((store) => {
        const reading = readings.get(store.id)
        if (!reading) return false
        if (query && !store.searchText.includes(query)) return false
        const item: StoreItem = { store, reading }
        return matchesStoreFilters(item, filterQuery)
      }),
    [stores, readings, query, filterQuery]
  )

  const pending = failed || demo === "loading"
  const countryRows = useMemo(
    () => countryRowsOf(filtered, month, compare),
    [filtered, month, compare]
  )
  // The rows and their sums build without the folds; a fold only re-pads.
  const built = useMemo(
    () =>
      pending
        ? []
        : buildRows(filtered, readings, countryRows, split, month, compare),
    [pending, filtered, readings, countryRows, split, month, compare]
  )
  const blank = useMemo(
    () => readingOf(sourceOf([]), month, compare),
    [month, compare]
  )
  const rows = useMemo(
    () => padCountries(built, closed, railRowsFor(ROW_HEIGHT), blank),
    [built, closed, blank]
  )

  const total: Reading = useMemo(
    () => readingOf(sourceOf(pending ? [] : filtered), month, compare),
    [pending, filtered, month, compare]
  )
  const totalRow: GridRow = {
    id: TOTAL_ROW_ID,
    kind: split,
    label: "All stores",
    store: null,
    market: null,
    region: null,
    group: null,
    format: null,
    members: filtered,
    reading: total,
  }

  const series = useMemo(
    () => seriesOf(sourceOf(pending ? [] : filtered), compare),
    [pending, filtered, compare]
  )
  const rowHeight = ROW_HEIGHT
  const columns = useMemo(() => createColumns(rowHeight), [rowHeight])

  const formatIds = useMemo(
    () => rows.flatMap((row) => (row.kind === "format" ? [row.id] : [])),
    [rows]
  )
  const expanded: ExpandedState = useMemo(
    () =>
      Object.fromEntries(
        formatIds.filter((id) => !closed.has(id)).map((id) => [id, true])
      ),
    [formatIds, closed]
  )
  /** Each country's format rows, for its rail toggle. */
  const formatsByCountry = useMemo(() => {
    const map = new Map<CountryCode, string[]>()
    for (const row of rows) {
      if (row.kind !== "format" || !row.group) continue
      map.set(row.group, [...(map.get(row.group) ?? []), row.id])
    }
    return map
  }, [rows])
  const formatsOf = (code: CountryCode) => formatsByCountry.get(code) ?? []

  const table = useTable({
    features: dataGridFeatures,
    columns,
    data: rows,
    getRowId: (row) => row.id,
    getSubRows: (row) => row.subRows,
    getRowCanExpand: (row) => Boolean(row.original.subRows?.length),
    // No column orders the rows; every row shows, nothing pages.
    enableSorting: false,
    manualPagination: true,
    paginateExpandedRows: false,
    autoResetExpanded: false,
    state: {
      expanded,
      columnVisibility: visibilityOf(shown, split, isPhone),
      columnPinning: isPhone
        ? { start: ["name"], end: [] }
        : { start: ["rail", "name"], end: ["actions"] },
    },
    // The row chevron folds through here; every format it leaves shut closes.
    onExpandedChange: (updater) => {
      const next = typeof updater === "function" ? updater(expanded) : updater
      setClosed(
        new Set(
          formatIds.filter(
            (id) => next !== true && !(next as Record<string, boolean>)[id]
          )
        )
      )
    },
  })

  const modelRows = table.getRowModel().rows
  const spans = useMemo(() => railSpans(modelRows), [modelRows])
  const countries = useMemo(
    () =>
      new Map(
        countryRows.flatMap((row) => (row.market ? [[row.market, row]] : []))
      ),
    [countryRows]
  )
  const maxima = useMemo(() => maximaOf(built), [built])
  const allFolded =
    formatIds.length > 0 && formatIds.every((id) => closed.has(id))

  /** Every store row in view, in order: the sheet steps these. */
  const order = modelRows
    .filter((row) => row.original.kind === "store")
    .map((row) => row.id)

  // "/" jumps to search from anywhere in the block, unless a field has focus.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey) return
      const target = event.target as HTMLElement | null
      if (target?.closest("input, textarea, select, [contenteditable=true]"))
        return
      event.preventDefault()
      searchRef.current?.focus()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])

  // ── Actions ──

  const changeSplit = (next: SplitBy) => setSplit(next)

  const setOpen = (ids: string[], open: boolean) =>
    setClosed((current) => {
      const next = new Set(current)
      for (const id of ids) {
        if (open) next.delete(id)
        else next.add(id)
      }
      return next
    })

  /** Adds a pre-opening store under the country's format, named in place. */
  const addStore = (code: CountryCode, format: StoreFormat) => {
    const peers = stores.filter((store) => store.market === code)
    const taken = new Set(stores.map((store) => foldText(store.name)))
    let name = "New Store"
    for (let step = 2; taken.has(foldText(name)); step += 1) {
      name = `New Store ${step}`
    }
    const store = storeFromDraft(
      {
        name,
        market: code,
        format,
        status: "Pre-opening",
        managerId: peers[0]?.managerId ?? "mgr_ms",
        goal: "",
      },
      nextIndexRef.current++
    )
    setStores((current) => [...current, store])
    setOpen([formatRowId(code, format)], true)
    setNaming(store.id)
  }

  /** The typed name lands on the new store and it reports in; an empty one
   *  keeps the suggested name, a taken one keeps the field open. */
  const commitName = (id: string, typed: string) => {
    const store = stores.find((item) => item.id === id)
    if (!store) return setNaming(null)
    const name = typed.trim() || store.name
    const clash = stores.some(
      (item) => item.id !== id && foldText(item.name) === foldText(name)
    )
    if (clash) {
      warn("Name taken", "Another store has this name.")
      return
    }
    setStores((current) =>
      current.map((item) =>
        item.id === id ? applyDraft(item, { ...draftOf(item), name }) : item
      )
    )
    setNaming(null)
    notify(
      "Store added",
      `${name} joins ${COUNTRY_NAME[store.market]} under ${store.format}.`,
      () => setStores((current) => current.filter((item) => item.id !== id))
    )
  }

  const openSheet = (state: StoreSheetState, origin: HTMLElement | null) => {
    originRef.current = origin
    setSheetState(state)
    setSheetOpen(true)
  }

  const showStores = (row: GridRow) => {
    changeSplit("store")
    setSearchQuery(row.label)
  }

  const requestDelete = (
    ids: string[],
    name: string | null,
    origin: HTMLElement | null
  ) => {
    setPendingDelete({ ids, name, origin })
    setDeleteOpen(true)
  }

  const confirmDelete = () => {
    if (!pendingDelete) return
    const ids = new Set(pendingDelete.ids)
    const before = stores
    setStores((current) => current.filter((store) => !ids.has(store.id)))
    setDeleteOpen(false)
    if (sheetState && sheetState.mode !== "create" && ids.has(sheetState.id)) {
      setSheetOpen(false)
    }
    notify(
      ids.size === 1 ? "Store deleted" : "Stores deleted",
      `${pendingDelete.name ?? plural(ids.size, "store")} left the board.`,
      () => setStores(before)
    )
  }

  const exportRows = (list: GridRow[], name: string) => {
    downloadCsv(
      tableOf(
        list.filter((row) => row.kind !== "pad"),
        month,
        compare
      ),
      name
    )
    notify(
      "CSV downloaded",
      `${plural(list.length, "row")}, ${monthLabel(month)} ${baseLabel(month, compare)}.`
    )
  }

  const copyRows = (list: GridRow[], done: string) => {
    const lines = tableOf(
      list.filter((row) => row.kind !== "pad"),
      month,
      compare
    )
    // A single row copies its figures only; a table keeps its header line.
    const text = (list.length === 1 ? lines.slice(1) : lines)
      .map((line) => line.join("\t"))
      .join("\n")
    if (!navigator.clipboard) {
      warn("Copy unavailable", "This browser blocks clipboard access here.")
      return
    }
    navigator.clipboard.writeText(text).then(
      () => notify(list.length === 1 ? "Row copied" : "Table copied", done),
      () => warn("Copy blocked", "Allow clipboard access, then try again.")
    )
  }

  // The latest handlers, read through a ref, so the context only changes
  // with the figures it carries and memoised cells skip every other render.
  const actions: GridActions = {
    // One press closes every format of the country, or opens them all.
    onToggleCountry: (code) => {
      const ids = formatsOf(code)
      setOpen(ids, !ids.some((id) => !closed.has(id)))
    },
    onToggleAllCountries: () => {
      setOpen(formatIds, allFolded)
    },
    onAddStore: addStore,
    onCommitName: commitName,
    onPickMonth: setMonth,
    onSplitChange: changeSplit,
    onView: (row) => {
      if (row.kind === "pad") return
      if (row.kind === "format") return setOpen([row.id], closed.has(row.id))
      if (row.kind !== "store") return showStores(row)
      openSheet(
        { mode: "view", id: row.id, fromView: false },
        actionsTriggerOf(row.id)
      )
    },
    onEdit: (row) =>
      openSheet(
        { mode: "edit", id: row.id, fromView: false },
        actionsTriggerOf(row.id)
      ),
    onDelete: (row, origin) =>
      requestDelete([row.id], row.label, origin ?? actionsTriggerOf(row.id)),
    onExportRow: (row) => exportRows([row], `${slugOf(row.label)}-kpis.csv`),
    onCopyRow: (row) =>
      copyRows([row], `${row.label}, ${monthLabel(month)}, ready to paste.`),
    onShowStores: showStores,
  }
  const actionsRef = useRef(actions)
  useLayoutEffect(() => {
    actionsRef.current = actions
  })
  const stableActions = useMemo(
    () =>
      Object.fromEntries(
        GRID_ACTIONS.map((key) => [
          key,
          (...args: unknown[]) =>
            (actionsRef.current[key] as (...args: unknown[]) => unknown)(
              ...args
            ),
        ])
      ) as unknown as GridActions,
    []
  )
  const view: GridView = useMemo(
    () => ({
      ...stableActions,
      month,
      compare,
      split,
      pending,
      total,
      maxima,
      series,
      rowHeight,
      countries,
      naming,
    }),
    [
      stableActions,
      month,
      compare,
      split,
      pending,
      total,
      maxima,
      series,
      rowHeight,
      countries,
      naming,
    ]
  )
  const railView: RailView = useMemo(
    () => ({
      spans,
      // Read at render, so a fold reaches the rails through `closed`.
      isCountryOpen: (code: CountryCode) =>
        (formatsByCountry.get(code) ?? []).some((id) => !closed.has(id)),
      allFolded,
    }),
    [spans, formatsByCountry, closed, allFolded]
  )

  const sheetStore =
    sheetState && sheetState.mode !== "create"
      ? (stores.find((store) => store.id === sheetState.id) ?? null)
      : null
  const sheetReading = sheetStore ? (readings.get(sheetStore.id) ?? null) : null
  const names = useMemo(
    () => new Set(stores.map((store) => foldText(store.name))),
    [stores]
  )

  const sheetActions: StoreSheetActions = {
    onCreate: (draft: StoreDraft) => {
      const store = storeFromDraft(draft, nextIndexRef.current++)
      setStores((current) => [...current, store])
      // The new store opens in the view, so its record shows at once.
      setSheetState({ mode: "view", id: store.id, fromView: false })
      notify(
        "Store added",
        `${store.name} joins the board with no sales yet.`,
        () => {
          setStores((current) => current.filter((item) => item.id !== store.id))
          setSheetOpen(false)
        }
      )
    },
    onSave: (store, draft) => {
      const next = applyDraft(store, draft)
      setStores((current) =>
        current.map((item) => (item.id === store.id ? next : item))
      )
      if (sheetState?.mode === "edit" && sheetState.fromView) {
        setSheetState({ mode: "view", id: store.id, fromView: false })
      } else {
        setSheetOpen(false)
      }
      notify("Store saved", `${next.name} is up to date.`, () =>
        setStores((current) =>
          current.map((item) => (item.id === store.id ? store : item))
        )
      )
    },
    onBack: (store) =>
      setSheetState({ mode: "view", id: store.id, fromView: false }),
    onEdit: (store) =>
      setSheetState({ mode: "edit", id: store.id, fromView: true }),
    onExport: (store) => {
      const reading = readings.get(store.id)
      if (!reading) return
      exportRows([storeRowOf(store, reading)], `${slugOf(store.name)}-kpis.csv`)
    },
    onDelete: (store) => requestDelete([store.id], store.name, null),
    onOpenStore: (id) => setSheetState({ mode: "view", id, fromView: false }),
  }

  const unit = SPLIT_UNIT[split]
  const markets = new Set(filtered.map((store) => store.market)).size

  const emptyMessage = failed ? (
    <StateMessage
      icon={UI_ICONS.error}
      title="KPIs Did Not Load"
      description="The sales feed timed out. Try again in a moment."
      action={
        <Button
          type="button"
          variant="outline"
          onClick={() => setRetried(true)}
        >
          {UI_ICONS.reset}
          Retry
        </Button>
      }
    />
  ) : stores.length === 0 ? (
    <StateMessage
      icon={UI_ICONS.store}
      title="No Stores Yet"
      description="Add a store to start reading its monthly KPIs."
      action={
        <Button
          type="button"
          onClick={(event) =>
            openSheet({ mode: "create" }, event.currentTarget)
          }
        >
          {UI_ICONS.plus}
          Add Store
        </Button>
      }
    />
  ) : (
    <StateMessage
      icon={UI_ICONS.searchEmpty}
      title="No Matching Stores"
      description="Loosen a filter or clear the search."
      action={
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setSearchQuery("")
            setFilterQuery(EMPTY_FILTER_QUERY)
          }}
        >
          {UI_ICONS.clearFilter}
          Clear Filters
        </Button>
      }
    />
  )

  return (
    <GridViewContext.Provider value={view}>
      <RailViewContext.Provider value={railView}>
        <TooltipProvider delay={200}>
          <DataGrid
            table={table}
            recordCount={rows.length}
            emptyMessage={emptyMessage}
            isLoading={demo === "loading"}
            loadingMode="skeleton"
            onRowClick={view.onView}
            tableLayout={{
              dense: true,
              cellBorder: true,
              columnsResizable: false,
              columnsPinnable: true,
              headerSticky: true,
              // The header reads on the panel fill, so every header button keeps its hover.
              headerBackground: false,
            }}
            tableClassNames={TABLE_CLASS_NAMES}
          >
            <Frame
              dense
              variant="default"
              spacing="default"
              className="group/grid w-full"
            >
              <FrameHeader className="flex-row flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div className="flex min-w-0 flex-col gap-px">
                  <FrameTitle>Store KPIs</FrameTitle>
                  <FrameDescription className="flex h-4 flex-wrap items-center gap-x-1.5 text-xs">
                    <span className={cn(CAP_BOX, "tabular-nums")}>
                      {monthLabel(month)} {baseLabel(month, compare)}
                    </span>
                    <DotSeparator />
                    <span className={cn(CAP_BOX, "tabular-nums")}>
                      {plural(filtered.length, "store")}
                    </span>
                    <DotSeparator className="max-sm:hidden" />
                    <span className={cn(CAP_BOX, "tabular-nums max-sm:hidden")}>
                      {plural(markets, "market")}
                    </span>
                  </FrameDescription>
                </div>
                {/* One cell for both bars: the selection bar lays over the
                toolbar, so the band and the rows never shift. */}
                <div className="grid min-w-0 *:col-start-1 *:row-start-1 max-sm:w-full">
                  <div
                    className={cn(
                      "flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full"
                    )}
                  >
                    <ButtonGroup
                      aria-label="Grid tools"
                      className="max-sm:w-full"
                    >
                      <HeaderSearch
                        searchRef={searchRef}
                        value={searchQuery}
                        onChange={(value) => {
                          setSearchQuery(value)
                        }}
                      />
                      <FilterButton
                        query={filterQuery}
                        onQueryChange={(next) => {
                          setFilterQuery(next)
                        }}
                      />
                      <ColumnsMenu value={shown} onValueChange={setShown} />
                      <ExportMenu
                        count={rows.length}
                        unit={unit}
                        onCsv={() =>
                          exportRows(
                            rows,
                            `store-kpis-${slugOf(monthLabel(month))}-${split}.csv`
                          )
                        }
                        onCopyTable={() =>
                          copyRows(
                            rows,
                            `${plural(rows.length, "row")}, ready to paste.`
                          )
                        }
                      />
                    </ButtonGroup>
                    <MonthSelect month={month} onChange={setMonth} />
                    <Button
                      type="button"
                      className={ICON_ON_PHONE}
                      aria-label="Add Store"
                      onClick={(event) =>
                        openSheet({ mode: "create" }, event.currentTarget)
                      }
                    >
                      {UI_ICONS.plus}
                      <span className={cn(CAP_BOX, "max-sm:sr-only")}>
                        Add Store
                      </span>
                    </Button>
                  </div>
                </div>
              </FrameHeader>

              <FramePanel className="p-0">
                <div ref={headRef} className={SCROLLBARS}>
                  <DataGridScrollArea className="h-128 md:h-[840px]">
                    <DataGridTable
                      footerContent={
                        rows.length > 0 ? (
                          <TotalsRow
                            table={table}
                            row={totalRow}
                            count={
                              split === "store" ? filtered.length : rows.length
                            }
                            unit={unit}
                            // A store list fills the area, its total pinned at
                            // the floor; a split ends short, so its total closes.
                            closed={split !== "store"}
                          />
                        ) : undefined
                      }
                    />
                  </DataGridScrollArea>
                </div>
              </FramePanel>
            </Frame>
          </DataGrid>
          <CellTooltip />
          <RowMenu />
        </TooltipProvider>

        <StoreSheet
          state={sheetState}
          store={sheetStore}
          reading={sheetReading}
          month={month}
          compare={compare}
          order={order}
          names={names}
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          returnFocus={() => {
            const origin = originRef.current
            if (origin?.isConnected) return origin
            const id =
              sheetState?.mode === "create" ? null : (sheetState?.id ?? null)
            return actionsTriggerOf(id) ?? searchRef.current ?? true
          }}
          actions={sheetActions}
        />

        <DeleteDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          pending={pendingDelete}
          onConfirm={confirmDelete}
          fallbackFocus={() => searchRef.current}
        />
      </RailViewContext.Provider>
    </GridViewContext.Provider>
  )
}