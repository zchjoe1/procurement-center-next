import type { BadgeProps } from "@/components/reui/badge"

/**
 * Margin's Dashboard demo data, from ReUI dashboard-7.
 * The records model a fictional software company's month: its invoices and
 * the catalog they are made from, ready for consumer replacement. The KPI
 * row's monthly figures are in kpi/data.ts, the revenue chart's yearly ones
 * in revenue/data.tsx, the margin summary's lines in summary/data.ts.
 */

export type OrderStatus = "Paid" | "Pending" | "Overdue" | "Review"

// Types
export interface OrderRecord {
  id: string
  customer: string
  initials: string
  image: string
  product: string
  sku: string
  channel: string
  quantity: number
  date: string
  amount: number
  stage: string
  progress: number
  status: OrderStatus
}

// The invoice queue, newest first. November's sixteen are every invoice of
// the month to date: they add up to the KPI row's month, $128,420, and by
// plan and channel to the margin summary's lines (summary/data.ts), which
// tests hold. Ids skip because quotes and credit notes share the numbering.
// `date` is an ISO day, formatted in the view.
export const ORDERS: OrderRecord[] = [
  {
    id: "INV-8140",
    customer: "Priya Nair",
    initials: "PN",
    image:
      "https://images.unsplash.com/photo-1544725176-7c40e5a71c5e?w=96&h=96&dpr=2&q=80",
    product: "Growth Plan",
    sku: "GROWTH-ANN",
    channel: "Direct",
    quantity: 12,
    date: "2026-11-04",
    amount: 19560,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
  {
    id: "INV-8131",
    customer: "Ava Morgan",
    initials: "AM",
    // Not the block's first photo: that one is the shell's own account, Mira Stone.
    image:
      "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=96&h=96&dpr=2&q=80",
    product: "Growth Plan",
    sku: "GROWTH-ANN",
    channel: "Direct",
    quantity: 5,
    date: "2026-11-04",
    amount: 8150,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
  {
    id: "INV-8126",
    customer: "Lucas Silva",
    initials: "LS",
    image:
      "https://images.unsplash.com/photo-1527980965255-d3b416303d12?w=96&h=96&dpr=2&q=80",
    product: "Starter Plan",
    sku: "START-MO",
    channel: "Marketplace",
    quantity: 44,
    date: "2026-11-04",
    amount: 12760,
    stage: "Partially Paid",
    progress: 50,
    status: "Pending",
  },
  {
    id: "INV-8117",
    customer: "Leo Grant",
    initials: "LG",
    image:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&dpr=2&q=80",
    product: "Advisory Retainer",
    sku: "SVC-RETAIN",
    channel: "Partner",
    quantity: 4,
    date: "2026-11-04",
    amount: 5360,
    stage: "Partially Paid",
    progress: 62,
    status: "Pending",
  },
  {
    id: "INV-8109",
    customer: "Mia Laurent",
    initials: "ML",
    image:
      "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=96&h=96&dpr=2&q=80",
    product: "Advisory Retainer",
    sku: "SVC-RETAIN",
    channel: "Partner",
    quantity: 5,
    date: "2026-11-04",
    amount: 6700,
    stage: "Clearing",
    progress: 84,
    status: "Paid",
  },
  {
    id: "INV-8097",
    customer: "Omar Haddad",
    initials: "OH",
    image:
      "https://images.unsplash.com/photo-1531427186611-ecfd6d936c79?w=96&h=96&dpr=2&q=80",
    product: "Advisory Retainer",
    sku: "SVC-RETAIN",
    channel: "Direct",
    quantity: 3,
    date: "2026-11-03",
    amount: 4020,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
  {
    id: "INV-8088",
    customer: "Nora Vale",
    initials: "NV",
    image:
      "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=96&h=96&dpr=2&q=80",
    product: "Scale Plan",
    sku: "SCALE-ANN",
    channel: "Marketplace",
    quantity: 3,
    date: "2026-11-03",
    amount: 9570,
    stage: "Disputed",
    progress: 28,
    status: "Review",
  },
  {
    id: "INV-8079",
    customer: "Isla Bennett",
    initials: "IB",
    image:
      "https://images.unsplash.com/photo-1607746882042-944635dfe10e?w=96&h=96&dpr=2&q=80",
    product: "Onboarding Pack",
    sku: "SVC-ONBRD",
    channel: "Reseller",
    quantity: 9,
    date: "2026-11-03",
    amount: 10710,
    stage: "Past Due",
    progress: 30,
    status: "Overdue",
  },
  {
    id: "INV-8070",
    customer: "Theo Park",
    initials: "TP",
    image:
      "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=96&h=96&dpr=2&q=80",
    product: "Starter Plan",
    sku: "START-MO",
    channel: "Direct",
    quantity: 20,
    date: "2026-11-03",
    amount: 5800,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
  {
    id: "INV-8061",
    customer: "Noah Fischer",
    initials: "NF",
    image:
      "https://images.unsplash.com/photo-1560250097-0b93528c311a?w=96&h=96&dpr=2&q=80",
    product: "Growth Plan",
    sku: "GROWTH-ANN",
    channel: "Partner",
    quantity: 3,
    date: "2026-11-02",
    amount: 4890,
    stage: "Payment Plan",
    progress: 45,
    status: "Pending",
  },
  {
    id: "INV-8054",
    customer: "Sana Qureshi",
    initials: "SQ",
    image:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=96&h=96&dpr=2&q=80",
    product: "Onboarding Pack",
    sku: "SVC-ONBRD",
    channel: "Reseller",
    quantity: 4,
    date: "2026-11-02",
    amount: 4760,
    stage: "Past Due",
    progress: 35,
    status: "Overdue",
  },
  {
    id: "INV-8042",
    customer: "Ruby Hall",
    initials: "RH",
    image:
      "https://images.unsplash.com/photo-1554151228-14d9def656e4?w=96&h=96&dpr=2&q=80",
    product: "Starter Plan",
    sku: "START-MO",
    channel: "Direct",
    quantity: 30,
    date: "2026-11-02",
    amount: 8700,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
  {
    id: "INV-8033",
    customer: "Alex Johnson",
    initials: "AJ",
    image:
      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=96&h=96&dpr=2&q=80",
    product: "Growth Plan",
    sku: "GROWTH-ANN",
    channel: "Partner",
    quantity: 9,
    date: "2026-11-02",
    amount: 14670,
    stage: "Clearing",
    progress: 84,
    status: "Paid",
  },
  {
    id: "INV-8024",
    customer: "Ethan Cole",
    initials: "EC",
    image:
      "https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=96&h=96&dpr=2&q=80",
    product: "Onboarding Pack",
    sku: "SVC-ONBRD",
    channel: "Marketplace",
    quantity: 3,
    date: "2026-11-01",
    amount: 3570,
    stage: "Disputed",
    progress: 22,
    status: "Review",
  },
  {
    id: "INV-8011",
    customer: "Zara Mensah",
    initials: "ZM",
    image:
      "https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=96&h=96&dpr=2&q=80",
    product: "Advisory Retainer",
    sku: "SVC-RETAIN",
    channel: "Partner",
    quantity: 2,
    date: "2026-11-01",
    amount: 2680,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
  {
    id: "INV-8003",
    customer: "Victor Hale",
    initials: "VH",
    image:
      "https://images.unsplash.com/photo-1552058544-f2b08422138a?w=96&h=96&dpr=2&q=80",
    product: "Growth Plan",
    sku: "GROWTH-ANN",
    channel: "Direct",
    quantity: 4,
    date: "2026-11-01",
    amount: 6520,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
  {
    id: "INV-7994",
    customer: "Elena Ruiz",
    initials: "ER",
    image:
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=96&h=96&dpr=2&q=80",
    product: "Advisory Retainer",
    sku: "SVC-RETAIN",
    channel: "Direct",
    quantity: 1,
    date: "2026-10-31",
    amount: 1340,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
  {
    id: "INV-7987",
    customer: "Freya Lund",
    initials: "FL",
    image:
      "https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=96&h=96&dpr=2&q=80",
    product: "Starter Plan",
    sku: "START-MO",
    channel: "Direct",
    quantity: 4,
    date: "2026-10-31",
    amount: 1160,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
  {
    id: "INV-7981",
    customer: "Marcus Reed",
    initials: "MR",
    image:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=96&h=96&dpr=2&q=80",
    product: "Scale Plan",
    sku: "SCALE-ANN",
    channel: "Marketplace",
    quantity: 2,
    date: "2026-10-31",
    amount: 6380,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
  {
    id: "INV-7960",
    customer: "Jonah Price",
    initials: "JP",
    image:
      "https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=96&h=96&dpr=2&q=80",
    product: "Onboarding Pack",
    sku: "SVC-ONBRD",
    channel: "Partner",
    quantity: 1,
    date: "2026-10-30",
    amount: 1190,
    stage: "Payment Plan",
    progress: 40,
    status: "Pending",
  },
  {
    id: "INV-7952",
    customer: "Hana Sato",
    initials: "HS",
    image:
      "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=96&h=96&dpr=2&q=80",
    product: "Onboarding Pack",
    sku: "SVC-ONBRD",
    channel: "Reseller",
    quantity: 1,
    date: "2026-10-30",
    amount: 1190,
    stage: "In Collections",
    progress: 20,
    status: "Overdue",
  },
  {
    id: "INV-7918",
    customer: "Owen Brooks",
    initials: "OB",
    image:
      "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=96&h=96&dpr=2&q=80",
    product: "Starter Plan",
    sku: "START-MO",
    channel: "Partner",
    quantity: 10,
    date: "2026-10-29",
    amount: 2900,
    stage: "Payment Plan",
    progress: 40,
    status: "Pending",
  },
  {
    id: "INV-7664",
    customer: "Clara Diaz",
    initials: "CD",
    image:
      "https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=96&h=96&dpr=2&q=80",
    product: "Growth Plan",
    sku: "GROWTH-ANN",
    channel: "Direct",
    quantity: 2,
    date: "2026-10-22",
    amount: 3260,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
  {
    id: "INV-6758",
    customer: "Felix Moreau",
    initials: "FM",
    image:
      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=96&h=96&dpr=2&q=80",
    product: "Advisory Retainer",
    sku: "SVC-RETAIN",
    channel: "Partner",
    quantity: 3,
    date: "2026-09-26",
    amount: 4020,
    stage: "Collected",
    progress: 100,
    status: "Paid",
  },
]

// Badge Maps
export const STATUS_BADGES: Record<OrderStatus, BadgeProps["variant"]> = {
  Paid: "success-light",
  Pending: "warning-light",
  Overdue: "destructive-light",
  Review: "info-light",
}

// Status dot/bar color, shared by the avatar ring, collection bar, and badge.
export const STATUS_DOT: Record<OrderStatus, string> = {
  Paid: "bg-success",
  Pending: "bg-warning",
  Overdue: "bg-destructive",
  Review: "bg-info",
}

// Invoice Catalog: what the New and Edit invoice forms offer.
export const CHANNELS = ["Direct", "Partner", "Marketplace", "Reseller"]

export interface PlanOption {
  product: string
  sku: string
  unitPrice: number
}

/** Each plan at its list price; an invoice's amount is quantity x unit price. */
export const PLANS: PlanOption[] = [
  { product: "Starter Plan", sku: "START-MO", unitPrice: 290 },
  { product: "Growth Plan", sku: "GROWTH-ANN", unitPrice: 1630 },
  { product: "Scale Plan", sku: "SCALE-ANN", unitPrice: 3190 },
  { product: "Onboarding Pack", sku: "SVC-ONBRD", unitPrice: 1190 },
  { product: "Advisory Retainer", sku: "SVC-RETAIN", unitPrice: 1340 },
]

export const ORDER_STATUSES: OrderStatus[] = [
  "Pending",
  "Paid",
  "Overdue",
  "Review",
]

/** The collection stages each status allows; a status change picks the first. */
export const STAGES_BY_STATUS: Record<OrderStatus, string[]> = {
  Pending: ["Awaiting Payment", "Partially Paid", "Payment Plan"],
  Paid: ["Collected", "Clearing"],
  Overdue: ["Past Due", "In Collections"],
  Review: ["Disputed"],
}
