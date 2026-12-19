import { type BadgeProps } from "@/components/reui/badge"

import { USER } from "@/components/app-shell/data"

/** The demo's today; spend and history stop here. */
export const TODAY = "2026-11-04"

export const PROJECT = {
  name: "Billing replatform",
  launch: "2027-03-09",
  /** The day the sponsor approved the budget. */
  approved: "2026-07-31",
}

// ── Workstreams ──

export const WORKSTREAM_IDS = [
  "discovery",
  "design",
  "build",
  "integrations",
  "migration",
  "launch",
] as const

export type WorkstreamId = (typeof WORKSTREAM_IDS)[number]

export const WORKSTREAMS: Record<WorkstreamId, { label: string }> = {
  discovery: { label: "Discovery" },
  design: { label: "Design" },
  build: { label: "Build" },
  integrations: { label: "Integrations" },
  migration: { label: "Data Migration" },
  launch: { label: "Launch" },
}

// ── Line status ──

export const LINE_STATUS_IDS = ["notStarted", "inProgress", "done"] as const

export type LineStatus = (typeof LINE_STATUS_IDS)[number]

export const LINE_STATUSES: Record<
  LineStatus,
  { label: string; badge: NonNullable<BadgeProps["variant"]> }
> = {
  notStarted: { label: "Not Started", badge: "outline" },
  inProgress: { label: "In Progress", badge: "info-light" },
  done: { label: "Done", badge: "success-light" },
}

// ── People ──

const portrait = (photo: string) =>
  `https://images.unsplash.com/photo-${photo}?w=96&h=96&dpr=2&q=80`

export type PersonId = "mira" | "leo" | "priya" | "anika" | "james" | "ines"

export interface Person {
  id: PersonId
  name: string
  role: string
  avatar?: string
}

/**
 * Margin's team, then the one freelancer. The first is the shell's account;
 * Leo, Priya, Anika and James are the notification feed's finance team, under
 * that feed's portraits (components/app-shell/notifications-data.ts).
 */
export const PEOPLE: Record<PersonId, Person> = {
  mira: {
    id: "mira",
    name: USER.name,
    role: "Head of finance",
    avatar: USER.avatar,
  },
  leo: {
    id: "leo",
    name: "Leo Garza",
    role: "Head of growth",
    avatar: portrait("1500648767791-00dcc994a43e"),
  },
  priya: {
    id: "priya",
    name: "Priya Shah",
    role: "Revenue operations lead",
    avatar: portrait("1584308972272-9e4e7685e80f"),
  },
  anika: {
    id: "anika",
    name: "Anika Rao",
    role: "FP&A analyst",
    avatar: portrait("1485893086445-ed75865251e0"),
  },
  james: {
    id: "james",
    name: "James Whitaker",
    role: "Controller",
    avatar: portrait("1519699047748-de8e457a634e"),
  },
  ines: {
    id: "ines",
    name: "Ines Laurent",
    role: "SEO consultant",
    avatar: portrait("1438761681033-6461ffad8d80"),
  },
}

/** The person every write in the demo is made by. */
export const CURRENT_USER: PersonId = "mira"

/** People who own in-house lines. */
export const IN_HOUSE_IDS: PersonId[] = ["priya", "anika", "james"]

// ── Vendors ──

export const VENDOR_IDS = [
  "kestrel",
  "tillhaven",
  "ledgerbridge",
  "findmark",
  "panelmint",
  "ablewell",
  "stresswave",
  "laurent",
  "inhouse",
] as const

export type VendorId = (typeof VENDOR_IDS)[number]

/** Each company's own glyph, drawn on its tile. */
export type MarkId =
  "sparkles" | "store" | "book" | "pin" | "file" | "leaf" | "zap"

interface Vendor {
  id: VendorId
  name: string
  /** What they do on the project, one phrase. */
  kind: string
  /** A company's tile glyph; a freelancer shows their face instead. */
  mark?: MarkId
  /** The freelancer behind a one-person vendor. */
  personId?: PersonId
}

export const VENDORS: Record<VendorId, Vendor> = {
  kestrel: {
    id: "kestrel",
    name: "Kestrel & Vale",
    kind: "Implementation agency",
    mark: "sparkles",
  },
  tillhaven: {
    id: "tillhaven",
    name: "Tillhaven",
    kind: "Billing platform",
    mark: "store",
  },
  ledgerbridge: {
    id: "ledgerbridge",
    name: "Ledgerbridge",
    kind: "ERP integrator",
    mark: "book",
  },
  findmark: {
    id: "findmark",
    name: "Findmark",
    kind: "Invoice search app",
    mark: "pin",
  },
  panelmint: {
    id: "panelmint",
    name: "Panelmint",
    kind: "User research",
    mark: "file",
  },
  ablewell: {
    id: "ablewell",
    name: "Ablewell",
    kind: "Accessibility audits",
    mark: "leaf",
  },
  stresswave: {
    id: "stresswave",
    name: "Stresswave Labs",
    kind: "Load testing",
    mark: "zap",
  },
  laurent: {
    id: "laurent",
    name: "Ines Laurent",
    kind: "Freelance SEO",
    personId: "ines",
  },
  inhouse: {
    id: "inhouse",
    name: "In-house",
    kind: "Margin team",
  },
}

// ── Lines ──

/** What a license is counted in. */
export type Unit = "mo" | "seats"

export const UNITS: Record<Unit, { short: string; label: string }> = {
  mo: { short: "mo", label: "Months" },
  seats: { short: "seats", label: "Seats" },
}

/** The plan a line's budget is built from. */
export interface Plan {
  hours: number
  rate: number
  qty: number
  unit: Unit
  price: number
  fixed: number
}

/** Hours, licenses and fixed fee: spent to date, or still to come. */
export interface Amounts {
  hours: number
  qty: number
  fixed: number
}

export interface Line {
  id: string
  name: string
  workstream: WorkstreamId
  vendorId: VendorId
  /** The person doing an in-house line. */
  ownerId: PersonId | null
  status: LineStatus
  start: string
  end: string
  plan: Plan
  /** Spent to date, billed at the plan's rate and price. */
  actual: Amounts
  /** Still to spend; zero once the line is done. */
  left: Amounts
}

const ZERO: Amounts = { hours: 0, qty: 0, fixed: 0 }

interface LineSeed {
  id: string
  name: string
  workstream: WorkstreamId
  vendorId: VendorId
  ownerId?: PersonId
  status: LineStatus
  start: string
  end: string
  plan: Partial<Plan>
  actual?: Partial<Amounts>
  left?: Partial<Amounts>
}

const LINE_SEEDS: LineSeed[] = [
  // Discovery: done in August.
  {
    id: "L-101",
    name: "Discovery workshops",
    workstream: "discovery",
    vendorId: "kestrel",
    status: "done",
    start: "2026-08-10",
    end: "2026-08-21",
    plan: { hours: 70, rate: 165 },
    actual: { hours: 70 },
  },
  {
    id: "L-102",
    name: "Integration audit",
    workstream: "discovery",
    vendorId: "ledgerbridge",
    status: "done",
    start: "2026-08-17",
    end: "2026-09-04",
    plan: { fixed: 6500 },
    actual: { fixed: 6500 },
  },
  {
    id: "L-103",
    name: "SEO baseline",
    workstream: "discovery",
    vendorId: "laurent",
    status: "done",
    start: "2026-08-24",
    end: "2026-09-04",
    plan: { hours: 30, rate: 110 },
    actual: { hours: 26 },
  },
  // Design: one line still open.
  {
    id: "L-104",
    name: "Wireframes",
    workstream: "design",
    vendorId: "kestrel",
    status: "done",
    start: "2026-09-07",
    end: "2026-10-02",
    plan: { hours: 120, rate: 150 },
    actual: { hours: 112 },
  },
  {
    id: "L-105",
    name: "Design system",
    workstream: "design",
    vendorId: "kestrel",
    status: "inProgress",
    start: "2026-09-21",
    end: "2026-11-13",
    plan: { hours: 96, rate: 150 },
    actual: { hours: 80 },
    left: { hours: 22 },
  },
  {
    id: "L-106",
    name: "Usability testing",
    workstream: "design",
    vendorId: "panelmint",
    status: "done",
    start: "2026-10-12",
    end: "2026-10-23",
    plan: { fixed: 7200 },
    actual: { fixed: 7200 },
  },
  // Build.
  {
    id: "L-107",
    name: "Portal theme build",
    workstream: "build",
    vendorId: "kestrel",
    status: "inProgress",
    start: "2026-10-05",
    end: "2027-01-29",
    plan: { hours: 420, rate: 165 },
    actual: { hours: 124 },
    left: { hours: 276 },
  },
  {
    id: "L-108",
    name: "Checkout flow",
    workstream: "build",
    vendorId: "kestrel",
    status: "inProgress",
    start: "2026-10-26",
    end: "2027-01-22",
    plan: { hours: 160, rate: 185 },
    actual: { hours: 28 },
    left: { hours: 132 },
  },
  {
    id: "L-109",
    name: "Platform license",
    workstream: "build",
    vendorId: "tillhaven",
    status: "inProgress",
    start: "2026-10-05",
    end: "2027-03-31",
    plan: { qty: 6, unit: "mo", price: 2300 },
    actual: { qty: 1 },
    left: { qty: 4 },
  },
  {
    id: "L-110",
    name: "Invoice search",
    workstream: "build",
    vendorId: "findmark",
    status: "inProgress",
    start: "2026-10-08",
    end: "2027-03-31",
    plan: { qty: 6, unit: "mo", price: 450, fixed: 1500 },
    actual: { qty: 1, fixed: 1500 },
    left: { qty: 5 },
  },
  {
    id: "L-111",
    name: "Accessibility audit",
    workstream: "build",
    vendorId: "ablewell",
    status: "notStarted",
    start: "2027-01-18",
    end: "2027-02-05",
    plan: { fixed: 8000 },
  },
  // Integrations.
  {
    id: "L-112",
    name: "ERP connector",
    workstream: "integrations",
    vendorId: "ledgerbridge",
    status: "inProgress",
    start: "2026-10-12",
    end: "2027-01-22",
    plan: { fixed: 24000 },
    actual: { fixed: 7200 },
    left: { fixed: 16800 },
  },
  {
    id: "L-113",
    name: "Entitlement sync",
    workstream: "integrations",
    vendorId: "ledgerbridge",
    status: "inProgress",
    start: "2026-10-26",
    end: "2026-12-25",
    plan: { hours: 80, rate: 140 },
    actual: { hours: 30 },
    left: { hours: 50 },
  },
  {
    id: "L-114",
    name: "Tax and dunning",
    workstream: "integrations",
    vendorId: "kestrel",
    status: "notStarted",
    start: "2026-11-23",
    end: "2026-12-11",
    plan: { hours: 40, rate: 165 },
  },
  // Data migration: where replatforms overrun, and the one workstream over.
  {
    id: "L-115",
    name: "Plan catalog",
    workstream: "migration",
    vendorId: "kestrel",
    status: "inProgress",
    start: "2026-10-19",
    end: "2026-12-18",
    plan: { hours: 120, rate: 150 },
    actual: { hours: 70 },
    left: { hours: 82 },
  },
  {
    id: "L-116",
    name: "Catalog clean-up",
    workstream: "migration",
    vendorId: "inhouse",
    ownerId: "priya",
    status: "inProgress",
    start: "2026-10-19",
    end: "2026-11-27",
    plan: { hours: 38, rate: 70 },
    actual: { hours: 30 },
    left: { hours: 18 },
  },
  {
    id: "L-117",
    name: "Order history",
    workstream: "migration",
    vendorId: "kestrel",
    status: "notStarted",
    start: "2026-12-14",
    end: "2027-02-05",
    plan: { hours: 64, rate: 150 },
  },
  {
    id: "L-118",
    name: "Redirect map",
    workstream: "migration",
    vendorId: "laurent",
    status: "notStarted",
    start: "2027-01-11",
    end: "2027-02-12",
    plan: { hours: 40, rate: 110 },
  },
  // Launch.
  {
    id: "L-119",
    name: "QA and regression",
    workstream: "launch",
    vendorId: "inhouse",
    ownerId: "anika",
    status: "notStarted",
    start: "2027-01-25",
    end: "2027-03-05",
    plan: { hours: 160, rate: 75 },
  },
  {
    id: "L-120",
    name: "Load testing",
    workstream: "launch",
    vendorId: "stresswave",
    status: "notStarted",
    start: "2027-02-15",
    end: "2027-02-26",
    plan: { fixed: 5500 },
  },
  {
    id: "L-121",
    name: "Staff training",
    workstream: "launch",
    vendorId: "inhouse",
    ownerId: "james",
    status: "notStarted",
    start: "2027-02-22",
    end: "2027-03-05",
    plan: { hours: 24, rate: 70 },
  },
  {
    id: "L-122",
    name: "Hypercare",
    workstream: "launch",
    vendorId: "kestrel",
    status: "notStarted",
    start: "2027-03-09",
    end: "2027-03-31",
    plan: { hours: 60, rate: 165 },
  },
]

const planOf = (plan: Partial<Plan>): Plan => ({
  hours: 0,
  rate: 0,
  qty: 0,
  unit: "mo",
  price: 0,
  fixed: 0,
  ...plan,
})

/** A line not started still has its whole plan left to spend. */
function lineOf(seed: LineSeed): Line {
  const plan = planOf(seed.plan)
  const actual = { ...ZERO, ...seed.actual }
  const left =
    seed.status === "notStarted"
      ? { hours: plan.hours, qty: plan.qty, fixed: plan.fixed }
      : { ...ZERO, ...seed.left }
  return {
    id: seed.id,
    name: seed.name,
    workstream: seed.workstream,
    vendorId: seed.vendorId,
    ownerId: seed.ownerId ?? null,
    status: seed.status,
    start: seed.start,
    end: seed.end,
    plan,
    actual,
    left,
  }
}

export const LINES: Line[] = LINE_SEEDS.map(lineOf)

/** Contingency left after the August cover for the discovery workshops. */
export const RESERVE = 28610

// ── History ──

export type ChangeKind =
  "added" | "edited" | "forecast" | "cover" | "release" | "held"

export const CHANGE_KINDS: Record<ChangeKind, { label: string }> = {
  added: { label: "Added" },
  edited: { label: "Edited" },
  forecast: { label: "Forecast" },
  cover: { label: "Covered" },
  release: { label: "Released" },
  held: { label: "Held to plan" },
}

export interface Change {
  id: string
  lineId: string
  kind: ChangeKind
  day: string
  by: PersonId
  /** Why, in the words of whoever made it. */
  note: string
  /** The figures that moved, when any: "$69,300 to $74,580". */
  detail?: string
}

const CHANGE_SEEDS: Omit<Change, "id">[] = [
  {
    lineId: "L-101",
    kind: "cover",
    day: "2026-08-21",
    by: "mira",
    note: "The workshops ran an extra half day, so I covered it from contingency.",
    detail: "$990 from contingency for +6 h",
  },
  {
    lineId: "L-109",
    kind: "forecast",
    day: "2026-10-09",
    by: "mira",
    note: "Tillhaven waived March as a launch credit, so we pay for five months.",
    detail: "$13,800 to $11,500",
  },
  {
    lineId: "L-105",
    kind: "forecast",
    day: "2026-10-28",
    by: "mira",
    note: "Dark theme tokens joined the scope late and need more design time.",
    detail: "$14,400 to $15,300",
  },
  {
    lineId: "L-107",
    kind: "forecast",
    day: "2026-10-30",
    by: "mira",
    note: "The plan pages reuse the pricing table, so the build needs fewer hours.",
    detail: "$69,300 to $66,000",
  },
  {
    lineId: "L-115",
    kind: "forecast",
    day: "2026-11-02",
    by: "mira",
    note: "The old catalog is full of duplicate SKUs, and each needs a check.",
    detail: "$18,000 to $22,800",
  },
  {
    lineId: "L-116",
    kind: "forecast",
    day: "2026-11-03",
    by: "priya",
    note: "The price lists have to be rebuilt by hand, one plan at a time.",
    detail: "$2,660 to $3,360",
  },
]

/** Every line was added at approval; later changes follow in date order. */
export const CHANGES: Change[] = [
  ...LINES.map((line) => ({
    lineId: line.id,
    kind: "added" as const,
    day: PROJECT.approved,
    by: "mira" as const,
    note: "At budget approval",
  })),
  ...CHANGE_SEEDS,
].map((change, index) => ({ ...change, id: `chg_${index + 1}` }))
