import {
  createContext,
  memo,
  useContext,
  useState,
  type ReactNode,
} from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import { AvatarGroup } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import {
  OWNER_IDS,
  OWNERS,
  TODAY,
  type CustomerId,
  type Invoice,
  type OwnerId,
} from "./data"
import { formatDay, formatMoney, plural } from "./format"
import { UI_ICONS } from "./icons"
import { type InvoiceGroup, type OwnerBook } from "./invoice-groups"
import {
  balanceOf,
  CONFIDENCE_LABEL,
  contactOf,
  customerOf,
  dueOf,
  expectationOf,
  labelOf,
  lateOf,
  paidOf,
  statusOf,
  totalOf,
  toUsd,
  type NextStep,
  type StepAction,
} from "./invoice-math"
import {
  CAP_BOX,
  CAP_TRUNCATE,
  CustomerMark,
  DotSeparator,
  INFO_INK,
  PersonAvatar,
  PROMISE_BADGE,
  StatusBadge,
  WorkMark,
} from "./value-faces"

/** What a row can do from its cells; the rest lives in the invoice sheet. */
export interface InvoiceActions {
  /** origin: the control that opened it, which takes focus back on close. */
  openDetails: (id: string, origin: HTMLElement | null) => void
  /** The row's next step, from its button. */
  runStep: (id: string, origin: HTMLElement | null) => void
  /** Narrows the grid to one owner's invoices; null shows everyone's. */
  showOwner: (ownerId: OwnerId | null) => void
  reassign: (id: string, ownerId: OwnerId) => void
}

const InvoiceActionsContext = createContext<InvoiceActions | null>(null)
export const InvoiceActionsProvider = InvoiceActionsContext.Provider

/** Per-render facts the cells need about other rows. */
export interface GridFacts {
  steps: Map<string, NextStep>
  /** Open invoices per customer, for "2 open". */
  openByCustomer: Map<string, number>
  owners: Map<OwnerId, OwnerBook>
  /** The one owner the grid is narrowed to, if any. */
  shownOwner: OwnerId | null
}

const GridFactsContext = createContext<GridFacts | null>(null)
export const GridFactsProvider = GridFactsContext.Provider

function useInvoiceActions() {
  const actions = useContext(InvoiceActionsContext)
  if (!actions)
    throw new Error("Invoice cells must render inside InvoiceActionsProvider")
  return actions
}

function useGridFacts() {
  const facts = useContext(GridFactsContext)
  if (!facts)
    throw new Error("Invoice cells must render inside GridFactsProvider")
  return facts
}

// ── Customer ──

export const CustomerCell = memo(function CustomerCell({
  invoice,
}: {
  invoice: Invoice
}) {
  const { openDetails } = useInvoiceActions()
  const { openByCustomer } = useGridFacts()
  const customer = customerOf(invoice)
  const contact = contactOf(invoice)
  const open = openByCustomer.get(invoice.customerId) ?? 0

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <WorkMark invoice={invoice} />
      <div className="flex min-w-0 flex-col gap-1">
        <button
          type="button"
          onClick={(event) => openDetails(invoice.id, event.currentTarget)}
          aria-label={`Open ${labelOf(invoice)}, ${customer.name}`}
          className="cursor-pointer truncate text-left text-sm font-medium text-foreground underline-offset-2 transition-colors hover:text-primary hover:underline"
        >
          {customer.name}
        </button>
        <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          <PersonAvatar
            person={contact}
            className="me-0.5 size-4 data-[size=sm]:size-4"
          />
          <span className={cn("min-w-0", CAP_TRUNCATE)}>{contact.name}</span>
          {open > 1 ? (
            <Badge variant="outline" className="shrink-0 tabular-nums">
              <span className={CAP_BOX}>{open} open</span>
            </Badge>
          ) : null}
        </span>
      </div>
    </div>
  )
})

// ── Money ──

/** The balance in the invoice's currency; under it what it is in USD, or
 *  how much of it is paid. */
export const BalanceCell = memo(function BalanceCell({
  invoice,
}: {
  invoice: Invoice
}) {
  const status = statusOf(invoice)
  const balance = balanceOf(invoice)
  const total = totalOf(invoice)
  const paid = paidOf(invoice)
  const foreign = invoice.currency !== "USD"

  let main: ReactNode = formatMoney(balance, invoice.currency)
  let sub: ReactNode = null
  if (status === "draft") {
    main = formatMoney(invoice.amount, invoice.currency)
    sub = "Not billed"
  } else if (status === "void") {
    sub = (
      <span className="line-through">
        {formatMoney(total, invoice.currency)}
      </span>
    )
  } else if (status === "writtenOff") {
    sub = `${formatMoney(total, invoice.currency)} lost`
  } else if (status === "paid") {
    sub = `of ${formatMoney(total, invoice.currency)}`
  } else if (paid > 0) {
    sub = foreign
      ? `≈ ${formatMoney(toUsd(balance, invoice.currency))}`
      : `of ${formatMoney(total, invoice.currency)}`
  } else if (foreign) {
    sub = `≈ ${formatMoney(toUsd(balance, invoice.currency))}`
  } else {
    sub = "USD"
  }
  const muted = balance === 0

  return (
    <div className="flex min-w-0 flex-col items-end gap-1">
      <span
        className={cn(
          // A grid's main line, 14px medium, as the Dashboard's amounts are.
          "text-sm font-medium tabular-nums",
          muted ? "text-muted-foreground" : "text-foreground"
        )}
      >
        {main}
      </span>
      {sub ? (
        <span className="text-xs text-muted-foreground tabular-nums">
          {sub}
        </span>
      ) : null}
    </div>
  )
})

// ── Status ──

/** The badge, and under it when it was due and which invoice it is. */
export const StatusCell = memo(function StatusCell({
  invoice,
}: {
  invoice: Invoice
}) {
  const status = statusOf(invoice)
  const open = status === "due" || status === "late"
  const lead =
    status === "draft"
      ? "No number yet"
      : status === "disputed"
        ? "Paused"
        : open
          ? `Due ${formatDay(dueOf(invoice))}`
          : null

  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      <StatusBadge invoice={invoice} icon />
      <span className="flex min-w-0 items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
        {lead ? (
          <>
            <span className={CAP_TRUNCATE}>{lead}</span>
            {invoice.number !== null ? <DotSeparator /> : null}
          </>
        ) : null}
        {invoice.number !== null ? (
          <span className={CAP_BOX}>{labelOf(invoice)}</span>
        ) : null}
      </span>
    </div>
  )
})

// ── Expected ──

/** How sure a forecast is, in the badge's own words and colours. */
const CONFIDENCE_BADGE = {
  3: "success-light",
  2: "warning-light",
  1: "destructive-light",
} as const

export const ExpectedCell = memo(function ExpectedCell({
  invoice,
}: {
  invoice: Invoice
}) {
  const expected = expectationOf(invoice)
  let day: ReactNode
  let badge: ReactNode
  const quiet = (text: string) => (
    <span className="font-normal text-muted-foreground">{text}</span>
  )
  switch (expected.kind) {
    case "promise":
      day = formatDay(expected.day)
      badge = (
        <Badge variant="outline" className={PROMISE_BADGE}>
          Promised
        </Badge>
      )
      break
    case "forecast":
      day = formatDay(expected.day)
      badge = (
        <Badge variant={CONFIDENCE_BADGE[expected.confidence]}>
          {CONFIDENCE_LABEL[expected.confidence]}
        </Badge>
      )
      break
    case "risk":
      day = quiet("No date")
      badge = <Badge variant="destructive-light">At risk</Badge>
      break
    case "paid":
      day = formatDay(expected.day)
      badge = <Badge variant="success-light">Paid</Badge>
      break
    case "hold":
      day = "On hold"
      badge = (
        <Badge variant="info-light" className={INFO_INK}>
          Until settled
        </Badge>
      )
      break
    case "agency":
      day = "Agency"
      badge = <Badge variant="secondary">Collecting</Badge>
      break
    case "draft":
      day = quiet("Not sent")
      badge = (
        <Badge variant="outline">
          {invoice.issued === TODAY
            ? "Sends today"
            : `Sends ${formatDay(invoice.issued)}`}
        </Badge>
      )
      break
    default:
      day = quiet("None")
      badge = <Badge variant="outline">Nothing owed</Badge>
  }
  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      <span className="text-sm font-medium whitespace-nowrap text-foreground tabular-nums">
        {day}
      </span>
      {badge}
    </div>
  )
})

// ── Next step ──

const STEP_ICONS: Record<StepAction, ReactNode> = {
  send: UI_ICONS.send,
  dispute: UI_ICONS.dispute,
  call: UI_ICONS.call,
  resend: UI_ICONS.resend,
  collections: UI_ICONS.collections,
  wait: UI_ICONS.wait,
  reminder: UI_ICONS.clock,
  paused: UI_ICONS.bellOff,
  agency: UI_ICONS.collections,
  receipt: UI_ICONS.receipt,
  replaced: UI_ICONS.resend,
  badDebt: UI_ICONS.writeOff,
}

export const stepIconOf = (action: StepAction) => STEP_ICONS[action]

/** Your step's button takes the hue of what it is about; written out so
 *  Tailwind keeps every class. */
const BLUE_STEP =
  "border-blue-500/30 bg-blue-500/5 hover:bg-blue-500/10 dark:border-blue-500/40 dark:bg-blue-500/10 dark:hover:bg-blue-500/20 [&_svg]:text-blue-500"
const STEP_TINTS: Partial<Record<StepAction, string>> = {
  collections:
    "border-destructive/30 bg-destructive/5 hover:bg-destructive/10 dark:border-destructive/40 dark:bg-destructive/10 dark:hover:bg-destructive/20 [&_svg]:text-destructive",
  dispute:
    "border-info/30 bg-info/5 hover:bg-info/10 dark:border-info/40 dark:bg-info/10 dark:hover:bg-info/20 [&_svg]:text-info",
  call: "border-warning/40 bg-warning/5 hover:bg-warning/10 dark:border-warning/40 dark:bg-warning/10 dark:hover:bg-warning/20 [&_svg]:text-warning",
  resend: BLUE_STEP,
  send: BLUE_STEP,
}

/** Yours is a button that does it; the rest say what runs by itself. */
export const NextStepCell = memo(function NextStepCell({
  invoice,
}: {
  invoice: Invoice
}) {
  const { runStep } = useInvoiceActions()
  const step = useGridFacts().steps.get(invoice.id)
  if (!step) return null

  return (
    <div className="flex min-w-0 items-center">
      {step.yours ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn("min-w-0", STEP_TINTS[step.action])}
          onClick={(event) => runStep(invoice.id, event.currentTarget)}
        >
          {STEP_ICONS[step.action]}
          <span className={CAP_TRUNCATE}>{step.label}</span>
        </Button>
      ) : (
        <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0">
          {STEP_ICONS[step.action]}
          <span className={CAP_TRUNCATE}>{step.label}</span>
        </span>
      )}
    </div>
  )
})

/** Two lines on their own line boxes, spaced like the popover header. */
const STACK = "flex min-w-0 flex-col gap-0.5"

/** The rule inside the owner card stops at its content edge; the ones
 *  under the header and over the footer run edge to edge. */
const CARD_RULE = "mx-3 data-horizontal:w-auto"

/** Where an open invoice stands in time; the step beside it already names a
 *  dispute, so the status word would say it twice. */
function timingOf(invoice: Invoice) {
  const late = lateOf(invoice)
  if (late > 0) return `${late}d late`
  return late === 0 ? "Due today" : `Due in ${-late}d`
}

/** A figure on the left, its label on the right: the owner card's facts. */
function Fact({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-sm font-medium text-foreground tabular-nums">
        {value}
      </span>
      <span className="truncate text-xs text-muted-foreground">{label}</span>
    </div>
  )
}

/** Who chases it, whether they are around and their role. The face opens
 *  their book: what they own, what needs them first, and a hand-over for
 *  this invoice. */
export const OwnerCell = memo(function OwnerCell({
  invoice,
}: {
  invoice: Invoice
}) {
  const { openDetails, showOwner, reassign } = useInvoiceActions()
  const { owners, steps, shownOwner } = useGridFacts()
  const owner = OWNERS[invoice.ownerId]
  const book = owners.get(invoice.ownerId)
  const first = owner.name.split(" ")[0]
  const others = OWNER_IDS.filter((id) => id !== invoice.ownerId)
  const handed = invoice.number === null ? "this draft" : labelOf(invoice)
  // From their card the grid narrows to this owner, or widens back.
  const filtered = shownOwner === invoice.ownerId
  // Held here so the card's own close button can shut it.
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            data-owner-face={invoice.id}
            aria-label={`${owner.name}, owner of ${labelOf(invoice)}`}
            className="group/owner flex max-w-full min-w-0 cursor-pointer rounded-md text-start outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
        }
      >
        <span className="flex min-w-0 items-center gap-2">
          <PersonAvatar person={owner} size="default" presence />
          <span className={STACK}>
            <span className="truncate text-sm font-medium text-foreground">
              {owner.name}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {owner.role}
            </span>
          </span>
        </span>
      </PopoverTrigger>
      {/* Focus stays on the face so opening it rings nothing. */}
      <PopoverContent
        align="end"
        initialFocus={false}
        className="w-80 gap-0 p-0"
      >
        <PopoverHeader className="flex-row items-center gap-2 p-3">
          <PersonAvatar
            person={owner}
            className="size-9 data-[size=sm]:size-9"
          />
          <div className="flex min-w-0 flex-col">
            <PopoverTitle>{owner.name}</PopoverTitle>
            <PopoverDescription>{owner.role}</PopoverDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Close"
            className="ms-auto self-start text-muted-foreground hover:text-foreground"
            onClick={() => setOpen(false)}
          >
            {UI_ICONS.close}
          </Button>
        </PopoverHeader>
        <Separator />
        <div className="flex flex-col gap-2 p-3">
          <Fact
            value={formatMoney(book?.openUsd ?? 0)}
            label={plural(book?.open.length ?? 0, "open invoice")}
          />
          <Fact
            value={String(book?.needs.length ?? 0)}
            label={`${book?.needs.length === 1 ? "Needs" : "Need"} ${first} now`}
          />
          <Fact
            value={formatMoney(book?.expectedUsd ?? 0)}
            label="Expected in 30 days"
          />
        </div>
        {book && book.needs.length > 0 ? (
          <>
            <Separator className={CARD_RULE} />
            <div className="flex flex-col gap-0.5 p-1.5">
              <span className="px-1.5 py-1 text-xs text-muted-foreground">
                Next up
              </span>
              {book.needs.slice(0, 3).map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  className="h-auto justify-start gap-2 px-1.5 py-1 text-start hover:bg-transparent dark:hover:bg-transparent"
                  onClick={() => {
                    // The card closes first; focus goes back to the face
                    // when the sheet does.
                    setOpen(false)
                    openDetails(
                      item.id,
                      document.querySelector<HTMLElement>(
                        `[data-owner-face="${invoice.id}"]`
                      )
                    )
                  }}
                >
                  <WorkMark invoice={item} size="xs" />
                  <span className={cn(STACK, "flex-1")}>
                    <span className="truncate text-foreground">
                      {customerOf(item).name}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {steps.get(item.id)?.label}, {timingOf(item)}
                    </span>
                  </span>
                  <span className="text-sm text-foreground tabular-nums">
                    {formatMoney(balanceOf(item), item.currency)}
                  </span>
                </Button>
              ))}
            </div>
          </>
        ) : null}
        <Separator />
        <div className="flex items-center justify-between gap-2 p-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setOpen(false)
              showOwner(filtered ? null : invoice.ownerId)
            }}
          >
            {filtered ? UI_ICONS.close : UI_ICONS.filter}
            {filtered ? "Show All Owners" : `Filter to ${first}`}
          </Button>
          <div className="flex items-center gap-1.5">
            <span className={cn("text-xs text-muted-foreground", CAP_BOX)}>
              Reassign
            </span>
            <AvatarGroup>
              {others.map((id) => (
                <Tooltip key={id}>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        aria-label={`Reassign ${handed} to ${OWNERS[id].name}`}
                        className="relative flex cursor-pointer rounded-full outline-none hover:z-10 focus-visible:z-10 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        onClick={() => reassign(invoice.id, id)}
                      />
                    }
                  >
                    <PersonAvatar
                      person={OWNERS[id]}
                      className="ring-2 ring-background"
                    />
                  </TooltipTrigger>
                  <TooltipContent>To {OWNERS[id].name}</TooltipContent>
                </Tooltip>
              ))}
            </AvatarGroup>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
})

// ── Group rows ──

/** A customer's logo or an owner's face; a lane's name says it alone. */
function GroupMark({ group }: { group: InvoiceGroup }) {
  if (group.by === "customer")
    return <CustomerMark customerId={group.key as CustomerId} size="xs" />
  if (group.by === "owner")
    return <PersonAvatar person={OWNERS[group.key as OwnerId]} />
  return null
}

/** The chevron in the select gutter folds the group's rows on this page. */
export function GroupToggleCell({
  group,
  expanded,
  onToggle,
}: {
  group: InvoiceGroup
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-xs"
      data-group-row=""
      data-lane={group.by === "next" ? group.key : undefined}
      aria-expanded={expanded}
      aria-label={`${expanded ? "Collapse" : "Expand"} ${group.label}`}
      // Open is the resting state here: it keeps the outline's own fill so
      // the button stays clear on the band. It holds still when pressed, so
      // the chevron turns in place instead of dropping a pixel.
      className="-ms-1 text-muted-foreground active:not-aria-[haspopup]:translate-y-0 aria-expanded:bg-background dark:aria-expanded:bg-input/30"
      onClick={onToggle}
    >
      <span
        className={cn(
          "flex transition-transform duration-200 motion-reduce:transition-none",
          expanded && "rotate-90"
        )}
      >
        {UI_ICONS.chevron}
      </span>
    </Button>
  )
}

/** Needs You and Waiting have their count and sum in the cards above. */
const inCards = (group: InvoiceGroup) =>
  group.by === "next" && (group.key === "needs" || group.key === "waiting")

/** A lane's dot, in the colour of its card. */
const LANE_DOTS: Record<string, string> = {
  needs: "bg-warning",
  waiting: "bg-info",
  drafts: "bg-muted-foreground/60",
  closed: "bg-success",
}

/** A lane reads as its dot and name, a customer or an owner group as its
 *  mark and name; the count shows where the cards do not carry it. */
export function GroupLabelCell({ group }: { group: InvoiceGroup }) {
  const lane = group.by === "next"
  return (
    <div className="flex min-w-0 items-center gap-2">
      {lane ? (
        <span
          aria-hidden="true"
          className={cn("size-2 shrink-0 rounded-full", LANE_DOTS[group.key])}
        />
      ) : (
        <GroupMark group={group} />
      )}
      <span className={cn("font-medium text-foreground", CAP_TRUNCATE)}>
        {group.label}
      </span>
      {inCards(group) ? null : (
        <Badge
          variant="outline"
          radius="full"
          className="shrink-0 tabular-nums"
        >
          {group.count}
        </Badge>
      )}
      {inCards(group) ? <GroupNote group={group} /> : null}
    </div>
  )
}

/** Drafts and settled groups owe nothing now, so their sum takes the band's
 *  quieter ink; the two lanes in the cards show none here. */
export function GroupSumCell({ group }: { group: InvoiceGroup }) {
  if (inCards(group)) return null
  const owed =
    group.sumUsd > 0 && !(group.by === "next" && group.key === "drafts")
  return (
    <span
      className={cn(
        "font-medium tabular-nums",
        owed ? "text-foreground" : "text-foreground/70"
      )}
    >
      {formatMoney(group.sumUsd)}
    </span>
  )
}

/** The note runs on over the empty cells after it, like one long cell; on
 *  the tinted band muted text takes a deeper ink to stay readable. */
function GroupNote({ group }: { group: InvoiceGroup }) {
  return (
    <span
      className={cn(
        "relative z-1 ms-1 text-xs whitespace-nowrap text-foreground/70",
        CAP_BOX
      )}
    >
      {group.note}
    </span>
  )
}

/** A carded lane's note follows its name; the other groups keep theirs
 *  here, clear of the sum in the column before. */
export function GroupNoteCell({ group }: { group: InvoiceGroup }) {
  return inCards(group) ? null : <GroupNote group={group} />
}
