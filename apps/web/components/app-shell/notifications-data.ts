// The header's notification feed (notifications-menu.tsx). The types are
// ReUI App Shell 12's as the block ships them, with what Margin adds to make
// the feed work: where a notification leads (`href`, and the record it opens
// there), what its buttons settle it to, and the file it hands over. The
// feed is Margin's: each record it names is one a page shows (a blocked role grant
// on Transactions, a payment on Receivables, the P&L's Paid Search, the
// Budgets project, Cash Flow's own export), and the tests hold it to them.
// Mira Stone is the signed-in account, so the others write to her.
// Swap NOTIFICATIONS for a real feed when there is one.

import { type OpenRequestKind } from "./open-requests"

export type NotificationType =
  | "mention"
  | "comment"
  | "share"
  | "invite"
  | "billing"
  | "security"
  | "feature"
  | "deployment"
  | "usage"
  | "system"
  | "task"
  | "approval"
  | "integration"
  | "achievement"
  | "feedback"
  | "team_join"
  | "reaction"
  | "review"
  | "event"

export type NotificationVariant = "info" | "success" | "warning" | "destructive"

/** What a button does: settle the notification with an outcome, or go to
 *  the record it names (`open`). */
export type NotificationAction = {
  label: string
  variant?: "default" | "outline" | "destructive"
  does: "open" | NotificationSettlement
}

export type NotificationSettlement = {
  /** Shown in place of the buttons once pressed, with Undo beside it. */
  outcome: string
  tone: "success" | "muted"
}

export type NotificationAttachment = {
  name: string
  size: string
  /** Builds the file as its page exports it, loaded only when asked for. */
  build: () => Promise<{ body: string; type: string; summary: string }>
}

export type NotificationAvatar = {
  src: string
  fallback: string
}

export type NotificationGroupMember = {
  src: string
  fallback: string
}

export type NotificationMeta = {
  label: string
  value: string
  color?: string
}

export type Notification = {
  id: string
  type: NotificationType
  variant?: NotificationVariant
  title: string
  body?: string
  /** When it arrived, on the demo clock. */
  at: string
  unread?: boolean
  avatar?: NotificationAvatar
  username?: string
  link?: string
  badge?: string
  /** The page it leads to. */
  href?: string
  /** The record it names, opened on that page. */
  opens?: { kind: OpenRequestKind; id: string }
  actions?: NotificationAction[]
  attachment?: NotificationAttachment
  meta?: NotificationMeta
  progress?: number
  progressVariant?: "default" | "success"
  avatarGroup?: NotificationGroupMember[]
  eventDate?: string
  eventTime?: string
}

/** Margin's demo clock, the one Transactions and Controls read. */
export const NOW = "2026-11-04T14:20:00Z"

const NOW_MS = Date.parse(NOW)
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const dayOf = (ms: number) => Math.floor(ms / DAY)

/** "2m ago", "3h ago", "Yesterday", "1 week ago". 默认按 demo 时钟；真实通知传 nowMs。 */
export function timeOf(at: string, nowMs: number = NOW_MS) {
  const ms = Date.parse(at)
  const days = dayOf(nowMs) - dayOf(ms)
  if (days === 0) {
    const minutes = Math.max(1, Math.round((nowMs - ms) / MINUTE))
    return minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ago`
  }
  if (days === 1) return "Yesterday"
  if (days < 7) return `${days} days ago`
  const weeks = Math.floor(days / 7)
  return weeks === 1 ? "1 week ago" : `${weeks} weeks ago`
}

export type NotificationGroup = "Today" | "Yesterday" | "Earlier"

export function groupOf(at: string, nowMs: number = NOW_MS): NotificationGroup {
  const days = dayOf(nowMs) - dayOf(Date.parse(at))
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : "Earlier"
}

const before = (minutes: number) =>
  new Date(NOW_MS - minutes * MINUTE).toISOString()

// The team's portraits, as the P&L, Budgets and Transactions draw them.
const LEO =
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&dpr=2&q=80"
const ANIKA =
  "https://images.unsplash.com/photo-1485893086445-ed75865251e0?w=96&h=96&dpr=2&q=80"
const JAMES =
  "https://images.unsplash.com/photo-1519699047748-de8e457a634e?w=96&h=96&dpr=2&q=80"
const PRIYA =
  "https://images.unsplash.com/photo-1584308972272-9e4e7685e80f?w=96&h=96&dpr=2&q=80"

/** Cash Flow's own CSV export, 12 months by quarter, byte for byte. */
async function cashFlowByQuarter() {
  const { periodsOf, tableOf } =
    await import("@/features/cash-flow/components/cashflow")
  const periods = periodsOf("12m", "quarter")
  return {
    body: tableOf(periods, ","),
    type: "text/csv",
    summary: `${periods.length} quarters with line items.`,
  }
}

export const NOTIFICATIONS: Notification[] = [
  {
    id: "mention",
    type: "mention",
    title: "mentioned you in",
    body: '"Can you check the marketing line before we lock the forecast?"',
    at: before(2),
    unread: true,
    avatar: { src: LEO, fallback: "LG" },
    username: "@leo",
    link: "Paid Search",
    href: "/analysis/procurement",
    opens: { kind: "pnl-line", id: "paid-search" },
  },
  {
    id: "approval",
    type: "approval",
    variant: "warning",
    title: "Role Approval",
    body: "Marco asked for us-payment-releaser on US Inc for four hours. Roles that release payments need a second approver from Finance.",
    at: before(14),
    unread: true,
    href: "/ledger/suppliers",
    opens: { kind: "entry", id: "TXN-8c21d7" },
    actions: [
      {
        label: "Approve",
        variant: "default",
        does: {
          outcome: "Approved by you",
          tone: "success",
        },
      },
      { label: "Review", variant: "outline", does: "open" },
    ],
    meta: { label: "Priority", value: "High", color: "text-warning" },
  },
  {
    id: "share",
    type: "share",
    title: "shared",
    body: "Cash flow by quarter",
    at: before(16),
    unread: true,
    avatar: { src: ANIKA, fallback: "AR" },
    username: "@anika",
    href: "/inventory/product",
    attachment: {
      name: "cashflow-12m-quarterly.csv",
      size: "540 B",
      build: cashFlowByQuarter,
    },
  },
  {
    id: "task",
    type: "task",
    variant: "info",
    title: "Reconciliation Assigned",
    body: "Reconcile the Operating account for October.",
    at: before(28),
    unread: true,
    href: "/ledger/suppliers",
    meta: { label: "Due", value: "Today", color: "text-destructive" },
  },
  {
    id: "team",
    type: "team_join",
    variant: "success",
    title: "3 people joined Finance",
    body: "James, Priya and Leo joined the Margin workspace.",
    at: before(42),
    unread: true,
    avatarGroup: [
      { src: JAMES, fallback: "JW" },
      { src: PRIYA, fallback: "PS" },
      { src: LEO, fallback: "LG" },
    ],
  },
  {
    id: "budget",
    type: "usage",
    variant: "warning",
    title: "Billing Replatform At 99.7%",
    body: "The forecast is $290,550 of the $291,390 approved.",
    at: before(60),
    href: "/analysis/quality",
    progress: 99.7,
  },
  {
    id: "event",
    type: "event",
    variant: "info",
    title: "Month-End Close Review",
    body: "Walk through the October close with the controller.",
    at: before(120),
    unread: true,
    eventDate: "Nov 12, 2026",
    eventTime: "10:00 to 11:00 AM",
    meta: { label: "Where", value: "Meet", color: "text-info" },
    actions: [
      {
        label: "Join",
        variant: "default",
        does: {
          outcome: "You're going",
          tone: "success",
        },
      },
      {
        label: "Decline",
        variant: "outline",
        does: { outcome: "Declined", tone: "muted" },
      },
    ],
  },
  {
    id: "payment",
    type: "billing",
    variant: "success",
    title: "Payment Received",
    body: "Summit Outdoor paid invoice INV-8140.",
    at: before(180),
    badge: "$19,560.00",
    href: "/inventory/material",
    opens: { kind: "invoice", id: "inv-8140" },
  },
  {
    id: "close",
    type: "achievement",
    variant: "success",
    title: "October Close Complete",
    body: "All 48 close tasks finished two days early.",
    at: before(240),
    href: "/analysis/procurement",
    progress: 100,
    progressVariant: "success",
    meta: { label: "Goal", value: "48 tasks", color: "text-success" },
  },
  {
    id: "bank-feed",
    type: "integration",
    variant: "success",
    title: "Bank Feed Connected",
    body: "Operating account transactions now sync to the Ledger.",
    at: before(300),
    href: "/ledger/suppliers",
  },
  {
    id: "invite",
    type: "invite",
    variant: "info",
    title: "Entity Invitation",
    body: "Priya invited you to Northwind Holdings.",
    at: "2026-11-03T16:05:00Z",
    actions: [
      {
        label: "Accept",
        variant: "default",
        does: {
          outcome: "You joined Northwind Holdings",
          tone: "success",
        },
      },
      {
        label: "Decline",
        variant: "outline",
        does: {
          outcome: "Declined",
          tone: "muted",
        },
      },
    ],
  },
  {
    id: "security",
    type: "security",
    variant: "destructive",
    title: "New Sign-In Detected",
    body: "New login from Mac OS, Chrome.",
    at: "2026-11-03T08:41:00Z",
  },
  {
    id: "system",
    type: "system",
    variant: "info",
    title: "Scheduled Maintenance",
    body: "Bank sync pauses on Nov 15, 2026 at 2:00 AM UTC.",
    at: "2026-10-28T09:00:00Z",
  },
]
