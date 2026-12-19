import { createContext, memo, useContext, type ReactNode } from "react"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { type Column } from "@tanstack/react-table"
import { cn } from "cn"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { TODAY, type Invoice } from "./data"
import { addDays, dayNumber, formatDay, monthOf, plural } from "./format"
import { UI_ICONS } from "./icons"
import { type GridRow } from "./invoice-groups"
import {
  CONFIDENCE_LABEL,
  dueOf,
  expectationOf,
  labelOf,
  lastPaymentOf,
  statusOf,
  toneOf,
  type Tone,
} from "./invoice-math"
import { CAP_BOX } from "./value-faces"

export type Zoom = "month" | "quarter"

export const ZOOMS: { value: Zoom; label: string }[] = [
  { value: "month", label: "Month" },
  { value: "quarter", label: "Quarter" },
]

/** The window the whole column shows, set from the toolbar. */
export const ZoomContext = createContext<Zoom>("month")

/** Monday of today's week, the window's spine. */
const MONDAY = addDays(
  TODAY,
  -((new Date(`${TODAY}T00:00:00Z`).getUTCDay() + 6) % 7)
)

/** Seven weeks around today, or thirteen for the quarter. */
const WINDOWS: Record<Zoom, { start: string; end: string }> = {
  month: { start: addDays(MONDAY, -28), end: addDays(MONDAY, 21) },
  quarter: { start: addDays(MONDAY, -56), end: addDays(MONDAY, 35) },
}

const nextMonthOf = (iso: string) => {
  const year = Number(iso.slice(0, 4))
  const month = Number(iso.slice(5, 7))
  return month === 12
    ? `${year + 1}-01-01`
    : `${year}-${String(month + 1).padStart(2, "0")}-01`
}

interface MonthSlot {
  /** Day numbers, the end exclusive. */
  from: number
  to: number
  label: string
}

/** A month the window only grazes would be a sliver of bar with no name. */
const MIN_SLOT_DAYS = 7

/** The months the window crosses, each clipped to it; a sliver at either
 *  end is left out, so every bar has its name above it. */
function monthsOf(zoom: Zoom): MonthSlot[] {
  const end = dayNumber(WINDOWS[zoom].end)
  const slots: MonthSlot[] = []
  for (
    let day = WINDOWS[zoom].start;
    dayNumber(day) < end;
    day = nextMonthOf(day)
  ) {
    const slot = {
      from: dayNumber(day),
      to: Math.min(end, dayNumber(nextMonthOf(day))),
      label: monthOf(day),
    }
    if (slot.to - slot.from >= MIN_SLOT_DAYS) slots.push(slot)
  }
  return slots
}

/** The bars and the names under them share these, so each name sits under
 *  its own stretch of bar. */
const SLOTS = "flex flex-1 gap-1"
const slotStyle = (slot: MonthSlot) => ({ flexGrow: slot.to - slot.from })

/** One fill per part of an invoice's life, in its aging tone. Written out so
 *  Tailwind keeps every class. */
const BAR: Record<Tone, { calm: string; over: string; ahead: string }> = {
  current: {
    calm: "bg-blue-500/45",
    over: "bg-blue-500",
    ahead: "bg-blue-500/15",
  },
  late: { calm: "bg-warning/50", over: "bg-warning", ahead: "bg-warning/15" },
  overdue: {
    calm: "bg-destructive/45",
    over: "bg-destructive",
    ahead: "bg-destructive/15",
  },
  disputed: { calm: "bg-info/45", over: "bg-info", ahead: "bg-info/15" },
  collections: {
    calm: "bg-muted-foreground/40",
    over: "bg-muted-foreground/70",
    ahead: "bg-muted-foreground/15",
  },
  paid: { calm: "bg-success/45", over: "bg-success", ahead: "bg-success/15" },
  muted: {
    calm: "bg-muted-foreground/30",
    over: "bg-muted-foreground/50",
    ahead: "bg-muted-foreground/20",
  },
}

// ── Header ──

/** The column's title, and how to read its bars. */
export function TimelineHeader({
  column,
}: {
  column: Column<DataGridFeatures, GridRow, unknown>
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <DataGridColumnHeader column={column} title="到货待检" />
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label="How to read the timeline"
              className="flex size-4 shrink-0 cursor-pointer rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-4"
            />
          }
        >
          {UI_ICONS.info}
        </TooltipTrigger>
        <TooltipContent className="max-w-56">
          Light before the due day, solid past it, faint for the days left. The
          mark is the expected outcome.
        </TooltipContent>
      </Tooltip>
    </div>
  )
}

// ── Row ──

/** Where the bar stops: the day it closed, else today, or a draft's due. */
function barEndOf(invoice: Invoice) {
  const status = statusOf(invoice)
  if (status === "paid") return lastPaymentOf(invoice)?.day ?? TODAY
  if (status === "void" || status === "writtenOff" || status === "collections")
    return invoice.closedOn ?? TODAY
  if (status === "draft") return dueOf(invoice)
  return TODAY
}

/** How a closed invoice ended, for its tooltip. */
function endingOf(invoice: Invoice) {
  const day = formatDay(barEndOf(invoice))
  switch (statusOf(invoice)) {
    case "paid":
      return `Paid ${day}`
    case "void":
      return `Voided ${day}`
    case "writtenOff":
      return `Written off ${day}`
    case "collections":
      return `To collections ${day}`
    default:
      return null
  }
}

/** Opens, reminders and payments, or what has not happened yet. */
function eventsOf(invoice: Invoice) {
  if (invoice.number === null) return "Not sent yet"
  const parts = [
    invoice.opens.length > 0
      ? `Opened ${plural(invoice.opens.length, "time")}`
      : "Not opened yet",
  ]
  if (invoice.reminders.length > 0)
    parts.push(plural(invoice.reminders.length, "reminder"))
  if (invoice.payments.length > 0)
    parts.push(plural(invoice.payments.length, "payment"))
  return parts.join(", ")
}

/** What the row reads aloud; the bar itself is for the eye. */
function spokenOf(invoice: Invoice) {
  const ending = endingOf(invoice)
  return [
    `${labelOf(invoice)}, ${invoice.number === null ? "sends" : "sent"} ${formatDay(invoice.issued)}, due ${formatDay(dueOf(invoice))}`,
    eventsOf(invoice),
    ending,
  ]
    .filter(Boolean)
    .join(", ")
}

/** The expected outcome at the bar's end: a white glyph on its hue, the same
 *  call the Expected column makes in words. */
function outlookOf(invoice: Invoice): {
  mark: ReactNode
  fill: string
  text: string
} {
  const expected = expectationOf(invoice)
  switch (expected.kind) {
    case "risk":
      return { mark: UI_ICONS.warning, fill: "bg-destructive", text: "At risk" }
    case "forecast":
      return expected.confidence === 3
        ? { mark: UI_ICONS.check, fill: "bg-success", text: "On track" }
        : expected.confidence === 2
          ? { mark: UI_ICONS.clock, fill: "bg-warning", text: "Might slip" }
          : {
              mark: UI_ICONS.warning,
              fill: "bg-destructive",
              text: CONFIDENCE_LABEL[1],
            }
    case "promise":
      return {
        mark: UI_ICONS.wait,
        fill: "bg-teal-500",
        text: `Promised for ${formatDay(expected.day)}`,
      }
    case "hold":
      return { mark: UI_ICONS.pause, fill: "bg-info", text: "On hold" }
    case "paid":
      return { mark: UI_ICONS.check, fill: "bg-success", text: "Paid" }
    case "agency":
      return {
        mark: UI_ICONS.collections,
        fill: "bg-muted-foreground",
        text: "With the agency",
      }
    case "draft":
      return {
        mark: UI_ICONS.draft,
        fill: "bg-muted-foreground/60",
        text: "Not sent yet",
      }
    default:
      return {
        mark: statusOf(invoice) === "void" ? UI_ICONS.void : UI_ICONS.writeOff,
        fill: "bg-muted-foreground/60",
        text: "Nothing owed",
      }
  }
}

/** The mark's tooltip in two short lines: the outcome, then the due day and
 *  what has happened. */
function tipOf(invoice: Invoice, outcome: string) {
  const due = formatDay(dueOf(invoice))
  if (invoice.number === null)
    return {
      title: outcome,
      detail: `Sends ${formatDay(invoice.issued)}, due ${due}`,
    }
  const counts = [
    invoice.opens.length > 0
      ? plural(invoice.opens.length, "open")
      : "not opened",
    invoice.reminders.length > 0
      ? plural(invoice.reminders.length, "reminder")
      : null,
    invoice.payments.length > 0
      ? plural(invoice.payments.length, "payment")
      : null,
  ].filter(Boolean)
  return {
    title: endingOf(invoice) ?? outcome,
    detail: [`Due ${due}`, ...counts].join(", "),
  }
}

/** A part's place inside one month, in shares of that month. */
function pieceOf(slot: MonthSlot, from: number, to: number) {
  const start = Math.max(slot.from, from)
  const end = Math.min(slot.to, to)
  if (end <= start) return null
  const days = slot.to - slot.from
  return {
    left: ((start - slot.from) / days) * 100,
    width: ((end - start) / days) * 100,
  }
}

export const TimelineCell = memo(function TimelineCell({
  invoice,
}: {
  invoice: Invoice
}) {
  const zoom = useContext(ZoomContext)
  const status = statusOf(invoice)
  const bar = BAR[toneOf(invoice)]
  const issued = dayNumber(invoice.issued)
  const due = dayNumber(dueOf(invoice))
  const end = dayNumber(barEndOf(invoice))
  const open = status === "due" || status === "late" || status === "disputed"
  const parts =
    status === "draft"
      ? [{ from: issued, to: due, fill: bar.ahead }]
      : [
          { from: issued, to: Math.min(due, end), fill: bar.calm },
          { from: due, to: end, fill: bar.over },
          ...(open ? [{ from: end, to: due, fill: bar.ahead }] : []),
        ]
  const outlook = outlookOf(invoice)
  const tip = tipOf(invoice, outlook.text)
  const months = monthsOf(zoom)

  return (
    <div className="flex w-full flex-col gap-1.5">
      <span className="sr-only">{`${spokenOf(invoice)}, ${outlook.text}`}</span>
      <span aria-hidden="true" className="flex items-center gap-2">
        <span className={SLOTS}>
          {months.map((slot) => (
            <span
              key={slot.from}
              className="relative h-2 basis-0 overflow-hidden rounded-full bg-muted"
              style={slotStyle(slot)}
            >
              {parts.map((part, index) => {
                const piece = pieceOf(slot, part.from, part.to)
                return piece ? (
                  <span
                    key={index}
                    className={cn("absolute inset-y-0", part.fill)}
                    style={{
                      left: `${piece.left}%`,
                      width: `${piece.width}%`,
                    }}
                  />
                ) : null
              })}
            </span>
          ))}
        </span>
        <Tooltip>
          <TooltipTrigger
            render={
              <span
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full text-white [&_svg]:size-3",
                  outlook.fill,
                  // A triangle's weight sits low in its box; a pixel up
                  // centres it in the circle by eye.
                  outlook.mark === UI_ICONS.warning && "[&_svg]:-translate-y-px"
                )}
              />
            }
          >
            {outlook.mark}
          </TooltipTrigger>
          <TooltipContent className="flex flex-col items-start gap-0.5 tabular-nums">
            <span className="font-medium">{tip.title}</span>
            <span className="opacity-70">{tip.detail}</span>
          </TooltipContent>
        </Tooltip>
      </span>
      <span aria-hidden="true" className="flex items-center gap-2">
        <span className={cn(SLOTS, "text-xs text-muted-foreground")}>
          {months.map((slot) => (
            <span
              key={slot.from}
              className={cn("min-w-0 basis-0 truncate text-center", CAP_BOX)}
              style={slotStyle(slot)}
            >
              {slot.label}
            </span>
          ))}
        </span>
        {/* Keeps each name under its own stretch of bar. */}
        <span className="w-5 shrink-0" />
      </span>
    </div>
  )
})
