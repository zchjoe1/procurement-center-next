import { createContext, useContext, type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import { Separator } from "@/components/ui/separator"
import {
  useDetachedValue,
  type DetachedState,
} from "@/hooks/use-detached-state"

import { CopyToken } from "./copy-token"
import { BOT_THRESHOLD, COUNTRY_NAME, payeeName, THREAT_LABEL } from "./data"
import { networkOf, type LogEntry, type MatchRef } from "./firewall-engine"
import { formatAmount, formatTime, RESPONSE_TEXT } from "./firewall-format"
import { CardRows, HOVER_TARGET } from "./hover-parts"
import { ACTION_ICONS, LIST_ICONS, PROTECTION_ICONS } from "./icons"
import type { SheetTab } from "./request-sheet"
import {
  ActionFace,
  CountryFace,
  ManagedListFace,
  ServiceFace,
  VerdictFace,
} from "./value-faces"

export type OpenRequest = (
  id: string,
  tab?: SheetTab,
  opener?: HTMLElement
) => void

/** The row's keyboard way in; the request sheet hands focus back here. */
export const logOpenId = (id: string) => `devops-4-log-open-${id}`

const response = (entry: LogEntry) =>
  RESPONSE_TEXT[entry.status] ?? String(entry.status)

/** The log's sheet: which action it shows, on which tab, and what opened it.
 *  The id stays while the sheet closes, so the exit keeps its copy. */
export type LogSheetState = {
  id: string | null
  open: boolean
  tab: SheetTab
  opener: { id: string; element: HTMLElement } | null
}

/** One log card open at a time: the latest trigger wins, so a keyboard
 *  focus return never stacks a second card beside the hovered one. */
export type LogCardState = { openKey: string | null }

/** A state nothing writes, for a cell drawn outside a log. */
const still = <T,>(value: T): DetachedState<T> => ({
  get: () => value,
  set: () => {},
  subscribe: () => () => {},
})

/** The sheet's state and the open card's, handed to the cells as stores,
 *  not values. The block gave them the values through context from state
 *  the log held, so a card opening under the pointer, or the sheet, drew
 *  the log and every row and cell of its grid again (about 400 components)
 *  to change one. A cell now reads only its own answer, so a write reaches
 *  the cells it changes (hooks/use-detached-state.ts). Still not a column
 *  input: opening an event never rebuilds the columns and remounts the cell
 *  that opened it. */
export const LogSheetContext = createContext(
  still<LogSheetState>({ id: null, open: false, tab: "details", opener: null })
)
export const LogCardContext = createContext(
  still<LogCardState>({ openKey: null })
)

function useLogCard(key: string) {
  const cards = useContext(LogCardContext)
  return {
    open: useDetachedValue(cards, (value) => value.openKey === key),
    onOpenChange: (open: boolean) =>
      cards.set(({ openKey }) => ({
        openKey: open ? key : openKey === key ? null : openKey,
      })),
  }
}

/** The open event keeps a fill; the row reads aria-current off this cell. */
export function TimeCell({ entry }: { entry: LogEntry }) {
  const current = useDetachedValue(
    useContext(LogSheetContext),
    (value) => value.open && value.id === entry.id
  )
  return (
    <span
      aria-current={current || undefined}
      className="text-xs text-muted-foreground tabular-nums"
    >
      {formatTime(entry.at)}
    </span>
  )
}

// ── Source ──

function SourceCard({ entry }: { entry: LogEntry }) {
  const automated = entry.botScore < BOT_THRESHOLD
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <CopyToken value={entry.ip} label="IP address" />
        <span className="shrink-0 text-xs">
          <CountryFace code={entry.country} />
        </span>
      </div>
      <Separator />
      <CardRows
        rows={[
          [
            "Network",
            <span key="network" className="min-w-0 truncate">
              <span className="text-muted-foreground tabular-nums">{`AS${entry.asn}`}</span>{" "}
              {networkOf(entry.asn)}
            </span>,
          ],
          [
            "Trust score",
            <span key="bot" className="flex items-center gap-1.5">
              <span className={cn(automated && "font-medium text-warning")}>
                {entry.botScore}
              </span>
              <span className="text-muted-foreground">
                {automated ? "unrecognised" : "recognised"}
              </span>
            </span>,
          ],
        ]}
      />
    </>
  )
}

/** The address and its flag on one line; hover shows where it came from. */
export function SourceCell({
  entry,
  onOpen,
}: {
  entry: LogEntry
  onOpen: OpenRequest
}) {
  return (
    <HoverCard {...useLogCard(`${entry.id}:source`)}>
      <HoverCardTrigger
        render={
          <button
            type="button"
            aria-label={`Source ${entry.ip}, ${COUNTRY_NAME[entry.country]}, open details`}
            onClick={(event) => {
              event.stopPropagation()
              onOpen(entry.id, "details", event.currentTarget)
            }}
            className={cn(
              "group/source flex max-w-full min-w-0 items-center gap-2 text-left",
              HOVER_TARGET
            )}
          />
        }
      >
        {/* A fixed slot, so the flags line up down the column. */}
        <span className="w-28 min-w-0 truncate text-xs text-foreground tabular-nums underline-offset-4 group-hover/source:underline">
          {entry.ip}
        </span>
        <span className="shrink-0 text-muted-foreground">
          <CountryFace code={entry.country} named={false} />
        </span>
      </HoverCardTrigger>
      <HoverCardContent align="start" className="flex w-80 flex-col gap-2.5">
        <SourceCard entry={entry} />
      </HoverCardContent>
    </HoverCard>
  )
}

// ── Request ──

function RequestCard({ entry }: { entry: LogEntry }) {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <CopyToken value={entry.id} label="request ID" />
        <VerdictFace verdict={entry.verdict} />
      </div>
      <p className="text-xs break-all">
        <span className="text-muted-foreground">{entry.method}</span>{" "}
        {entry.path}
      </p>
      <Separator />
      <CardRows
        rows={[
          ["Entity", <ServiceFace key="service" service={entry.service} />],
          [
            "Payee",
            entry.payee ? (
              <span key="payee" className="min-w-0 truncate">
                {payeeName(entry.payee)}
              </span>
            ) : (
              <span key="payee" className="text-muted-foreground">
                None
              </span>
            ),
          ],
          [
            "Payee lists",
            entry.lists.length > 0 ? (
              <span
                key="lists"
                className="flex min-w-0 flex-col items-end gap-1"
              >
                {entry.lists.map((list) => (
                  <ManagedListFace key={list} list={list} />
                ))}
              </span>
            ) : (
              <span key="lists" className="text-muted-foreground">
                None
              </span>
            ),
          ],
          ["Amount", formatAmount(entry.rate)],
          ["Response", response(entry)],
          [
            "Signals",
            entry.threats.length > 0 ? (
              <span key="signals" className="flex flex-wrap justify-end gap-1">
                {entry.threats.map((threat) => (
                  <Badge key={threat} variant="outline">
                    {THREAT_LABEL[threat]}
                  </Badge>
                ))}
              </span>
            ) : (
              <span key="signals" className="text-muted-foreground">
                None
              </span>
            ),
          ],
        ]}
      />
      <Separator />
      <div className="flex flex-col gap-1 text-xs">
        <span className="text-muted-foreground">Client</span>
        <span className="line-clamp-2 break-all">{entry.userAgent}</span>
      </div>
    </>
  )
}

/** Type and action on one line; the row's keyboard way into the sheet. */
export function RequestCell({
  entry,
  onOpen,
}: {
  entry: LogEntry
  onOpen: OpenRequest
}) {
  return (
    <HoverCard {...useLogCard(`${entry.id}:request`)}>
      <HoverCardTrigger
        render={
          <button
            type="button"
            id={logOpenId(entry.id)}
            aria-label={`Open ${entry.method} ${entry.path}`}
            onClick={(event) => {
              event.stopPropagation()
              onOpen(entry.id, "details", event.currentTarget)
            }}
            className="group/request flex max-w-full min-w-0 cursor-pointer items-center gap-2 text-left text-xs outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring/50"
          />
        }
      >
        <span className="w-11 shrink-0 text-muted-foreground">
          {entry.method}
        </span>
        <span className="min-w-0 truncate text-foreground underline-offset-4 group-hover/request:text-primary group-hover/request:underline">
          {entry.path}
        </span>
      </HoverCardTrigger>
      <HoverCardContent align="start" className="flex w-80 flex-col gap-2.5">
        <RequestCard entry={entry} />
      </HoverCardContent>
    </HoverCard>
  )
}

// ── Matched by ──

function matchGlyph(matched: MatchRef) {
  if (matched.kind === "rule") return ACTION_ICONS[matched.action]
  if (matched.kind === "list") return LIST_ICONS[matched.list]
  return PROTECTION_ICONS[matched.id]
}

function MatchedCard({
  entry,
  matched,
}: {
  entry: LogEntry
  matched: MatchRef
}) {
  // The deciding step, not the first Log rule that let the request through.
  const key = matched.kind === "list" ? matched.list : matched.id
  const decisiveAt = entry.trace.findIndex(
    (step) =>
      step.key === key &&
      (step.outcome === "match" || step.outcome === "logged")
  )
  // A list's note says why it is listed; a rule or a layer explains itself.
  const detail =
    matched.kind === "list" ? matched.note : entry.trace[decisiveAt]?.detail
  const rows: [string, ReactNode][] = []
  if (matched.kind === "rule") {
    rows.push([
      "Rule",
      <span key="id" className="tabular-nums">
        {matched.id}
      </span>,
    ])
  } else if (matched.kind === "list") {
    rows.push([
      "Payee",
      <span key="payee" className="min-w-0 truncate">
        {payeeName(matched.payee)}
      </span>,
    ])
  }
  rows.push(
    ["Decided at", `Check ${decisiveAt + 1} of ${entry.trace.length}`],
    ["Response", response(entry)]
  )

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate font-medium">{matched.label}</span>
        {matched.kind === "rule" ? (
          <ActionFace action={matched.action} />
        ) : (
          <VerdictFace verdict={entry.verdict} />
        )}
      </div>
      {detail ? (
        <p className="text-xs break-words text-muted-foreground">{detail}</p>
      ) : null}
      <Separator />
      <CardRows rows={rows} />
    </>
  )
}

/** What decided the request, one line; hover previews it, a click opens
 *  the trace. 12px, as the row's other cells: one line, one size
 *  (2026-11-17, the developer's request for standard type). */
export function MatchedCell({
  entry,
  onOpen,
}: {
  entry: LogEntry
  onOpen: OpenRequest
}) {
  const card = useLogCard(`${entry.id}:matched`)
  const matched = entry.matched
  if (!matched) {
    return <span className="text-xs text-muted-foreground">None</span>
  }
  return (
    <HoverCard {...card}>
      <HoverCardTrigger
        render={
          <button
            type="button"
            aria-label={`Matched by ${matched.label}, open trace`}
            onClick={(event) => {
              event.stopPropagation()
              onOpen(entry.id, "trace", event.currentTarget)
            }}
            className={cn(
              "group/matched flex max-w-full min-w-0 items-center gap-2 text-left text-xs",
              HOVER_TARGET
            )}
          />
        }
      >
        <span className="flex shrink-0 text-muted-foreground [&_svg]:size-3.5">
          {matchGlyph(matched)}
        </span>
        <span className="min-w-0 truncate text-foreground underline-offset-4 group-hover/matched:underline">
          {matched.label}
        </span>
      </HoverCardTrigger>
      <HoverCardContent align="start" className="flex w-80 flex-col gap-2.5">
        <MatchedCard entry={entry} matched={matched} />
      </HoverCardContent>
    </HoverCard>
  )
}
