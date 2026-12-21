/**
 * ReUI data-grid-table 的纯函数 / 常量助手（2026-12-21 自 data-grid-table.tsx 拆出）。
 * 单元格间距、钉列样式、树形缩进、列宽拖拽事件、行/表头分组与尺寸计算等；
 * 组件主体仍在 data-grid-table.tsx（文件开头的导出名保持不变）。
 */
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  Ref,
  TouchEvent as ReactTouchEvent,
} from "react"
import { flexRender } from "@tanstack/react-table"
import type { Cell, Column, Header, Row } from "@tanstack/react-table"

import {
  getDataGridHeaderSpans,
  type DataGridAutoSizeController,
  type DataGridFeatures,
  type DataGridLayoutProps,
  type DataGridTableInstance,
} from "@/components/reui/data-grid/data-grid"

import { PlusIcon } from "lucide-react"

// Static spacing lookups; called once per cell, so they stay plain string
// picks instead of runtime variant machinery.
export const headerCellSpacingVariants = ({ size }: { size?: "dense" | "default" }) =>
  size === "dense" ? "px-2 h-8" : "px-3"

export const bodyCellSpacingVariants = ({ size }: { size?: "dense" | "default" }) =>
  size === "dense" ? "px-2 py-1.5" : "px-3 py-2"

// The truncation wrapper used when cell selection is on: it consumes the
// td padding with negative margins and restores it as its own, so its
// overflow clips at exactly the boundary the td's `truncate` used to clip
// at - including custom cells that pull into the padding the same way.
export const bodyCellTruncateWrapVariants = ({
  size,
}: {
  size?: "dense" | "default"
}) =>
  size === "dense"
    ? "-mx-2 -my-1.5 truncate px-2 py-1.5"
    : "-mx-3 -my-2 truncate px-3 py-2"

export const footerCellSpacingVariants = ({ size }: { size?: "dense" | "default" }) =>
  size === "dense" ? "px-2 py-1.5" : "px-3 py-2"

export function getPinningStyles<TData extends object>(
  column: Column<DataGridFeatures, TData, unknown>
): CSSProperties {
  const isPinned = column.getIsPinned()

  return {
    // Logical offsets: TanStack's "left"/"right" buckets are start/end
    // semantics, so pinned columns stick to the correct edge in RTL too
    // (identical to left/right in LTR).
    insetInlineStart:
      isPinned === "start" ? `${column.getStart("start")}px` : undefined,
    insetInlineEnd:
      isPinned === "end" ? `${column.getAfter("end")}px` : undefined,
    position: isPinned ? "sticky" : undefined,
    transform: isPinned ? "translateZ(0)" : undefined,
    contain: isPinned ? "paint" : undefined,
    width: column.getSize(),
    zIndex: isPinned ? 30 : undefined,
    backgroundClip: isPinned ? "padding-box" : undefined,
  }
}

// Shared indent contract for tree rows: DataGridTableRowExpand consumes it,
// and fully custom cells can reuse it for depth alignment without the
// built-in toggle.
export function getDataGridTreeIndentStyle<TData extends object>(
  row: Row<DataGridFeatures, TData>,
  indent: number = 20
): CSSProperties {
  return {
    "--data-grid-tree-padding": `${row.depth * indent}px`,
  } as CSSProperties
}

export function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (!ref) return

  if (typeof ref === "function") {
    ref(value)
    return
  }

  ;(ref as { current: T | null }).current = value
}

/**
 * Nearest scroll-area viewport that belongs to THIS grid. A viewport outside
 * the grid's own container (e.g. a page-level ScrollArea) would make the
 * width measurement - and the virtualizer - bind the wrong box.
 */
export function getDataGridScrollAreaViewport(node: HTMLElement): HTMLElement | null {
  const scrollViewport = node.closest(
    '[data-slot="scroll-area-viewport"]'
  ) as HTMLElement | null

  if (!scrollViewport) return null

  const gridContainer = node.closest('[data-slot="data-grid"]')
  if (gridContainer && !gridContainer.contains(scrollViewport)) return null

  return scrollViewport
}

/**
 * The box whose width the fill strip tops up to: the grid's own scroll
 * viewport, else the table viewport's parent. The live resize session and
 * the viewport's fill sync must measure the same box, or the fill jumps at
 * release.
 */
export function getDataGridTableFillMeasurementTarget(node: HTMLElement): HTMLElement {
  return getDataGridScrollAreaViewport(node) ?? node.parentElement ?? node
}

/**
 * True for an event that reached this element only through a React portal.
 * React bubbles synthetic events along the React tree, so a pick in an
 * in-cell Select, popover or combobox (its content portalled into <body>)
 * still reaches the cell and the row. Those must not start or extend a cell
 * selection or fire onRowClick: the selection session then swallowed the
 * mouse pick, and the row kept its stale value.
 */
export function isDataGridPortalEvent(event: {
  currentTarget: Element
  target: EventTarget | null
}) {
  // Duck-typed, not `instanceof Node`: a grid mounted into an iframe's
  // document is another realm, where that check fails for every target.
  const target = event.target as Node | null
  return !(
    typeof target?.nodeType === "number" && event.currentTarget.contains(target)
  )
}

type DataGridResizeStartEvent =
  ReactMouseEvent<HTMLElement> | ReactTouchEvent<HTMLElement>

type DataGridResizeDocumentEvent = globalThis.MouseEvent | globalThis.TouchEvent

function isDataGridTouchEvent(
  event: DataGridResizeStartEvent | DataGridResizeDocumentEvent
): event is ReactTouchEvent<HTMLElement> | globalThis.TouchEvent {
  return "touches" in event
}

type DataGridTouchListLike = {
  length: number
  item: (index: number) => { identifier: number; clientX: number } | null
}

function findTouchClientX(list: DataGridTouchListLike, identifier: number) {
  for (let i = 0; i < list.length; i++) {
    const touch = list.item(i)
    if (touch && touch.identifier === identifier) return touch.clientX
  }

  return undefined
}

function getDataGridResizeEventClientX(
  event: DataGridResizeStartEvent | DataGridResizeDocumentEvent,
  touchIdentifier?: number
) {
  if (isDataGridTouchEvent(event)) {
    if (typeof touchIdentifier === "number") {
      return (
        findTouchClientX(event.touches, touchIdentifier) ??
        findTouchClientX(event.changedTouches, touchIdentifier)
      )
    }

    return event.touches[0]?.clientX ?? event.changedTouches[0]?.clientX
  }

  return event.clientX
}

export function startDataGridColumnResizeOnEnd<TData extends object>(
  event: DataGridResizeStartEvent,
  header: Header<DataGridFeatures, TData, unknown>,
  table: DataGridTableInstance<TData>,
  /**
   * Live mode: per-move width updates go straight to the table element's
   * `--col/--header` variables, so cells track the pointer with ZERO React
   * renders; state is written twice per drag (start marker, release commit)
   * instead of per mousemove - which re-renders the consumer's whole tree.
   */
  live = false,
  /** Live mode previews the meta.autoSize reflow with it, so nothing jumps. */
  autoSize?: DataGridAutoSizeController
): (() => void) | undefined {
  const column = table.getColumn(header.column.id)

  if (!column || !column.getCanResize()) return
  const isTouchSession = isDataGridTouchEvent(event)
  if (isTouchSession && event.touches.length > 1) return

  event.persist?.()

  const ownerDocument = event.currentTarget.ownerDocument
  const ownerWindow = ownerDocument.defaultView
  const previousBodyCursor = ownerDocument.body.style.cursor
  const previousDocumentCursor = ownerDocument.documentElement.style.cursor
  const startSize = header.getSize()
  // Track the initiating finger so a second touch cannot move or commit the
  // resize with the wrong clientX.
  const touchIdentifier = isTouchSession
    ? event.touches[0]?.identifier
    : undefined
  const dragStartClientX = getDataGridResizeEventClientX(event, touchIdentifier)
  const headerCell = event.currentTarget.closest("th")
  const headerRect = headerCell?.getBoundingClientRect()
  const liveTableElement = live ? headerCell?.closest("table") : null
  // Live mode moves only the resized columns' variables, so the table and
  // viewport widths and the fill strip have to move with them, or
  // table-layout: fixed spreads the difference across every column until
  // the commit. Each is written in the exact form the commit render and
  // syncFillWidth produce, so the handover at release is seamless. A
  // standalone virtual viewport is the scroll container at width auto, and
  // keeps it.
  const liveViewportElement =
    liveTableElement?.closest<HTMLElement>(
      '[data-slot="data-grid-table-viewport"]'
    ) ?? null
  const liveViewportWidthIsComputed =
    !!liveViewportElement?.style.width.startsWith("calc(")
  const liveContainerWidth = liveViewportElement
    ? getDataGridTableFillMeasurementTarget(liveViewportElement).clientWidth
    : 0
  const totalSizeStart = table.getTotalSize()
  const fillColumnId = table
    .getVisibleLeafColumns()
    .find((visibleColumn) => visibleColumn.columnDef.meta?.fillWidth)?.id
  const leafColumns = getDataGridHeaderLeafColumns(header)
  // An end-pinned column is anchored at its end edge and grows from its
  // START edge, so its whole resize geometry runs mirrored, exactly like
  // RTL: the anchor is the opposite edge and the drag direction inverts.
  // A group's own pin state reads "start" when ANY leaf is, so its leaves
  // decide.
  const resizeRtl =
    (table.options.columnResizeDirection === "rtl") !==
    (leafColumns[0]?.getIsPinned() === "end")
  const startOffset =
    headerRect &&
    Number.isFinite(resizeRtl ? headerRect.left : headerRect.right)
      ? resizeRtl
        ? headerRect.left
        : headerRect.right
      : dragStartClientX

  if (typeof dragStartClientX !== "number" || typeof startOffset !== "number") {
    return
  }

  ownerDocument.body.style.cursor = "col-resize"
  ownerDocument.documentElement.style.cursor = "col-resize"

  const columnSizingStart = leafColumns.map(
    (leafColumn) => [leafColumn.id, leafColumn.getSize()] as [string, number]
  )
  // Group and merged header cells size from their own variables, which
  // must follow their leaves through a live drag too.
  const liveSpanningHeaders = liveTableElement
    ? getDataGridTableAllFlatHeaders(table)
        .filter((flatHeader) => flatHeader.subHeaders.length > 0)
        .map((flatHeader) => ({
          id: flatHeader.id,
          leaves: getDataGridHeaderLeafColumns(flatHeader).map(
            (leafColumn) =>
              [leafColumn.id, leafColumn.getSize()] as [string, number]
          ),
        }))
    : []
  const directionMultiplier = resizeRtl ? -1 : 1

  // Clamp the drag to the leaf columns' min/max sizes so the preview
  // indicator matches what the commit will produce (no overshoot followed by
  // a snap-back on release). columnDef always carries resolved defaults.
  let minDeltaPercentage = -0.999999
  let maxDeltaPercentage = Number.POSITIVE_INFINITY
  columnSizingStart.forEach(([columnId, headerSize]) => {
    if (headerSize <= 0) return

    const leafColumn = table.getColumn(columnId)
    const minSize = leafColumn?.columnDef.minSize
    const maxSize = leafColumn?.columnDef.maxSize

    if (typeof minSize === "number") {
      minDeltaPercentage = Math.max(
        minDeltaPercentage,
        minSize / headerSize - 1
      )
    }
    if (typeof maxSize === "number" && Number.isFinite(maxSize)) {
      maxDeltaPercentage = Math.min(
        maxDeltaPercentage,
        maxSize / headerSize - 1
      )
    }
  })

  let lastClientX = dragStartClientX
  let ended = false
  // The autoSize column's previewed width, committed with the drag at release.
  let autoSizePreview: { columnId: string; size: number } | null = null
  const stopListeners: Array<() => void> = []

  const updateOffset = (clientXPos?: number, commit = false) => {
    if (typeof clientXPos !== "number") return

    lastClientX = clientXPos

    const nextColumnSizing: Record<string, number> = {}
    const deltaPercentage = Math.min(
      Math.max(
        ((clientXPos - dragStartClientX) * directionMultiplier) / startSize,
        minDeltaPercentage
      ),
      maxDeltaPercentage
    )
    const deltaOffset = deltaPercentage * startSize

    columnSizingStart.forEach(([columnId, headerSize]) => {
      nextColumnSizing[columnId] =
        Math.round(
          Math.max(headerSize + headerSize * deltaPercentage, 0) * 100
        ) / 100
    })

    if (liveTableElement) {
      let totalSize = totalSizeStart
      columnSizingStart.forEach(([columnId, headerSize]) => {
        const nextSize = nextColumnSizing[columnId]
        if (typeof nextSize !== "number") return
        totalSize += nextSize - headerSize
        liveTableElement.style.setProperty(
          `--col-${columnId}-size`,
          columnId === fillColumnId
            ? `calc(${nextSize} + var(--data-grid-fill, 0))`
            : String(nextSize)
        )
        liveTableElement.style.setProperty(
          `--header-${columnId}-size`,
          String(nextSize)
        )
      })
      // An armed meta.autoSize column would reflow after the commit and move
      // every column past it, so its reflow is previewed here instead and
      // committed with the drag. A dragged autoSize column is the user's.
      const preview = autoSize?.preview(liveContainerWidth - totalSize)
      autoSizePreview =
        preview && !(preview.columnId in nextColumnSizing) ? preview : null
      if (autoSizePreview && preview) {
        totalSize += preview.size - preview.current
        liveTableElement.style.setProperty(
          `--col-${preview.columnId}-size`,
          preview.columnId === fillColumnId
            ? `calc(${preview.size} + var(--data-grid-fill, 0))`
            : String(preview.size)
        )
        liveTableElement.style.setProperty(
          `--header-${preview.columnId}-size`,
          String(preview.size)
        )
      }
      for (const spanningHeader of liveSpanningHeaders) {
        let size = 0
        for (const [columnId, startSize] of spanningHeader.leaves) {
          size +=
            nextColumnSizing[columnId] ??
            (autoSizePreview?.columnId === columnId
              ? autoSizePreview.size
              : startSize)
        }
        liveTableElement.style.setProperty(
          `--header-${spanningHeader.id}-size`,
          String(size)
        )
      }
      const width = `calc(${totalSize}px + var(--data-grid-fill-size, 0px))`
      liveTableElement.style.width = width
      if (liveViewportElement) {
        if (liveViewportWidthIsComputed) {
          liveViewportElement.style.width = width
        }
        const fill = Math.max(0, liveContainerWidth - totalSize)
        liveViewportElement.style.setProperty(
          "--data-grid-fill-size",
          `${fill}px`
        )
        liveViewportElement.style.setProperty("--data-grid-fill", String(fill))
      }
    } else {
      table.setColumnResizing((old) => ({
        ...old,
        startOffset,
        startSize,
        deltaOffset,
        deltaPercentage,
        columnSizingStart,
        isResizingColumn: column.id,
      }))
    }

    if (commit) {
      if (autoSizePreview) {
        nextColumnSizing[autoSizePreview.columnId] = autoSizePreview.size
        autoSize?.adopt(autoSizePreview.columnId, autoSizePreview.size)
      }
      table.setColumnSizing((old) => ({
        ...old,
        ...nextColumnSizing,
      }))
    }
  }

  // Single teardown path: commits at the given position, removes every
  // document/window listener, and restores cursors. Safe to call more than
  // once (blur + mouseup + unmount can race).
  const endResize = (clientXPos?: number) => {
    if (ended) return
    ended = true

    stopListeners.forEach((stop) => stop())
    updateOffset(clientXPos, true)
    table.setColumnResizing((old) => ({
      ...old,
      isResizingColumn: false,
      startOffset: null,
      startSize: null,
      deltaOffset: null,
      deltaPercentage: null,
      columnSizingStart: [],
    }))
    ownerDocument.body.style.cursor = previousBodyCursor
    ownerDocument.documentElement.style.cursor = previousDocumentCursor
  }

  const mouseMoveHandler = (moveEvent: globalThis.MouseEvent) => {
    updateOffset(moveEvent.clientX)
  }
  const mouseUpHandler = (upEvent: globalThis.MouseEvent) => {
    endResize(upEvent.clientX)
  }
  const touchMoveHandler = (moveEvent: globalThis.TouchEvent) => {
    if (moveEvent.cancelable) {
      moveEvent.preventDefault()
      moveEvent.stopPropagation()
    }

    updateOffset(getDataGridResizeEventClientX(moveEvent, touchIdentifier))
  }
  const touchEndHandler = (endEvent: globalThis.TouchEvent) => {
    // Ignore other fingers lifting; only the initiating touch ends the drag.
    const clientXPos =
      typeof touchIdentifier === "number"
        ? findTouchClientX(endEvent.changedTouches, touchIdentifier)
        : getDataGridResizeEventClientX(endEvent)

    if (typeof clientXPos !== "number") return

    if (endEvent.cancelable) {
      endEvent.preventDefault()
      endEvent.stopPropagation()
    }

    endResize(clientXPos)
  }
  // System-interrupted gestures and window focus loss would otherwise leave
  // the session (and its document listeners) live with no pointer held.
  const touchCancelHandler = () => {
    endResize(lastClientX)
  }
  const windowBlurHandler = () => {
    endResize(lastClientX)
  }

  const passiveIfSupported = { passive: false } as const

  if (isTouchSession) {
    ownerDocument.addEventListener(
      "touchmove",
      touchMoveHandler,
      passiveIfSupported
    )
    ownerDocument.addEventListener(
      "touchend",
      touchEndHandler,
      passiveIfSupported
    )
    ownerDocument.addEventListener("touchcancel", touchCancelHandler)
    stopListeners.push(() => {
      ownerDocument.removeEventListener("touchmove", touchMoveHandler)
      ownerDocument.removeEventListener("touchend", touchEndHandler)
      ownerDocument.removeEventListener("touchcancel", touchCancelHandler)
    })
  } else {
    ownerDocument.addEventListener(
      "mousemove",
      mouseMoveHandler,
      passiveIfSupported
    )
    ownerDocument.addEventListener(
      "mouseup",
      mouseUpHandler,
      passiveIfSupported
    )
    stopListeners.push(() => {
      ownerDocument.removeEventListener("mousemove", mouseMoveHandler)
      ownerDocument.removeEventListener("mouseup", mouseUpHandler)
    })
  }

  if (ownerWindow) {
    ownerWindow.addEventListener("blur", windowBlurHandler)
    stopListeners.push(() =>
      ownerWindow.removeEventListener("blur", windowBlurHandler)
    )
  }

  table.setColumnResizing((old) => ({
    ...old,
    startOffset,
    startSize,
    deltaOffset: 0,
    deltaPercentage: 0,
    columnSizingStart,
    isResizingColumn: column.id,
  }))

  return () => endResize(lastClientX)
}

export type DataGridTablePinnedBoundary = "top" | "bottom"

export function getDataGridTableRowSections<TData extends object>(
  table: DataGridTableInstance<TData>,
  rowsPinnable?: boolean
) {
  if (!rowsPinnable) {
    return {
      topRows: [] as Row<DataGridFeatures, TData>[],
      centerRows: table.getRowModel().rows as Row<DataGridFeatures, TData>[],
      bottomRows: [] as Row<DataGridFeatures, TData>[],
    }
  }

  return {
    topRows: table.getTopRows() as Row<DataGridFeatures, TData>[],
    centerRows: table.getCenterRows() as Row<DataGridFeatures, TData>[],
    bottomRows: table.getBottomRows() as Row<DataGridFeatures, TData>[],
  }
}

export function getDataGridTableResolvedRows<TData extends object>(
  table: DataGridTableInstance<TData>,
  rowsPinnable?: boolean
) {
  const { topRows, centerRows, bottomRows } = getDataGridTableRowSections(
    table,
    rowsPinnable
  )
  const resolvedRows: Array<{
    row: Row<DataGridFeatures, TData>
    pinnedBoundary?: DataGridTablePinnedBoundary
  }> = []

  topRows.forEach((row, index) => {
    resolvedRows.push({
      row,
      pinnedBoundary:
        index === topRows.length - 1 &&
        (centerRows.length > 0 || bottomRows.length > 0)
          ? "top"
          : undefined,
    })
  })

  centerRows.forEach((row) => {
    resolvedRows.push({ row })
  })

  bottomRows.forEach((row, index) => {
    resolvedRows.push({
      row,
      pinnedBoundary:
        index === 0 && (centerRows.length > 0 || topRows.length > 0)
          ? "bottom"
          : undefined,
    })
  })

  return resolvedRows
}

export function getDataGridTableOrderedVisibleColumns<TData extends object>(
  table: DataGridTableInstance<TData>
) {
  return [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ] as Column<DataGridFeatures, TData, unknown>[]
}

/**
 * First or last column as the row renders it: start, center, then end.
 * `column.getIndex()` follows column order and ignores pinning, so an edge
 * check built on it picks the wrong cells once pinning moves a column away
 * from its column-order slot.
 */
export function getDataGridTableColumnEdges<TData extends object>(
  table: DataGridTableInstance<TData>,
  columnId: string
) {
  const start = table.getStartVisibleLeafColumns()
  const center = table.getCenterVisibleLeafColumns()
  const end = table.getEndVisibleLeafColumns()
  const first = start[0] ?? center[0] ?? end[0]
  const last =
    end[end.length - 1] ?? center[center.length - 1] ?? start[start.length - 1]

  return { isFirst: first?.id === columnId, isLast: last?.id === columnId }
}

export function getDataGridTableOrderedVisibleCells<TData extends object>(
  row: Row<DataGridFeatures, TData>
) {
  return [
    ...row.getStartVisibleCells(),
    ...row.getCenterVisibleCells(),
    ...row.getEndVisibleCells(),
  ] as Cell<DataGridFeatures, TData, unknown>[]
}

export function getDataGridTableMergedHeaderGroups<TData extends object>(
  table: DataGridTableInstance<TData>
) {
  const leftHeaderGroups = table.getStartHeaderGroups()
  const centerHeaderGroups = table.getCenterHeaderGroups()
  const rightHeaderGroups = table.getEndHeaderGroups()
  const headerGroupCount = Math.max(
    leftHeaderGroups.length,
    centerHeaderGroups.length,
    rightHeaderGroups.length
  )
  const spans = getDataGridHeaderSpans(table)
  // Headers a meta.headerColSpan cell covers, by that cell's header id.
  const coveredHeaders = new Map<
    string,
    Header<DataGridFeatures, TData, unknown>[]
  >()

  // TanStack gives a merged run rowSpan N on its top cell and 0 on the cells
  // it covers, so the covered ones are not rendered at all.
  const getRenderedHeaders = (
    headers: Header<DataGridFeatures, TData>[] = []
  ) => {
    const rendered = headers.filter((header) => header.rowSpan !== 0) as Header<
      DataGridFeatures,
      TData,
      unknown
    >[]
    if (!spans.size) return rendered

    const cells: Header<DataGridFeatures, TData, unknown>[] = []
    for (let index = 0; index < rendered.length; index++) {
      const header = rendered[index]!
      cells.push(header)
      const coveredColumns = header.column.columns.length
        ? undefined
        : spans.get(header.column.id)
      if (!coveredColumns) continue

      // Siblings share their header chain, so each covered cell sits right
      // after the owner in this row with the same rowSpan.
      const covered: Header<DataGridFeatures, TData, unknown>[] = []
      for (const coveredColumn of coveredColumns) {
        const next = rendered[index + 1 + covered.length]
        if (
          next?.column.id !== coveredColumn.id ||
          next.rowSpan !== header.rowSpan
        ) {
          break
        }
        covered.push(next)
      }
      if (!covered.length) continue

      coveredHeaders.set(header.id, covered)
      index += covered.length
    }

    return cells
  }

  return Array.from({ length: headerGroupCount }, (_, index) => {
    const leftGroup = leftHeaderGroups[index]
    const centerGroup = centerHeaderGroups[index]
    const rightGroup = rightHeaderGroups[index]

    return {
      id:
        [leftGroup?.id, centerGroup?.id, rightGroup?.id]
          .filter(Boolean)
          .join(":") || `header-group-${index}`,
      headers: [
        ...(leftGroup?.headers ?? []),
        ...(centerGroup?.headers ?? []),
        ...(rightGroup?.headers ?? []),
      ] as Header<DataGridFeatures, TData, unknown>[],
      // The cells this row renders, per pinning family.
      startHeaders: getRenderedHeaders(leftGroup?.headers),
      centerHeaders: getRenderedHeaders(centerGroup?.headers),
      endHeaders: getRenderedHeaders(rightGroup?.headers),
      coveredHeaders,
    }
  })
}

/**
 * Every header the head rows may render: the unpinned tree plus each
 * pinning family's, whose ids carry a family prefix above the leaf row.
 */
export function getDataGridTableAllFlatHeaders<TData extends object>(
  table: DataGridTableInstance<TData>
) {
  return [
    ...table.getFlatHeaders(),
    ...table.getStartFlatHeaders(),
    ...table.getCenterFlatHeaders(),
    ...table.getEndFlatHeaders(),
  ] as Header<DataGridFeatures, TData, unknown>[]
}

/**
 * The leaf columns under a header, in render order: a group's leaves, or the
 * column itself for a leaf or a merged cell. v9 `getLeafHeaders` also returns
 * the header itself and every intermediate header, so those are dropped.
 */
export function getDataGridHeaderLeafColumns<TData extends object>(
  header: Header<DataGridFeatures, TData, unknown>
) {
  if (!header.subHeaders.length) return [header.column]

  const leafColumns = header
    .getLeafHeaders()
    .filter((leafHeader) => !leafHeader.subHeaders.length)
    .map((leafHeader) => leafHeader.column)

  return leafColumns.length ? leafColumns : [header.column]
}

// A placeholder heading a merged run renders its column's header; one left
// unmerged would repeat the header of the leaf below it.
export function renderDataGridTableHeadCellContent<TData extends object>(
  header: Header<DataGridFeatures, TData, unknown>
) {
  return header.isPlaceholder && header.rowSpan <= 1
    ? null
    : flexRender(header.column.columnDef.header, header.getContext())
}

// A span's handle drives its last covered leaf; end-pinned, it sits on the
// start edge and drives the owner, as an end-pinned group's handle does.
export function getDataGridHeadCellResizeHeader<TData extends object>(
  header: Header<DataGridFeatures, TData, unknown>,
  coveredHeaders?: Header<DataGridFeatures, TData, unknown>[]
) {
  return coveredHeaders?.length && header.column.getIsPinned() !== "end"
    ? coveredHeaders[coveredHeaders.length - 1]!
    : header
}

// A span sums its covered leaves' variables, so a live resize of any of them
// moves its edge too.
export function getDataGridHeadCellSizeVar<TData extends object>(
  header: Header<DataGridFeatures, TData, unknown>,
  coveredHeaders: Header<DataGridFeatures, TData, unknown>[] = []
) {
  if (!coveredHeaders.length)
    return `calc(var(--header-${header.id}-size) * 1px)`

  const sizes = [header, ...coveredHeaders].map(
    (spanned) => `var(--header-${spanned.id}-size)`
  )
  return `calc((${sizes.join(" + ")}) * 1px)`
}

/**
 * Which edge of a leaf column's header draws a resting divider line, or null
 * for none. Mirrors the branches of DataGridTableHeadRowCellResize, so a
 * group cell above can continue exactly the lines its leaves draw.
 */
export function getDataGridHeaderLineEdge<TData extends object>(
  table: DataGridTableInstance<TData>,
  tableLayout: DataGridLayoutProps<TData>["tableLayout"],
  column: Column<DataGridFeatures, TData, unknown>
): "start" | "end" | null {
  if (!tableLayout?.columnsResizable || !column.getCanResize()) return null

  const isPinned = column.getIsPinned()

  if (isPinned === "end") return tableLayout.columnsPinnable ? null : "start"
  if (getDataGridTableColumnEdges(table, column.id).isLast) return null
  if (isPinned) return tableLayout.columnsPinnable ? null : "end"
  if (tableLayout.cellBorder) return null
  if (
    tableLayout.columnsPinnable &&
    column.getIsLastColumn("center") &&
    hasDataGridTableRightPinnedColumns(table)
  ) {
    return null
  }

  return "end"
}

export function hasDataGridTableRightPinnedColumns<TData extends object>(
  table: DataGridTableInstance<TData>
) {
  return (table.state.columnPinning.end?.length ?? 0) > 0
}

// A meta.fillWidth column absorbs the free space itself, so the fill cells
// must collapse or the strip would be counted twice.
export function hasDataGridFillColumn<TData extends object>(
  table: DataGridTableInstance<TData>
) {
  return table
    .getVisibleLeafColumns()
    .some((column) => column.columnDef.meta?.fillWidth)
}
