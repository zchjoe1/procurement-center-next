import { type BadgeProps } from "@/components/reui/badge"
import { type ChartConfig } from "@/components/ui/chart"
import { USER } from "@/components/app-shell/data"
import {
  type Actor,
  type ActorId,
  type AuthMethod,
  type Category,
  type Cluster,
  type Environment,
  type Outcome,
  type PersonId,
  type ResourceType,
  type ReviewState,
  type Source,
  type TimeRange,
} from "./data-types"

export type CurrencyCode = "USD" | "EUR" | "GBP" | "CAD"

export const CURRENCIES: Record<
  CurrencyCode,
  { label: string; symbol: string; flag: string; usdRate: number }
> = {
  USD: { label: "US dollar", symbol: "$", flag: "us", usdRate: 1 },
  EUR: { label: "Euro", symbol: "€", flag: "eu", usdRate: 1.08 },
  GBP: { label: "Pound sterling", symbol: "£", flag: "gb", usdRate: 1.27 },
  CAD: { label: "Canadian dollar", symbol: "CA$", flag: "ca", usdRate: 0.73 },
}

/** Margin's demo clock: the same Nov 04, 2026 the Dashboard and Receivables
 *  read as today, early in the October close. */
export const REFERENCE_DATE = "2026-11-04T14:20:00Z"

/** The signed-in reviewer: every "Mark reviewed" is stamped with this person. */
export const CURRENT_REVIEWER: PersonId = "mira"

/** Copy link target; `.example` is a reserved TLD, so it never resolves. */
export const AUDIT_LINK_BASE = "https://app.margin.example/ledger/transactions"
/** Each entity keeps its books in one currency and charges its own cost
 *  centers; DE GmbH has none yet. */
export const ENTITY_BOOKS: Record<
  Environment,
  { currency: CurrencyCode; clusters: Cluster[] }
> = {
  us: { currency: "USD", clusters: ["US-OPS", "US-GTM"] },
  uk: { currency: "GBP", clusters: ["UK-OPS"] },
  de: { currency: "EUR", clusters: [] },
}

/** A journal over this, in US dollars, waits for the Controller's sign-off:
 *  it is held, Blocked, and goes to the review queue. Controls signs off at
 *  the same $25,000. */
export const JOURNAL_SIGN_OFF_USD = 25_000
export const JOURNAL_SIGN_OFF_REASON =
  "Journals over $25,000 need sign-off from the Controller."
// ── Actors ──

const portrait = (id: string) =>
  `https://images.unsplash.com/photo-${id}?w=96&h=96&dpr=2&q=80`

/** Margin's team under the names, roles and portraits the P&L gives them;
 *  Mira Stone is the shell's signed-in account, and Anika, Mira and Tomas own
 *  the customers, as on Receivables. Nobody here wears a face the Dashboard
 *  gives one of its buyers, so Leo Garza, Elena Cruz and Hana Sato sit out.
 *  Every person wears a portrait (2026-11-16, the developer's request): Tomas
 *  Lind and Dev Malik, who had none, wear the ones the P&L gave them that
 *  day, which nobody else in Margin wears. */
export const ACTORS: Record<ActorId, Actor> = {
  mira: {
    id: "mira",
    kind: "human",
    name: USER.name,
    role: "Head of finance",
    team: "Finance",
    avatar: USER.avatar,
    initials: USER.initials,
    ip: "203.0.113.66",
  },
  james: {
    id: "james",
    kind: "human",
    name: "James Whitaker",
    role: "Controller",
    team: "Finance",
    avatar: portrait("1519699047748-de8e457a634e"),
    initials: "JW",
    ip: "203.0.113.24",
  },
  anika: {
    id: "anika",
    kind: "human",
    name: "Anika Rao",
    role: "FP&A analyst",
    team: "Finance",
    avatar: portrait("1485893086445-ed75865251e0"),
    initials: "AR",
    ip: "203.0.113.40",
  },
  priya: {
    id: "priya",
    kind: "human",
    name: "Priya Shah",
    role: "Revenue operations lead",
    team: "Revenue",
    avatar: portrait("1584308972272-9e4e7685e80f"),
    initials: "PS",
    ip: "203.0.113.91",
  },
  tomas: {
    id: "tomas",
    kind: "human",
    name: "Tomas Lind",
    role: "Support lead",
    team: "Support",
    avatar: portrait("1568602471122-7832951cc4c5"),
    initials: "TL",
    ip: "203.0.113.18",
  },
  marco: {
    id: "marco",
    kind: "human",
    name: "Marco Bianchi",
    role: "Performance marketer",
    team: "Growth",
    avatar: portrait("1463453091185-61582044d556"),
    initials: "MB",
    ip: "203.0.113.52",
  },
  dev: {
    id: "dev",
    kind: "human",
    name: "Dev Malik",
    role: "Platform lead",
    team: "Platform",
    avatar: portrait("1544723795-3fb6469f5b39"),
    initials: "DM",
    ip: "203.0.113.76",
  },
  n8n: {
    id: "n8n",
    kind: "service",
    name: "n8n",
    role: "Service account",
    team: "Finance",
    ip: "198.51.100.8",
  },
  supplier: {
    id: "supplier",
    kind: "service",
    name: "供应商档案",
    role: "Service account",
    team: "Platform",
    ip: "—",
  },
  paypal: {
    id: "paypal",
    kind: "service",
    name: "PayPal",
    role: "Service account",
    team: "Finance",
    ip: "198.51.100.14",
  },
  stripe: {
    id: "stripe",
    kind: "service",
    name: "Stripe",
    role: "Service account",
    team: "Revenue",
    ip: "198.51.100.42",
  },
}

/** Menu order: people by role weight, then the three service accounts. */
export const ACTOR_ORDER: ActorId[] = [
  "mira",
  "james",
  "anika",
  "priya",
  "tomas",
  "marco",
  "dev",
  "n8n",
  "paypal",
  "stripe",
]
// ── Labels and badge maps ──

export const OUTCOME_CONFIG: Record<
  Outcome,
  { label: string; variant: BadgeProps["variant"] }
> = {
  success: { label: "Posted", variant: "success-light" },
  denied: { label: "Blocked", variant: "warning-light" },
  failed: { label: "Failed", variant: "destructive-light" },
}

export const REVIEW_CONFIG: Record<
  ReviewState,
  { label: string; variant: BadgeProps["variant"] | null }
> = {
  needs_review: { label: "Needs review", variant: "info-light" },
  reviewed: { label: "Reviewed", variant: "success-light" },
  // Muted plain text: a badge on every routine entry would be noise.
  not_required: { label: "Not required", variant: null },
}

/** The volume chart's key: each dot is the full colour its bars hatch. */
export const OUTCOME_DOT: Record<Outcome, string> = {
  success: "bg-success",
  denied: "bg-warning",
  failed: "bg-destructive",
}

export const ENV_LABEL: Record<Environment, string> = {
  us: "US Inc",
  uk: "UK Ltd",
  de: "DE GmbH",
}

export const CATEGORY_LABEL: Record<Category, string> = {
  invoice: "Invoice",
  payment: "Payment",
  journal: "Journal",
  banking: "Banking",
  access: "Access",
}

export const RESOURCE_TYPE_LABEL: Record<ResourceType, string> = {
  invoice: "Invoice",
  run: "Payment run",
  gl: "GL account",
  account: "Bank account",
  period: "Period",
  credential: "Credential",
  role: "Role",
  card: "Card",
  rule: "Rule",
  schedule: "Recurring entry",
}

export const SOURCE_LABEL: Record<Source, string> = {
  web: "Web app",
  mobile: "Mobile app",
  import: "CSV import",
  api: "API",
  stripe: "Stripe",
}

export const AUTH_LABEL: Record<AuthMethod, string> = {
  sso_mfa: "SSO with passkey",
  sso_device: "SSO with biometrics",
  oidc: "OAuth connected app",
  service_key: "Service account key",
}

export const VOLUME_CHART_CONFIG = {
  success: { label: "Posted", color: "var(--success)" },
  denied: { label: "Blocked", color: "var(--warning)" },
  failed: { label: "Failed", color: "var(--destructive)" },
} satisfies ChartConfig

export const TIME_RANGES: Record<
  TimeRange,
  { label: string; minutes: number; bucketMinutes: number; bucketLabel: string }
> = {
  "1h": {
    label: "Last hour",
    minutes: 60,
    bucketMinutes: 5,
    bucketLabel: "5-minute buckets",
  },
  "24h": {
    label: "Last 24 hours",
    minutes: 1440,
    bucketMinutes: 60,
    bucketLabel: "Hourly buckets",
  },
  "7d": {
    label: "Last 7 days",
    minutes: 10080,
    bucketMinutes: 360,
    bucketLabel: "6-hour buckets",
  },
  "30d": {
    label: "Last 30 days",
    minutes: 43200,
    bucketMinutes: 1440,
    bucketLabel: "Daily buckets",
  },
}

export const TIME_RANGE_ORDER: TimeRange[] = ["1h", "24h", "7d", "30d"]
