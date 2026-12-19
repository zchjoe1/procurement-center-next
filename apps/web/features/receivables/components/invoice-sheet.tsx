import { useMemo, useRef, useState, type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"

import {
  LogCallPopover,
  RecordPaymentPopover,
  ResolveDisputePopover,
  type PaymentDraft,
} from "./action-popovers"
import { OWNERS, type Invoice } from "./data"
import { formatDay, formatDayYear, formatMoney, plural } from "./format"
import { UI_ICONS } from "./icons"
import { type CallOutcome } from "./invoice-actions"
import { stepIconOf } from "./invoice-cells"
import {
  InvoiceForm,
  SHEET_BODY,
  SHEET_FOOTER,
  type InvoiceValues,
} from "./invoice-form"
import {
  balanceOf,
  CONFIDENCE_LABEL,
  contactOf,
  customerOf,
  dueOf,
  expectationOf,
  isOpen,
  labelOf,
  lateOf,
  nextStepOf,
  paidOf,
  reminderPlanOf,
  statusOf,
  STEP_LABELS,
  STEP_OFFSETS,
  totalOf,
  toUsd,
  usualText,
  type ReminderState,
} from "./invoice-math"
import { historyPointsOf, PaymentHistoryChart } from "./payment-history-chart"
import {
  CAP_BOX,
  DotSeparator,
  MethodFace,
  PersonFace,
  Signal,
  StatusBadge,
  WorkMark,
} from "./value-faces"

export type SheetState =
  | { mode: "view"; id: string }
  /** from: the invoice whose view opened the form, so Back returns there. */
  | { mode: "edit"; id: string; from?: string }
  /** New Invoice: the same form, blank. */
  | { mode: "create" }

export interface SheetActions {
  /** Another invoice, from the customer's list. */
  onOpenInvoice: (id: string) => void
  onEdit: (id: string, from?: string) => void
  onBackToView: (id: string) => void
  onSave: (id: string, values: InvoiceValues, send: boolean) => void
  /** A new invoice from the blank form, as a draft or sent now. */
  onCreate: (values: InvoiceValues, send: boolean) => void
  onRecordPayment: (id: string, payment: PaymentDraft) => void
  onLogCall: (
    id: string,
    outcome: CallOutcome,
    details: { day?: string; note?: string }
  ) => void
  onResolve: (id: string, credit: number, note: string) => void
  onSendReminder: (id: string) => void
  onResend: (id: string) => void
  onSetAutoRemind: (id: string, on: boolean) => void
  onSendDraft: (id: string) => void
  onDuplicate: (id: string) => void
  onExport: (id: string) => void
  onCollections: (id: string, origin: HTMLElement | null) => void
  onVoid: (id: string, origin: HTMLElement | null) => void
  onWriteOff: (id: string, origin: HTMLElement | null) => void
  onDelete: (id: string, origin: HTMLElement | null) => void
}

/** The floating inset shell, held off every edge; its geometry takes the
 *  Sheet's side variant, so it replaces an installed Sheet's own. */
const SHEET_SHELL =
  "left-auto flex flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none data-[side=right]:inset-y-4 data-[side=right]:right-4 data-[side=right]:h-[calc(100svh-2rem)] data-[side=right]:w-[min(36rem,calc(100vw-2rem))] data-[side=right]:sm:max-w-none"

/** Facts as label and value rows, one column of labels. */
/** Every list row in the sheet, as the job sheet draws them: an xs Item
 *  inside an li with a line under it, its text on the section title's x. */
const LIST_ROW = "rounded-none border-0 px-4"

/** The job sheet's fact grid: labels in a fixed column, no lines, the
 *  section title's 16px inset. */
const FACT_GRID =
  "grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 py-3 text-sm"

// ── Shared pieces ──

/** A secondary frame: dense like the grid's, with a header band. */
function Section({
  title,
  hint,
  action,
  flush = false,
  children,
}: {
  title: string
  hint?: string
  action?: ReactNode
  /** A list runs edge to edge; everything else keeps the panel inset. */
  flush?: boolean
  children: ReactNode
}) {
  return (
    <Frame dense spacing="default" className="min-w-0">
      <FrameHeader className="flex-row items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-px">
          <FrameTitle>{title}</FrameTitle>
          {hint ? (
            <FrameDescription className="text-xs">{hint}</FrameDescription>
          ) : null}
        </div>
        {action}
      </FrameHeader>
      <FramePanel className={flush ? "p-0" : undefined}>{children}</FramePanel>
    </Frame>
  )
}

// ── Overview ──

const REMINDER_BADGE: Record<
  ReminderState,
  {
    text: string
    variant: "outline" | "secondary" | "info-light" | "invert-light"
  }
> = {
  sent: { text: "已发送", variant: "secondary" },
  held: { text: "已搁置", variant: "info-light" },
  scheduled: { text: "已排期", variant: "outline" },
  paused: { text: "已暂停", variant: "invert-light" },
}

function NextStepSection({
  invoice,
  all,
}: {
  invoice: Invoice
  all: Invoice[]
}) {
  const step = nextStepOf(invoice, all)
  const owner = OWNERS[invoice.ownerId]
  // A closed invoice has no step left, only how it ended.
  const closed = step.lane === "closed"
  return (
    <Section
      title={closed ? "Outcome" : "Next Step"}
      hint={
        closed
          ? undefined
          : step.yours
            ? `${owner.name}'s move`
            : "Runs by itself"
      }
    >
      <div className="flex items-start gap-3">
        <IconTile size="sm" aria-hidden="true">
          {stepIconOf(step.action)}
        </IconTile>
        <div className="flex min-w-0 flex-col gap-1">
          {/* Only the top leading goes, so the label's cap line meets the
              tile's top and the line under it keeps its breath. */}
          <span className="text-sm font-medium text-foreground [text-box:trim-start_cap_alphabetic]">
            {step.label}
          </span>
          <span className="text-sm text-muted-foreground">{step.why}</span>
        </div>
      </div>
    </Section>
  )
}

/** The invoice in one place: what is owed and when, then its dates and
 *  people. */
function InvoiceSection({ invoice }: { invoice: Invoice }) {
  const contact = contactOf(invoice)
  const draft = invoice.state === "draft"
  const total = totalOf(invoice)
  const paid = paidOf(invoice)
  const balance = balanceOf(invoice)
  const expected = expectationOf(invoice)
  const status = statusOf(invoice)
  const foreign = invoice.currency !== "USD"

  let expectedText: ReactNode = null
  if (expected.kind === "promise" || expected.kind === "forecast")
    expectedText = (
      <span className="flex items-center gap-2">
        <Signal level={expected.confidence} />
        <span className={cn("tabular-nums", CAP_BOX)}>
          {formatDay(expected.day)},{" "}
          {expected.kind === "promise"
            ? "promised"
            : CONFIDENCE_LABEL[expected.confidence].toLowerCase()}
        </span>
      </span>
    )
  else if (expected.kind === "risk")
    expectedText = (
      <span className="flex items-center gap-2">
        <Signal level={1} />
        <span className={CAP_BOX}>No date, at risk</span>
      </span>
    )
  else if (expected.kind === "hold")
    expectedText = "On hold until the dispute is settled"
  else if (expected.kind === "agency")
    expectedText = "With the collections agency"

  const owner = OWNERS[invoice.ownerId]
  const facts: { label: string; value: ReactNode }[] = [
    {
      label: "Balance",
      value: (
        <span className="flex items-center gap-2 tabular-nums">
          <span className={cn("font-medium text-foreground", CAP_BOX)}>
            {formatMoney(balance, invoice.currency)}
          </span>
          {foreign && balance > 0 ? (
            <span className={cn("text-xs text-muted-foreground", CAP_BOX)}>
              about {formatMoney(toUsd(balance, invoice.currency))}
            </span>
          ) : null}
        </span>
      ),
    },
    ...(expectedText
      ? [
          {
            label: "Expected",
            value: <span className="text-foreground">{expectedText}</span>,
          },
        ]
      : []),
    {
      label: draft ? "Sends" : "Issued",
      value: (
        <span className={cn("text-foreground tabular-nums", CAP_BOX)}>
          {formatDayYear(invoice.issued)}
        </span>
      ),
    },
    {
      label: `Due, Net ${invoice.terms}`,
      value: (
        <span className={cn("text-foreground tabular-nums", CAP_BOX)}>
          {formatDayYear(dueOf(invoice))}
        </span>
      ),
    },
    {
      label: "Billing contact",
      value: <PersonFace person={contact} meta={contact.email} />,
    },
    {
      // The number a "Call" step dials.
      label: "Phone",
      value: (
        <a
          href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}
          className="rounded-sm text-foreground tabular-nums underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {contact.phone}
        </a>
      ),
    },
    { label: "Owner", value: <PersonFace person={owner} meta={owner.role} /> },
  ]

  return (
    <Section
      title="Invoice"
      hint={
        status === "draft"
          ? `${formatMoney(invoice.amount, invoice.currency)} to bill, not sent yet`
          : status === "void"
            ? `${formatMoney(total, invoice.currency)} voided, nothing owed`
            : status === "writtenOff"
              ? `${formatMoney(total - paid, invoice.currency)} written off as bad debt`
              : `${formatMoney(paid, invoice.currency)} of ${formatMoney(total, invoice.currency)} paid${invoice.credit > 0 ? `, after a ${formatMoney(invoice.credit, invoice.currency)} credit` : ""}`
      }
      flush
    >
      <dl className={FACT_GRID}>
        {facts.map((fact) => (
          <div key={fact.label} className="contents">
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className="min-w-0">{fact.value}</dd>
          </div>
        ))}
      </dl>
      {invoice.payments.length > 0 ? (
        <ul className="border-t">
          {invoice.payments.map((payment) => (
            <li key={payment.id} className="border-b last:border-b-0">
              <Item size="xs" className={LIST_ROW}>
                <ItemContent>
                  <ItemTitle>
                    <MethodFace method={payment.method} />
                  </ItemTitle>
                </ItemContent>
                <ItemActions className="text-sm tabular-nums">
                  <span className="text-muted-foreground">
                    {formatDay(payment.day)}
                  </span>
                  <span className="font-medium text-foreground">
                    {formatMoney(payment.amount, invoice.currency)}
                  </span>
                </ItemActions>
              </Item>
            </li>
          ))}
        </ul>
      ) : null}
    </Section>
  )
}

function RemindersSection({
  invoice,
  onSetAutoRemind,
}: {
  invoice: Invoice
  onSetAutoRemind: (on: boolean) => void
}) {
  const plan = reminderPlanOf(invoice)
  const status = statusOf(invoice)
  const open = status === "due" || status === "late" || status === "disputed"
  return (
    <Section
      title="Reminders"
      hint={`${invoice.reminders.length} of ${STEP_OFFSETS.length} sent`}
      flush={plan.length > 0}
      action={
        open ? (
          <label className="flex items-center gap-2 text-sm">
            <span className={cn("text-muted-foreground", CAP_BOX)}>Auto</span>
            <Switch
              size="sm"
              checked={invoice.autoRemind}
              aria-label="Automatic reminders"
              onCheckedChange={onSetAutoRemind}
            />
          </label>
        ) : null
      }
    >
      {plan.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {status === "draft"
            ? "Reminders start once it is sent: the first goes out the day after it is due."
            : status === "paid"
              ? "Paid before any reminder was needed."
              : "No reminders on this invoice."}
        </p>
      ) : (
        <ul>
          {plan.map((row) => (
            <li
              key={`${row.state}-${row.step}-${row.day}`}
              className="border-b last:border-b-0"
            >
              <Item size="xs" className={LIST_ROW}>
                <ItemMedia>
                  <IconTile size="sm" aria-hidden="true">
                    {row.step === STEP_LABELS.length - 1
                      ? UI_ICONS.warning
                      : UI_ICONS.reminder}
                  </IconTile>
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{STEP_LABELS[row.step]}</ItemTitle>
                  <ItemDescription className="tabular-nums">
                    {formatDay(row.day)}
                    {row.condition ? `, ${row.condition}` : ""}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Badge variant={REMINDER_BADGE[row.state].variant}>
                    {REMINDER_BADGE[row.state].text}
                  </Badge>
                </ItemActions>
              </Item>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

// ── Customer ──

function CustomerTab({
  invoice,
  all,
  onOpenInvoice,
}: {
  invoice: Invoice
  all: Invoice[]
  onOpenInvoice: (id: string) => void
}) {
  const customer = customerOf(invoice)
  const theirs = all
    .filter((item) => item.customerId === invoice.customerId)
    .sort((a, b) => b.issued.localeCompare(a.issued))
  const open = theirs.reduce((sum, item) => sum + balanceOf(item), 0)
  const points = historyPointsOf(theirs, invoice.id)
  // Everything still in play, then the latest three closed.
  const live = theirs.filter(
    (item) => item.id === invoice.id || isOpen(item) || item.state === "draft"
  )
  const shown = [
    ...live,
    ...theirs.filter((item) => !live.includes(item)).slice(0, 3),
  ].sort((a, b) => b.issued.localeCompare(a.issued))
  return (
    <>
      <Section
        title={customer.name}
        hint={`${customer.kind}, ${usualText(customer)}`}
        flush
      >
        <ul>
          {shown.map((item) => {
            const current = item.id === invoice.id
            return (
              <li key={item.id} className="border-b last:border-b-0">
                <Item
                  size="xs"
                  className={LIST_ROW}
                  render={
                    <button
                      type="button"
                      aria-current={current ? "true" : undefined}
                      onClick={() => onOpenInvoice(item.id)}
                      className="w-full text-left"
                    />
                  }
                >
                  <ItemContent>
                    <ItemTitle className="tabular-nums">
                      {labelOf(item)}
                    </ItemTitle>
                    <ItemDescription>{item.description}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    {/* A draft's title already says Draft; a closed one shows
                      what it billed, muted, since it owes nothing now. */}
                    {item.state === "draft" ? null : (
                      <StatusBadge invoice={item} />
                    )}
                    <span
                      className={cn(
                        "w-20 text-end text-sm tabular-nums",
                        isOpen(item) || item.state === "draft"
                          ? "text-foreground"
                          : "text-muted-foreground"
                      )}
                    >
                      {formatMoney(
                        isOpen(item) ? balanceOf(item) : totalOf(item),
                        item.currency
                      )}
                    </span>
                  </ItemActions>
                </Item>
              </li>
            )
          })}
        </ul>
        <div className="flex items-center justify-between gap-3 border-t px-(--frame-panel-px) py-3 text-sm text-muted-foreground">
          <span className={CAP_BOX}>
            {shown.length} of {plural(theirs.length, "invoice")}
          </span>
          <span className={cn("tabular-nums", CAP_BOX)}>
            <span className="font-medium text-foreground">
              {formatMoney(open, invoice.currency)}
            </span>{" "}
            open
          </span>
        </div>
      </Section>
      <Section
        title="How They Pay"
        hint={`Days late, last ${points.length} invoices`}
      >
        <PaymentHistoryChart points={points} />
      </Section>
    </>
  )
}

// ── View ──

function InvoiceView({
  invoice,
  all,
  actions,
}: {
  invoice: Invoice
  all: Invoice[]
  actions: SheetActions
}) {
  const customer = customerOf(invoice)
  const status = statusOf(invoice)
  const open = status === "due" || status === "late" || status === "disputed"
  const step = nextStepOf(invoice, all)
  const canRemind =
    open && !invoice.dispute && invoice.reminders.length < STEP_OFFSETS.length
  // A promise holds the reminders: the one thing left is the money coming in.
  const promised = open && step.action === "wait"

  const paymentButton =
    open || status === "collections" ? (
      <RecordPaymentPopover
        key={`payment-${invoice.id}`}
        invoice={invoice}
        trigger={
          <Button
            type="button"
            variant={
              status === "collections" || promised ? "default" : "outline"
            }
          />
        }
        onRecord={(payment) => actions.onRecordPayment(invoice.id, payment)}
      />
    ) : null

  let primary: ReactNode = null
  if (status === "draft")
    primary = (
      <>
        <Button
          type="button"
          variant="outline"
          onClick={() => actions.onEdit(invoice.id, invoice.id)}
        >
          {UI_ICONS.edit}
          Edit
        </Button>
        <Button type="button" onClick={() => actions.onSendDraft(invoice.id)}>
          {UI_ICONS.send}
          Send Invoice
        </Button>
      </>
    )
  else if (status === "disputed")
    primary = (
      <ResolveDisputePopover
        key={`dispute-${invoice.id}`}
        invoice={invoice}
        trigger={<Button type="button" />}
        onResolve={(credit, note) =>
          actions.onResolve(invoice.id, credit, note)
        }
      />
    )
  else if (open && step.action === "resend")
    primary = (
      <Button type="button" onClick={() => actions.onResend(invoice.id)}>
        {UI_ICONS.resend}
        Resend Invoice
      </Button>
    )
  else if (open && step.action === "collections")
    primary = (
      <Button
        type="button"
        onClick={(event) =>
          actions.onCollections(invoice.id, event.currentTarget)
        }
      >
        {UI_ICONS.collections}
        Hand to Collections
      </Button>
    )
  else if (promised) primary = null
  else if (open && (step.action === "call" || !canRemind))
    primary = (
      <LogCallPopover
        key={`call-${invoice.id}`}
        invoice={invoice}
        trigger={<Button type="button" />}
        onLog={(outcome, details) =>
          actions.onLogCall(invoice.id, outcome, details)
        }
      />
    )
  else if (open)
    primary = (
      <Button type="button" onClick={() => actions.onSendReminder(invoice.id)}>
        {UI_ICONS.reminder}
        Send Reminder
      </Button>
    )
  else if (status === "void" && invoice.replacedBy)
    primary = (
      <Button
        type="button"
        onClick={() =>
          invoice.replacedBy && actions.onOpenInvoice(invoice.replacedBy)
        }
      >
        {UI_ICONS.resend}
        Open Replacement
      </Button>
    )
  else if (status !== "collections")
    primary = (
      <Button type="button" onClick={() => actions.onExport(invoice.id)}>
        {UI_ICONS.export}
        Export CSV
      </Button>
    )
  const exportIsPrimary =
    status === "paid" ||
    status === "writtenOff" ||
    (status === "void" && !invoice.replacedBy)
  // Menu items unmount on select, so a dialog hands focus back to the trigger.
  const moreOrigin = () =>
    document.querySelector<HTMLElement>(`[data-sheet-more="${invoice.id}"]`)

  // Everything the row's step does not cover: edits, copies and the ways an
  // invoice leaves the list.
  const more = (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon"
            data-sheet-more={invoice.id}
            aria-label={`More actions for ${labelOf(invoice)}`}
            className="me-auto"
          />
        }
      >
        {UI_ICONS.more}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-auto">
        <DropdownMenuGroup>
          {open ? (
            <DropdownMenuItem
              onClick={() => actions.onEdit(invoice.id, invoice.id)}
            >
              {UI_ICONS.edit}
              Edit Invoice
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onClick={() => actions.onDuplicate(invoice.id)}>
            {UI_ICONS.duplicate}
            Duplicate as Draft
          </DropdownMenuItem>
          {exportIsPrimary ? null : (
            <DropdownMenuItem onClick={() => actions.onExport(invoice.id)}>
              {UI_ICONS.export}
              Export CSV
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        {status === "draft" ||
        (open && invoice.payments.length === 0) ||
        (open && lateOf(invoice) > 0) ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {status === "draft" ? (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => actions.onDelete(invoice.id, moreOrigin())}
                >
                  {UI_ICONS.trash}
                  Delete Draft
                </DropdownMenuItem>
              ) : null}
              {open && invoice.payments.length === 0 ? (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => actions.onVoid(invoice.id, moreOrigin())}
                >
                  {UI_ICONS.void}
                  Void Invoice
                </DropdownMenuItem>
              ) : null}
              {open && lateOf(invoice) > 0 ? (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => actions.onWriteOff(invoice.id, moreOrigin())}
                >
                  {UI_ICONS.writeOff}
                  Write Off
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuGroup>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <>
      {/* Header: the invoice's mark, its customer with the status right
          after, the invoice and what it bills, and the close. */}
      <div className="flex shrink-0 items-center gap-3 border-b py-3 ps-4 pe-3">
        <WorkMark invoice={invoice} size="sm" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex min-w-0 items-center gap-2">
            <SheetTitle className="truncate font-medium">
              {customer.name}
            </SheetTitle>
            <StatusBadge invoice={invoice} />
          </div>
          <SheetDescription className="flex min-w-0 items-center gap-1.5 text-sm">
            {/* A draft has no number yet; its badge already says Draft. */}
            {invoice.number === null ? null : (
              <>
                <span className="shrink-0 text-foreground tabular-nums">
                  {labelOf(invoice)}
                </span>
                <DotSeparator />
              </>
            )}
            <span className="truncate">{invoice.description}</span>
          </SheetDescription>
        </div>
        <SheetClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close"
              className="self-start text-muted-foreground hover:text-foreground"
            />
          }
        >
          {UI_ICONS.close}
        </SheetClose>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <div className={SHEET_BODY}>
          <div className="flex flex-col gap-4 p-4">
            <NextStepSection invoice={invoice} all={all} />
            <InvoiceSection invoice={invoice} />
            <CustomerTab
              invoice={invoice}
              all={all}
              onOpenInvoice={actions.onOpenInvoice}
            />
            <RemindersSection
              invoice={invoice}
              onSetAutoRemind={(on) => actions.onSetAutoRemind(invoice.id, on)}
            />
          </div>
        </div>

        {/* The footer is a muted band: its secondary buttons are outlined. The
            menu at its start holds what the step buttons do not. */}
        <div className={cn(SHEET_FOOTER, "justify-end")}>
          {more}
          {paymentButton}
          {primary}
        </div>
      </div>
    </>
  )
}

export function InvoiceSheet({
  state,
  open,
  onOpenChange,
  finalFocus,
  invoices,
  byId,
  actions,
}: {
  /** The retained state: still set while the sheet animates out. */
  state: SheetState | null
  open: boolean
  onOpenChange: (open: boolean) => void
  finalFocus: () => HTMLElement | boolean
  invoices: Invoice[]
  byId: Map<string, Invoice>
  actions: SheetActions
}) {
  const popupRef = useRef<HTMLDivElement>(null)
  const viewing = state?.mode === "view"
  // Out of view, the sheet keeps the data it closed on, so a save never
  // redraws the form it just submitted while that form fades out.
  const live = useMemo(() => ({ invoices, byId }), [invoices, byId])
  const [shown, setShown] = useState(live)
  if (open && shown !== live) setShown(live)

  let body: ReactNode = <SheetTitle className="sr-only">Invoice</SheetTitle>
  if (state?.mode === "create") {
    body = (
      <InvoiceForm
        key="create"
        invoice={null}
        onSave={(values, send) => actions.onCreate(values, send)}
      />
    )
  } else if (state?.mode === "edit") {
    const invoice = shown.byId.get(state.id)
    if (invoice)
      body = (
        <InvoiceForm
          key={`edit-${invoice.id}`}
          invoice={invoice}
          onBack={
            state.from ? () => actions.onBackToView(invoice.id) : undefined
          }
          onSave={(values, send) => actions.onSave(invoice.id, values, send)}
        />
      )
  } else if (state?.mode === "view") {
    const invoice = shown.byId.get(state.id)
    if (invoice)
      body = (
        <InvoiceView
          key={invoice.id}
          invoice={invoice}
          all={shown.invoices}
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
        // The view focuses the panel itself; a form opens on its first field.
        initialFocus={() =>
          viewing
            ? (popupRef.current ?? true)
            : (popupRef.current?.querySelector<HTMLElement>(
                "#dga28-invoice-customer:not([disabled]), #dga28-invoice-description"
              ) ?? true)
        }
        finalFocus={finalFocus}
        className={SHEET_SHELL}
      >
        {body}
      </SheetContent>
    </Sheet>
  )
}
