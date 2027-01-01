"use client"

// This file keeps "use no memo": its cell templates read state through builder
// calls on a stable row/column, which React Compiler cannot see.
"use no memo"

import { createContext, useContext, type ReactNode } from "react"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import {
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
} from "@/components/reui/data-grid/data-grid-table"
import { type ColumnDef } from "@tanstack/react-table"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import {
  useDetachedValue,
  type DetachedState,
} from "@/hooks/use-detached-state"

import { formatTime } from "./audit-format"
import { reviewState } from "./audit-query"
import { CopyToken, useCopyFeedback } from "./copy-token"
import { ACTORS, AUTH_LABEL, OUTCOME_CONFIG, type AuditEvent } from "./data"
import { isEditable } from "./entry-draft"
import { UI_ICONS } from "./icons"
import {
  ActionFace,
  ActorFace,
  EnvironmentFace,
  OutcomeFace,
  ResourceFace,
  ReviewFace,
  SourceFace,
} from "./value-faces"

export type AuditRowAction =
  "view" | "edit" | "filterActor" | "resourceHistory" | "review"

type AuditColumnHandlers = {
  onOpen: (id: string) => void
  onAction: (action: AuditRowAction, event: AuditEvent) => void
}

/** The sheet as a form: a new entry, or an entry's journal being edited. */
export type EntryFormState = { mode: "create" } | { mode: "edit"; id: string }

/** `focusAfterClose` for a sheet New Entry opened: focus goes back to it. */
export const NEW_ENTRY = "new-entry"

/** The entry sheet: the entry it is open on, and the one it last showed,
 *  kept while it closes so the exit keeps its content. `form` turns it into
 *  the entry form, and stays set while it closes for the same reason.
 *  `focusAfterClose` is where focus lands once it has: the row of an entry
 *  just added, or New Entry when no row opened it. */
export type EntrySheetState = {
  activeId: string | null
  retainedId: string
  open: boolean
  form: EntryFormState | null
  focusAfterClose: string | null
}

/** A state nothing writes, for a cell drawn outside a grid. */
const still = <T,>(value: T): DetachedState<T> => ({
  get: () => value,
  set: () => {},
  subscribe: () => () => {},
})

/** The sheet's state, handed to the cells as a store, not a value. The block
 *  gave them the open entry's id through context from state the log held, so
 *  opening an entry drew the log, the chart, the queue and every row and
 *  cell of the grid again (about 700 components) to mark one row. A cell
 *  now reads only whether it is the open one, so a write reaches the two
 *  cells it changes (hooks/use-detached-state.ts). Still not a column input:
 *  opening an event never rebuilds the columns and remounts the button focus
 *  returns to. */
export const CurrentEventContext = createContext(
  still<EntrySheetState>({
    activeId: null,
    retainedId: "",
    open: false,
    form: null,
    focusAfterClose: null,
  })
)

/** The entry open in the sheet, or null: one reading for what marks it. */
export const currentEventOf = ({ open, activeId }: EntrySheetState) =>
  open ? activeId : null

/** The time is the row's keyboard path into the sheet. */
function TimeCell({
  event,
  onOpen,
}: {
  event: AuditEvent
  onOpen: AuditColumnHandlers["onOpen"]
}) {
  const current = useDetachedValue(
    useContext(CurrentEventContext),
    (sheet) => currentEventOf(sheet) === event.id
  )
  return (
    <Button
      variant="ghost"
      type="button"
      aria-label={`${formatTime(event.at)}, open ${event.id}`}
      aria-current={current ? "true" : undefined}
      onClick={(e) => {
        e.stopPropagation()
        onOpen(event.id)
      }}
      className="inline-block h-auto shrink rounded-none border-0 bg-transparent p-0 text-xs font-normal tabular-nums underline-offset-4 outline-offset-2 hover:bg-transparent hover:underline focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-ring/50 active:not-aria-[haspopup]:translate-y-0"
    >
      {formatTime(event.at)}
    </Button>
  )
}

/** Clicks inside this cell never reach the row's open handler. */
export function StopRowClick({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn("flex min-w-0 items-center", className)}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  )
}

/** Held open so the swap to Copied shows where it was asked for. */
function CopyMenuItem({
  value,
  label,
  icon,
}: {
  value: string
  label: string
  icon: ReactNode
}) {
  const { copied, copy } = useCopyFeedback()
  return (
    <DropdownMenuItem closeOnClick={false} onClick={() => copy(value)}>
      {copied ? UI_ICONS.check : icon}
      {copied ? "Copied" : label}
    </DropdownMenuItem>
  )
}

function ActionsCell({
  event,
  onAction,
}: {
  event: AuditEvent
  onAction: AuditColumnHandlers["onAction"]
}) {
  const reviewed = Boolean(event.reviewedBy)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={`Actions for ${event.id}`}
          />
        }
      >
        {UI_ICONS.more}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="bottom" align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Entry</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => onAction("view", event)}>
            {UI_ICONS.view}
            View details
          </DropdownMenuItem>
          {/* A person's journal only; the rest of the log is history. */}
          {isEditable(event) ? (
            <DropdownMenuItem onClick={() => onAction("edit", event)}>
              {UI_ICONS.edit}
              Edit entry
            </DropdownMenuItem>
          ) : null}
          <CopyMenuItem
            value={event.id}
            label="Copy entry ID"
            icon={UI_ICONS.copy}
          />
          <CopyMenuItem
            value={event.requestId}
            label="Copy request ID"
            icon={UI_ICONS.hash}
          />
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Narrow</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => onAction("filterActor", event)}>
            {UI_ICONS.user}
            Filter by actor
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAction("resourceHistory", event)}>
            {UI_ICONS.history}
            Record history
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Review</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => onAction("review", event)}>
            {reviewed ? UI_ICONS.reset : UI_ICONS.review}
            {reviewed ? "Reopen review" : "Mark reviewed"}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Times, IPs and IDs: Inter at the row's 12px, figures in columns. */
const MUTED_FIGURES = "text-muted-foreground text-xs tabular-nums"

export function createAuditColumns({
  onOpen,
  onAction,
}: AuditColumnHandlers): ColumnDef<DataGridFeatures, AuditEvent>[] {
  return [
    {
      id: "select",
      header: () => <DataGridTableRowSelectAll />,
      // The checkbox stops its own click, but the hidden input it drives does
      // not, so the wrapper keeps a tick from opening the sheet.
      cell: ({ row }) => (
        <StopRowClick>
          <DataGridTableRowSelect row={row} />
        </StopRowClick>
      ),
      size: 36,
      enableSorting: false,
      enableResizing: false,
      enableHiding: false,
      meta: { skeleton: <Skeleton className="size-4" /> },
    },
    {
      id: "time",
      accessorFn: (event) => Date.parse(event.at),
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => <TimeCell event={row.original} onOpen={onOpen} />,
      size: 140,
      enableHiding: false,
      meta: {
        headerTitle: "Time",
        skeleton: <Skeleton className="h-4 w-28" />,
      },
    },
    {
      id: "actor",
      accessorFn: (event) => ACTORS[event.actorId].name,
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => (
        <ActorFace actorId={row.original.actorId} className="text-sm" />
      ),
      size: 180,
      enableHiding: false,
      meta: {
        headerTitle: "Actor",
        skeleton: (
          <div className="flex items-center gap-2">
            <Skeleton className="size-6 rounded-full" />
            <Skeleton className="h-4 w-24" />
          </div>
        ),
      },
    },
    {
      id: "action",
      accessorKey: "action",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => <ActionFace action={row.original.action} />,
      size: 204,
      enableHiding: false,
      meta: {
        headerTitle: "Action",
        skeleton: <Skeleton className="h-4 w-32" />,
      },
    },
    {
      id: "outcome",
      accessorFn: (event) => OUTCOME_CONFIG[event.outcome].label,
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => <OutcomeFace outcome={row.original.outcome} />,
      size: 110,
      enableHiding: false,
      meta: {
        headerTitle: "Outcome",
        skeleton: <Skeleton className="h-5 w-16 rounded-full" />,
      },
    },
    {
      id: "resource",
      accessorFn: (event) => event.resource.name,
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => <ResourceFace resource={row.original.resource} />,
      size: 204,
      enableHiding: false,
      meta: {
        headerTitle: "Record",
        skeleton: <Skeleton className="h-4 w-36" />,
      },
    },
    {
      id: "environment",
      accessorKey: "environment",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => (
        <EnvironmentFace environment={row.original.environment} />
      ),
      size: 98,
      meta: {
        headerTitle: "Entity",
        skeleton: <Skeleton className="h-5 w-16 rounded-full" />,
      },
    },
    {
      id: "source",
      accessorKey: "source",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => <SourceFace source={row.original.source} />,
      size: 140,
      meta: {
        headerTitle: "Source",
        skeleton: <Skeleton className="h-4 w-20" />,
      },
    },
    {
      id: "ip",
      accessorKey: "ip",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => (
        <span className={MUTED_FIGURES}>{row.original.ip}</span>
      ),
      size: 112,
      enableSorting: false,
      meta: {
        headerTitle: "IP",
        skeleton: <Skeleton className="h-4 w-24" />,
      },
    },
    {
      id: "request",
      accessorKey: "requestId",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => (
        <StopRowClick>
          <CopyToken value={row.original.requestId} label="request ID" />
        </StopRowClick>
      ),
      size: 176,
      enableSorting: false,
      meta: {
        headerTitle: "Request",
        skeleton: <Skeleton className="h-4 w-24" />,
      },
    },
    {
      id: "session",
      accessorKey: "sessionId",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => (
        <span className={MUTED_FIGURES}>{row.original.sessionId}</span>
      ),
      size: 132,
      enableSorting: false,
      meta: {
        headerTitle: "Session",
        skeleton: <Skeleton className="h-4 w-24" />,
      },
    },
    {
      id: "auth",
      accessorFn: (event) => AUTH_LABEL[event.authMethod],
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => (
        <span className="truncate text-sm">
          {AUTH_LABEL[row.original.authMethod]}
        </span>
      ),
      size: 168,
      meta: {
        headerTitle: "Auth",
        skeleton: <Skeleton className="h-4 w-24" />,
      },
    },
    {
      id: "cluster",
      accessorFn: (event) => event.cluster ?? "",
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) =>
        row.original.cluster ? (
          <span className="text-xs">{row.original.cluster}</span>
        ) : (
          <span className="text-sm text-muted-foreground">None</span>
        ),
      size: 148,
      meta: {
        headerTitle: "Cost center",
        skeleton: <Skeleton className="h-4 w-24" />,
      },
    },
    {
      id: "review",
      accessorFn: (event) => reviewState(event),
      header: ({ column }) => (
        <DataGridColumnHeader column={column} visibility />
      ),
      cell: ({ row }) => <ReviewFace event={row.original} />,
      size: 128,
      meta: {
        headerTitle: "Review",
        skeleton: <Skeleton className="h-4 w-24" />,
      },
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <StopRowClick className="justify-end">
          <ActionsCell event={row.original} onAction={onAction} />
        </StopRowClick>
      ),
      size: 44,
      enableSorting: false,
      enableHiding: false,
      meta: {
        headerClassName: "text-right",
        cellClassName: "text-right",
        skeleton: <Skeleton className="ms-auto size-6" />,
      },
    },
  ]
}
