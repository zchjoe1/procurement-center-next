import { USER } from "@/components/app-shell/data"

/**
 * Margin's P&L demo data, in the shape ReUI data-grid-advanced-15 reads: a
 * line's budget, actuals, forecast and prior year by month, in $ thousands.
 * The figures are the Dashboard's, to the nearest thousand: net revenue and
 * its plan by month and the gross margin are the KPI row's
 * (features/dashboard/components/kpi/data.ts), and revenue by plan from June
 * is the revenue chart's (features/dashboard/components/revenue/data.tsx),
 * with November at its month-end forecast. data.test.ts holds both. The
 * costs under the gross margin are the demo's own.
 */

export const REPORT_YEAR = 2026

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const

/** September is the last closed month; the October close is under way. */
export const CLOSED_THROUGH = 8

export const isForecastMonth = (month: number) => month > CLOSED_THROUGH

export interface Quarter {
  id: "q1" | "q2" | "q3" | "q4"
  label: string
  months: [number, number, number]
}

export const QUARTERS: Quarter[] = [
  { id: "q1", label: "Q1", months: [0, 1, 2] },
  { id: "q2", label: "Q2", months: [3, 4, 5] },
  { id: "q3", label: "Q3", months: [6, 7, 8] },
  { id: "q4", label: "Q4", months: [9, 10, 11] },
]

export type SectionId = "revenue" | "cogs" | "fulfilment" | "marketing" | "opex"

/** Which way is good: up for revenue and margins, down for a cost. */
export type Better = "up" | "down"

/** What every variance reads against. */
export type CompareBase = "budget" | "prior"

export const COMPARE_LABEL: Record<CompareBase, string> = {
  budget: "Budget",
  prior: "Prior Year",
}

export const isCompareBase = (value: string): value is CompareBase =>
  value === "budget" || value === "prior"

export interface Section {
  id: SectionId
  label: string
  better: Better
  ownerId: string
  /** What the section covers, read in the line sheet. */
  scope: string
}

export const SECTIONS: Section[] = [
  {
    id: "revenue",
    label: "Net Revenue",
    better: "up",
    ownerId: "priya",
    scope: "Subscriptions and services across four channels",
  },
  {
    id: "cogs",
    label: "Cost of Sales",
    better: "down",
    ownerId: "elena",
    scope: "Hosting, support and the people who deliver services",
  },
  {
    id: "fulfilment",
    label: "Channel Fees",
    better: "down",
    ownerId: "hana",
    scope: "Commissions, marketplace fees, rebates and card fees",
  },
  {
    id: "marketing",
    label: "Marketing",
    better: "down",
    ownerId: "leo",
    scope: "Paid media, events and owned channels",
  },
  {
    id: "opex",
    label: "Operating Costs",
    better: "down",
    ownerId: "james",
    scope: "People, space, tools and depreciation",
  },
]

export const SECTION_BY_ID = new Map(SECTIONS.map((item) => [item.id, item]))

export const isSectionId = (value: string): value is SectionId =>
  SECTION_BY_ID.has(value as SectionId)

/** Margin rows: each follows a section and subtracts the costs above it. */
export type MarginId = "gross" | "contribution" | "operating"

export interface MarginRow {
  id: MarginId
  label: string
  /** The section the row closes. */
  after: SectionId
}

export const MARGIN_ROWS: MarginRow[] = [
  { id: "gross", label: "Gross Margin", after: "cogs" },
  { id: "contribution", label: "Contribution", after: "marketing" },
  { id: "operating", label: "Operating Profit", after: "opex" },
]

interface Owner {
  id: string
  name: string
  role: string
  initials: string
  avatar?: string
}

/**
 * Budget owners on Margin's team. The first is the shell's account; Anika,
 * James, Priya and Leo are the notification feed's finance team, under that
 * feed's portraits (components/app-shell/notifications-data.ts).
 */
export const OWNERS: Owner[] = [
  {
    id: "mira",
    name: USER.name,
    role: "Head of finance",
    initials: USER.initials,
    avatar: USER.avatar,
  },
  {
    id: "anika",
    name: "Anika Rao",
    role: "FP&A analyst",
    initials: "AR",
    avatar:
      "https://images.unsplash.com/photo-1485893086445-ed75865251e0?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "james",
    name: "James Whitaker",
    role: "Controller",
    initials: "JW",
    avatar:
      "https://images.unsplash.com/photo-1519699047748-de8e457a634e?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "priya",
    name: "Priya Shah",
    role: "Revenue operations lead",
    initials: "PS",
    avatar:
      "https://images.unsplash.com/photo-1584308972272-9e4e7685e80f?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "leo",
    name: "Leo Garza",
    role: "Head of growth",
    initials: "LG",
    avatar:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "elena",
    name: "Elena Cruz",
    role: "Head of services",
    initials: "EC",
    avatar:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "dev",
    name: "Dev Malik",
    role: "Platform lead",
    initials: "DM",
    // Given a face of his own on 2026-11-16 (the developer's request on
    // Transactions: portraits, not initials); nobody else in Margin wears it.
    avatar:
      "https://images.unsplash.com/photo-1544723795-3fb6469f5b39?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "hana",
    name: "Hana Sato",
    role: "Partnerships manager",
    initials: "HS",
    avatar:
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "tomas",
    name: "Tomas Lind",
    role: "Support lead",
    initials: "TL",
    // As Dev Malik's above, 2026-11-16; nobody else in Margin wears it.
    avatar:
      "https://images.unsplash.com/photo-1568602471122-7832951cc4c5?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "marco",
    name: "Marco Bianchi",
    role: "Performance marketer",
    initials: "MB",
    avatar:
      "https://images.unsplash.com/photo-1463453091185-61582044d556?w=96&h=96&dpr=2&q=80",
  },
  {
    id: "zoe",
    name: "Zoe Carter",
    role: "Events and content lead",
    initials: "ZC",
  },
]

export const OWNER_BY_ID = new Map(OWNERS.map((owner) => [owner.id, owner]))

export const isOwner = (value: string) => OWNER_BY_ID.has(value)

/** A comment that explains one month's variance on a line. */
export interface Note {
  id: string
  month: number
  authorId: string
  text: string
  /** When it was written, as an ISO date. */
  date: string
}

/** How sure a line's owner is of its open months. */
export type Confidence = "low" | "medium" | "high"

export const CONFIDENCE_LEVELS: Confidence[] = ["high", "medium", "low"]

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
}

export const isConfidence = (value: string): value is Confidence =>
  value === "low" || value === "medium" || value === "high"

export interface Line {
  id: string
  section: SectionId
  label: string
  ownerId: string
  /** Reduces its section: credits and refunds come off revenue. */
  contra: boolean
  /** Approved FY 2026 budget by month, $k, always positive. */
  budget: number[]
  /** Closed months' actuals, $k; null from October on. */
  actual: (number | null)[]
  /** The latest forecast for the open months, $k; null while closed. */
  forecast: (number | null)[]
  /** FY 2025 actuals by month, $k. */
  prior: number[]
  /** How sure the owner is of the forecast. */
  confidence: Confidence
  notes: Note[]
  /** Added in this session, not part of the approved plan. */
  custom: boolean
}

// ── Seeds ──

interface Seed {
  id: string
  section: SectionId
  label: string
  ownerId: string
  /** Approved FY 2026 budget by month, $k. */
  budget: number[]
  /** Actuals through September, then the latest forecast, $k. */
  outlook: number[]
  /** FY 2025 actuals by month, $k. */
  prior: number[]
  confidence: Confidence
  notes?: Omit<Note, "id">[]
}

// One row per month, January to December. The revenue lines are Margin's
// five plans in the Dashboard's order; October holds what the month booked
// while its close is under way, November the month-end forecast. Each month's
// cost of sales is net revenue less the KPI row's gross profit.
// prettier-ignore
const SEEDS: Seed[] = [
  {
    id: "growth-plan", section: "revenue", label: "Growth Plan", ownerId: "priya",
    budget:  [39, 41, 43, 46, 48, 49, 50, 50, 50, 47, 46, 47],
    outlook: [38, 40, 44, 48, 54, 57, 54, 55, 52, 48, 55, 50],
    prior:   [27, 28, 30, 32, 34, 36, 35, 35, 34, 33, 36, 38],
    confidence: "high",
    notes: [
      { month: 5, authorId: "priya", date: "2026-07-06", text: "The 1 July price change pulled annual renewals into June." },
    ],
  },
  {
    id: "starter-plan", section: "revenue", label: "Starter Plan", ownerId: "priya",
    budget:  [24, 25, 26, 28, 30, 30, 31, 31, 30, 29, 28, 29],
    outlook: [23, 23, 25, 26, 29, 30, 29, 28, 27, 24, 28, 26],
    prior:   [20, 20, 22, 23, 25, 26, 25, 26, 25, 24, 27, 28],
    confidence: "medium",
    notes: [
      { month: 3, authorId: "priya", date: "2026-05-06", text: "Starter accounts keep moving up to Growth; their revenue lands on that line." },
      { month: 7, authorId: "anika", date: "2026-09-08", text: "Marketplace trials converted at about half the planned rate in August." },
    ],
  },
  {
    id: "onboarding-pack", section: "revenue", label: "Onboarding Pack", ownerId: "elena",
    budget:  [13, 14, 15, 16, 17, 17, 17, 18, 17, 16, 16, 16],
    outlook: [13, 14, 15, 16, 19, 20, 19, 19, 18, 17, 22, 17],
    prior:   [ 9, 10, 10, 11, 12, 13, 12, 12, 12, 12, 13, 14],
    confidence: "low",
    notes: [
      { month: 4, authorId: "elena", date: "2026-06-04", text: "Reseller bundles added onboarding packs that were not in the plan." },
    ],
  },
  {
    id: "advisory-retainer", section: "revenue", label: "Advisory Retainer", ownerId: "elena",
    budget:  [16, 16, 17, 18, 19, 20, 20, 20, 20, 19, 18, 19],
    outlook: [17, 17, 18, 19, 20, 21, 20, 20, 19, 17, 22, 19],
    prior:   [12, 13, 13, 14, 16, 16, 16, 16, 16, 15, 17, 18],
    confidence: "medium",
  },
  {
    id: "scale-plan", section: "revenue", label: "Scale Plan", ownerId: "anika",
    budget:  [ 8,  8,  9, 10, 10, 10, 10, 10, 10, 10, 10,  9],
    outlook: [ 6,  7,  7,  8,  9, 10, 10, 10,  9,  8, 10,  9],
    prior:   [ 4,  4,  5,  5,  6,  6,  6,  6,  5,  6,  6,  6],
    confidence: "low",
    notes: [
      { month: 2, authorId: "anika", date: "2026-04-07", text: "Two Scale deals slipped past the quarter; procurement reviews ran long." },
    ],
  },
  {
    id: "cloud-hosting", section: "cogs", label: "Cloud Hosting", ownerId: "dev",
    budget:  [12, 12, 13, 14, 15, 15, 15, 15, 15, 15, 14, 14],
    outlook: [12, 12, 13, 14, 15, 13, 12, 12, 12, 11, 13, 12],
    prior:   [10, 10, 11, 11, 12, 13, 12, 12, 12, 12, 13, 13],
    confidence: "high",
    notes: [
      { month: 5, authorId: "dev", date: "2026-07-02", text: "Committed-use pricing started 1 June and cut compute by about a fifth." },
    ],
  },
  {
    id: "customer-support", section: "cogs", label: "Customer Support", ownerId: "tomas",
    budget:  [10, 11, 11, 12, 12, 13, 13, 13, 12, 11, 11, 11],
    outlook: [10, 10, 10, 11, 12, 13, 13, 13, 12, 12, 12, 11],
    prior:   [ 7,  8,  8,  9,  9,  9,  9,  9,  9,  9, 10, 10],
    confidence: "high",
  },
  {
    id: "services-delivery", section: "cogs", label: "Services Delivery", ownerId: "elena",
    budget:  [11, 11, 11, 12, 12, 12, 12, 12, 12, 11, 10, 10],
    outlook: [10, 10, 10, 10, 12, 13, 15, 14, 11, 11, 13, 10],
    prior:   [ 7,  7,  7,  8,  9,  9,  9,  9,  9,  8,  9,  9],
    confidence: "low",
    notes: [
      { month: 6, authorId: "elena", date: "2026-08-06", text: "Two contractors through August to clear the onboarding backlog." },
    ],
  },
  {
    id: "partner-commissions", section: "fulfilment", label: "Partner Commissions", ownerId: "hana",
    budget:  [ 4,  4,  4,  5,  5,  5,  5,  5,  5,  5,  5,  5],
    outlook: [ 4,  4,  4,  5,  5,  6,  5,  5,  5,  5,  6,  5],
    prior:   [ 3,  3,  3,  3,  4,  4,  4,  4,  4,  4,  4,  4],
    confidence: "medium",
  },
  {
    id: "marketplace-fees", section: "fulfilment", label: "Marketplace Fees", ownerId: "hana",
    budget:  [ 3,  3,  3,  4,  4,  4,  4,  4,  4,  4,  4,  4],
    outlook: [ 3,  3,  3,  3,  4,  4,  4,  4,  4,  3,  4,  4],
    prior:   [ 2,  2,  2,  3,  3,  3,  3,  3,  3,  3,  3,  3],
    confidence: "high",
  },
  {
    id: "reseller-rebates", section: "fulfilment", label: "Reseller Rebates", ownerId: "hana",
    budget:  [ 2,  2,  3,  3,  3,  3,  3,  3,  3,  3,  3,  3],
    outlook: [ 2,  3,  3,  3,  4,  5,  5,  5,  4,  3,  5,  4],
    prior:   [ 1,  1,  2,  2,  2,  2,  2,  2,  2,  2,  2,  2],
    confidence: "low",
    notes: [
      { month: 5, authorId: "hana", date: "2026-07-08", text: "The reseller passed its volume tier in June; every pack since carries the higher rebate." },
    ],
  },
  {
    id: "payment-fees", section: "fulfilment", label: "Payment Fees", ownerId: "james",
    budget:  [ 3,  3,  3,  3,  4,  4,  4,  4,  4,  4,  3,  3],
    outlook: [ 3,  3,  3,  3,  4,  4,  4,  4,  4,  3,  4,  4],
    prior:   [ 2,  2,  2,  2,  3,  3,  3,  3,  3,  3,  3,  3],
    confidence: "high",
  },
  {
    id: "paid-search", section: "marketing", label: "Paid Search", ownerId: "leo",
    budget:  [10, 10, 12, 13, 14, 14, 13, 13, 13, 12, 13, 12],
    outlook: [ 9,  9, 10, 11, 12, 12, 12, 12, 12, 11, 12, 11],
    prior:   [ 8,  8,  9, 10, 11, 11, 10, 10, 10,  9, 10, 10],
    confidence: "high",
    notes: [
      { month: 2, authorId: "leo", date: "2026-04-06", text: "Branded terms bring most sign-ups now, so generic bids were cut in March." },
    ],
  },
  {
    id: "paid-social", section: "marketing", label: "Paid Social", ownerId: "marco",
    budget:  [ 7,  7,  8,  9, 10, 10,  9,  9,  9,  8,  9,  8],
    outlook: [ 7,  7,  8,  9, 10, 11, 12, 12, 11,  9, 10,  9],
    prior:   [ 5,  5,  6,  6,  7,  7,  7,  7,  6,  6,  7,  6],
    confidence: "low",
    notes: [
      { month: 6, authorId: "marco", date: "2026-08-06", text: "Raised spend to fill Starter trials over the summer; the cost per trial went up." },
    ],
  },
  {
    id: "events", section: "marketing", label: "Events & Webinars", ownerId: "zoe",
    budget:  [ 0,  0,  6, 10, 12,  5,  0,  4,  6,  8, 16, 14],
    outlook: [ 0,  0,  5, 10, 16,  6,  0,  4,  8,  8, 18, 14],
    prior:   [ 0,  0,  4,  7,  8,  4,  0,  3,  4,  6, 11, 10],
    confidence: "medium",
    notes: [
      { month: 4, authorId: "zoe", date: "2026-06-04", text: "Added a booth at a finance operations conference; booked late at the full rate." },
    ],
  },
  {
    id: "content-email", section: "marketing", label: "Content & Email", ownerId: "zoe",
    budget:  [ 4,  4,  4,  4,  4,  4,  4,  4,  4,  4,  4,  4],
    outlook: [ 4,  4,  4,  4,  5,  4,  4,  4,  4,  4,  4,  4],
    prior:   [ 3,  3,  3,  3,  3,  3,  3,  3,  3,  3,  3,  3],
    confidence: "high",
  },
  {
    id: "payroll", section: "opex", label: "Payroll & Benefits", ownerId: "mira",
    budget:  [138, 138, 138, 138, 138, 138, 138, 138, 138, 146, 146, 146],
    outlook: [138, 138, 138, 138, 138, 138, 146, 146, 146, 146, 146, 146],
    prior:   [112, 112, 112, 112, 112, 112, 120, 120, 120, 120, 120, 120],
    confidence: "high",
    notes: [
      { month: 6, authorId: "mira", date: "2026-08-05", text: "Two account executives started in July, a quarter ahead of plan." },
    ],
  },
  {
    id: "rent", section: "opex", label: "Rent & Utilities", ownerId: "james",
    budget:  [11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11],
    outlook: [11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11],
    prior:   [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10],
    confidence: "high",
  },
  {
    id: "software", section: "opex", label: "Software & Tools", ownerId: "anika",
    budget:  [ 8,  8,  8,  8,  8,  8,  8,  8,  8,  8,  8,  8],
    outlook: [ 8,  8,  8,  9,  9,  9,  9,  9, 10, 10, 10, 10],
    prior:   [ 6,  6,  6,  6,  6,  6,  7,  7,  7,  7,  7,  7],
    confidence: "medium",
    notes: [
      { month: 8, authorId: "anika", date: "2026-10-06", text: "The data warehouse moved up a tier in September after it hit its usage cap." },
    ],
  },
  {
    id: "depreciation", section: "opex", label: "Depreciation", ownerId: "james",
    budget:  [ 5,  5,  5,  5,  5,  5,  5,  5,  5,  5,  5,  5],
    outlook: [ 5,  5,  5,  5,  5,  5,  5,  5,  5,  5,  5,  5],
    prior:   [ 4,  4,  4,  4,  4,  4,  4,  4,  4,  4,  4,  4],
    confidence: "high",
  },
]

function lineFromSeed(seed: Seed): Line {
  return {
    id: seed.id,
    section: seed.section,
    label: seed.label,
    ownerId: seed.ownerId,
    contra: false,
    budget: seed.budget,
    actual: seed.outlook.map((value, month) =>
      isForecastMonth(month) ? null : value
    ),
    forecast: seed.outlook.map((value, month) =>
      isForecastMonth(month) ? value : null
    ),
    prior: seed.prior,
    confidence: seed.confidence,
    notes: (seed.notes ?? []).map((note, noteIndex) => ({
      ...note,
      id: `${seed.id}-note-${noteIndex + 1}`,
    })),
    custom: false,
  }
}

export const LINES: Line[] = SEEDS.map(lineFromSeed)

export const DEFAULT_TOLERANCE = 5

export interface StatementInputs {
  lines: Line[]
  compare: CompareBase
  /** Variances inside this share of the base are not flagged, in percent. */
  tolerance: number
  /** Whether month cells carry their variance flags. */
  flags: boolean
}

export const DEFAULT_INPUTS: StatementInputs = {
  lines: LINES,
  compare: "budget",
  tolerance: DEFAULT_TOLERANCE,
  flags: true,
}

/** The demo person who writes notes made in this session. */
export const CURRENT_USER = "mira"

/** The demo's today, for notes written in this session. */
export const TODAY = "2026-11-04"
