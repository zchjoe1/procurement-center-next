import {
  CUSTOMERS,
  OWNER_IDS,
  OWNERS,
  TODAY,
  type Invoice,
  type OwnerId,
} from "./data"
import { addDays, dayNumber, formatMoney, plural } from "./format"
import {
  balanceUsdOf,
  contactOf,
  customerOf,
  dueOf,
  expectedDayOf,
  isOpen,
  labelOf,
  lastPaymentOf,
  lateOf,
  paidOf,
  promiseActive,
  statusOf,
  toUsd,
  urgencyOf,
  usualText,
  type Lane,
  type NextStep,
  type StepAction,
} from "./invoice-math"

// ── Search ──

/** Customer, contact, description or number, as typed. */
export function matchesSearch(invoice: Invoice, query: string) {
  if (!query) return true
  const customer = customerOf(invoice)
  return [
    customer.name,
    contactOf(invoice).name,
    invoice.description,
    labelOf(invoice),
    invoice.number === null ? "" : String(invoice.number),
  ].some((text) => text.toLowerCase().includes(query))
}

// ── Status filter ──

export type StatusFilter =
  "all" | "pastDue" | "dueSoon" | "promised" | "disputed" | "drafts" | "closed"

export const STATUS_FILTERS: {
  value: StatusFilter
  label: string
  dot?: string
}[] = [
  { value: "all", label: "All" },
  { value: "pastDue", label: "Past Due", dot: "bg-destructive" },
  { value: "dueSoon", label: "Due Soon", dot: "bg-warning" },
  { value: "promised", label: "Promised", dot: "bg-teal-500" },
  { value: "disputed", label: "Disputed", dot: "bg-info" },
  { value: "drafts", label: "Drafts", dot: "bg-muted-foreground/60" },
  { value: "closed", label: "Closed", dot: "bg-success" },
]

/** Due within a week counts as soon. */
const SOON_DAYS = 7

export function matchesStatus(
  invoice: Invoice,
  filter: StatusFilter,
  step: NextStep | undefined
) {
  const status = statusOf(invoice)
  switch (filter) {
    case "all":
      return true
    case "pastDue":
      return status === "late"
    case "dueSoon":
      return status === "due" && -lateOf(invoice) <= SOON_DAYS
    case "promised":
      return isOpen(invoice) && promiseActive(invoice)
    case "disputed":
      return status === "disputed"
    case "drafts":
      return status === "draft"
    case "closed":
      return step?.lane === "closed"
  }
}

// ── Grouping ──

export type GroupBy = "next" | "customer" | "owner" | "none"

export const GROUP_BY_OPTIONS: { value: GroupBy; label: string }[] = [
  { value: "next", label: "Next Step" },
  { value: "customer", label: "Customer" },
  { value: "owner", label: "Owner" },
  { value: "none", label: "None" },
]

const LANE_ORDER: Lane[] = ["needs", "waiting", "drafts", "closed"]

const LANE_LABELS: Record<Lane, string> = {
  needs: "Needs You",
  waiting: "Waiting",
  drafts: "Drafts",
  closed: "Closed",
}

export interface InvoiceGroup {
  key: string
  by: Exclude<GroupBy, "none">
  label: string
  /** Every invoice in the group, on any page. */
  count: number
  /** Open balance in USD; for drafts, what they bill once sent. */
  sumUsd: number
  note: string
}

export type GridRow =
  | { kind: "group"; id: string; group: InvoiceGroup; subRows: GridRow[] }
  | { kind: "invoice"; id: string; invoice: Invoice }

/** The day an invoice left the list: paid, voided or written off. */
export const closedDayOf = (invoice: Invoice) =>
  invoice.closedOn ?? lastPaymentOf(invoice)?.day ?? invoice.issued

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven"]
const count = (n: number) => WORDS[n] ?? String(n)

const listed = (parts: string[]) =>
  parts.length < 2
    ? (parts[0] ?? "")
    : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`

/** Each step said as part of "Your move: ...". */
const MOVE_PHRASES: Partial<Record<StepAction, (n: number) => string>> = {
  collections: (n) =>
    n === 1 ? "one for collections" : `${count(n)} for collections`,
  call: (n) => (n === 1 ? "a call" : `${count(n)} calls`),
  dispute: (n) => (n === 1 ? "a dispute" : `${count(n)} disputes`),
  resend: (n) =>
    n === 1 ? "an invoice nobody opened" : `${count(n)} invoices nobody opened`,
}

const WAIT_PHRASES: Partial<Record<StepAction, string>> = {
  wait: "promises",
  reminder: "automatic reminders",
  agency: "the collections agency",
}

function laneNote(
  lane: Lane,
  members: Invoice[],
  onPage: Invoice[],
  steps: Map<string, NextStep>
) {
  const actions = new Map<StepAction, number>()
  for (const invoice of members) {
    const action = steps.get(invoice.id)?.action
    if (action) actions.set(action, (actions.get(action) ?? 0) + 1)
  }
  if (lane === "needs") {
    const parts = [...actions].flatMap(([action, n]) => {
      const phrase = MOVE_PHRASES[action]
      return phrase ? [phrase(n)] : []
    })
    return parts.length > 0 ? `Your move: ${listed(parts)}` : "Your move"
  }
  if (lane === "waiting") {
    const parts = [...actions.keys()].flatMap((action) => {
      const phrase = WAIT_PHRASES[action]
      return phrase ? [phrase] : []
    })
    if (parts.length === 0) return "Nothing to do until a date comes up"
    const text = listed(parts)
    return `${text[0].toUpperCase()}${text.slice(1)} ${parts.length > 1 ? "are" : "is"} on it`
  }
  if (lane === "drafts") return "Not sent yet, so not in the open balance"
  const collected = onPage
    .filter((invoice) => statusOf(invoice) === "paid")
    .reduce((sum, invoice) => sum + toUsd(paidOf(invoice), invoice.currency), 0)
  const voids = onPage.filter((invoice) => statusOf(invoice) === "void").length
  const writtenOff = onPage
    .filter((invoice) => statusOf(invoice) === "writtenOff")
    .reduce(
      (sum, invoice) =>
        sum + toUsd(invoice.amount - invoice.credit, invoice.currency),
      0
    )
  const parts = [
    collected > 0 ? `${formatMoney(collected)} collected` : null,
    voids > 0 ? `${voids} void` : null,
    writtenOff > 0 ? `${formatMoney(writtenOff)} written off` : null,
  ].filter((part): part is string => part !== null)
  return `Paid, void and written off, newest first. ${onPage.length} of ${members.length} on this page${parts.length > 0 ? `: ${parts.join(", ")}` : ""}`
}

const in30 = dayNumber(addDays(TODAY, 30))

function groupNote(
  by: InvoiceGroup["by"],
  key: string,
  members: Invoice[],
  onPage: Invoice[],
  steps: Map<string, NextStep>
) {
  if (by === "next") return laneNote(key as Lane, members, onPage, steps)
  const open = members.filter(isOpen)
  if (by === "customer") {
    const customer = CUSTOMERS[key as keyof typeof CUSTOMERS]
    const openText =
      open.length === 0
        ? "No open invoices"
        : plural(open.length, "open invoice")
    return `${openText}, ${usualText(customer)}`
  }
  const needs = members.filter(
    (invoice) => steps.get(invoice.id)?.lane === "needs"
  )
  const dueIn30 = open.filter((invoice) => dayNumber(dueOf(invoice)) <= in30)
  const first = OWNERS[key as OwnerId].name.split(" ")[0]
  const needsText =
    needs.length === 0
      ? `Nothing needs ${first}`
      : `${needs.length} ${needs.length === 1 ? "needs" : "need"} ${first}`
  return `${needsText}, ${dueIn30.length === 0 ? "none" : dueIn30.length} due within 30 days`
}

function keyOf(by: InvoiceGroup["by"], invoice: Invoice, step?: NextStep) {
  if (by === "next") return step?.lane ?? "closed"
  if (by === "customer") return invoice.customerId
  return invoice.ownerId
}

function labelOfGroup(by: InvoiceGroup["by"], key: string) {
  if (by === "next") return LANE_LABELS[key as Lane]
  if (by === "customer") return CUSTOMERS[key as keyof typeof CUSTOMERS].name
  return OWNERS[key as OwnerId].name
}

/** Groups in their fixed order (customers by what they owe); inside one the
 *  latest first, drafts by send day, closed newest first. */
export function orderInvoices(
  invoices: Invoice[],
  groupBy: GroupBy,
  steps: Map<string, NextStep>
) {
  const owed = new Map<string, number>()
  for (const invoice of invoices)
    owed.set(
      invoice.customerId,
      (owed.get(invoice.customerId) ?? 0) + balanceUsdOf(invoice)
    )
  const groupRank = (invoice: Invoice) => {
    const lane = LANE_ORDER.indexOf(steps.get(invoice.id)?.lane ?? "closed")
    if (groupBy === "customer")
      return -(owed.get(invoice.customerId) ?? 0) * 10 + lane / 10
    if (groupBy === "owner")
      return OWNER_IDS.indexOf(invoice.ownerId) * 10 + lane
    return lane
  }
  const laneOf = (invoice: Invoice) => steps.get(invoice.id)?.lane
  // Open work is chased per account: a customer's rows in one group sit
  // together, behind its most urgent one.
  const lead = new Map<string, number>()
  for (const invoice of invoices) {
    const key = `${laneOf(invoice)}:${invoice.customerId}`
    lead.set(key, Math.max(lead.get(key) ?? -Infinity, urgencyOf(invoice)))
  }
  const account = (invoice: Invoice) => {
    const lane = laneOf(invoice)
    return lane === "needs" || lane === "waiting"
      ? -(lead.get(`${lane}:${invoice.customerId}`) ?? 0)
      : 0
  }
  const within = (invoice: Invoice) => {
    const lane = laneOf(invoice)
    if (lane === "closed") return -dayNumber(closedDayOf(invoice))
    if (lane === "drafts") return dayNumber(invoice.issued)
    return -urgencyOf(invoice)
  }
  return [...invoices].sort(
    (a, b) =>
      groupRank(a) - groupRank(b) ||
      (groupBy === "customer" ? a.customerId.localeCompare(b.customerId) : 0) ||
      account(a) - account(b) ||
      (account(a) !== 0 ? a.customerId.localeCompare(b.customerId) : 0) ||
      within(a) - within(b) ||
      a.id.localeCompare(b.id)
  )
}

/** The page's invoices under their headers; a header only shows when its
 *  group has rows on this page. */
export function buildRows(
  page: Invoice[],
  ordered: Invoice[],
  groupBy: GroupBy,
  steps: Map<string, NextStep>
): GridRow[] {
  const invoiceRow = (invoice: Invoice): GridRow => ({
    kind: "invoice",
    id: invoice.id,
    invoice,
  })
  if (groupBy === "none") return page.map(invoiceRow)
  const by = groupBy
  const members = new Map<string, Invoice[]>()
  for (const invoice of ordered) {
    const key = keyOf(by, invoice, steps.get(invoice.id))
    members.set(key, [...(members.get(key) ?? []), invoice])
  }
  const rows: GridRow[] = []
  for (const invoice of page) {
    const key = keyOf(by, invoice, steps.get(invoice.id))
    let header = rows[rows.length - 1]
    if (header?.kind !== "group" || header.group.key !== key) {
      const all = members.get(key) ?? []
      const onPage = page.filter(
        (item) => keyOf(by, item, steps.get(item.id)) === key
      )
      const drafts = by === "next" && key === "drafts"
      header = {
        kind: "group",
        id: `group-${key}`,
        group: {
          key,
          by,
          label: labelOfGroup(by, key),
          count: all.length,
          sumUsd: drafts
            ? all.reduce(
                (sum, item) => sum + toUsd(item.amount, item.currency),
                0
              )
            : all.reduce((sum, item) => sum + balanceUsdOf(item), 0),
          note: groupNote(by, key, all, onPage, steps),
        },
        subRows: [],
      }
      rows.push(header)
    }
    if (header.kind === "group") header.subRows.push(invoiceRow(invoice))
  }
  return rows
}

/** The open figures the footer shows, over every invoice in view. */
/** The cards' figures over every invoice in view: the two lanes' counts and
 *  open USD, and what is expected within 30 days. */
export function totalsOf(invoices: Invoice[], steps: Map<string, NextStep>) {
  const needs = { count: 0, usd: 0 }
  const waiting = { count: 0, usd: 0 }
  const expected = { count: 0, usd: 0 }
  const fourth = { count: 0, usd: 0 }
  for (const invoice of invoices) {
    const usd = balanceUsdOf(invoice)
    const lane = steps.get(invoice.id)?.lane
    if (lane === "needs") {
      needs.count += 1
      needs.usd += usd
    } else if (lane === "waiting") {
      waiting.count += 1
      waiting.usd += usd
    }
    // 第四张卡（到货待检/出库数量）暂无独立数据，先取 open 状态作占位，
    // 等真实材料数据接入时替换这一支，不影响其余三张卡。
    if (invoice.state === "open") {
      fourth.count += 1
      fourth.usd += usd
    }
    const day = expectedDayOf(invoice)
    if (usd > 0 && day && dayNumber(day) <= in30) {
      expected.count += 1
      expected.usd += usd
    }
  }
  return { needs, waiting, expected, fourth }
}

// ── Owners ──

export interface OwnerBook {
  /** Their open invoices, the latest first. */
  open: Invoice[]
  openUsd: number
  /** The ones whose next step is theirs to take now. */
  needs: Invoice[]
  /** Open balance whose expected pay day is within 30 days. */
  expectedUsd: number
}

/** Each owner's open work, over every invoice they own. */
export function ownerBooksOf(
  invoices: Invoice[],
  steps: Map<string, NextStep>
) {
  const books = new Map<OwnerId, OwnerBook>(
    OWNER_IDS.map((id) => [
      id,
      { open: [], openUsd: 0, needs: [], expectedUsd: 0 },
    ])
  )
  const byUrgency = [...invoices].sort((a, b) => urgencyOf(b) - urgencyOf(a))
  for (const invoice of byUrgency) {
    const book = books.get(invoice.ownerId)
    if (!book || !isOpen(invoice)) continue
    book.open.push(invoice)
    book.openUsd += balanceUsdOf(invoice)
    if (steps.get(invoice.id)?.lane === "needs") book.needs.push(invoice)
    const day = expectedDayOf(invoice)
    if (day && dayNumber(day) <= in30) book.expectedUsd += balanceUsdOf(invoice)
  }
  return books
}
