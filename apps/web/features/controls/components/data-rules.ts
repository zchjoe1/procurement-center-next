import { type ComponentProps } from "react"
import { type Badge } from "@/components/reui/badge"
import {
  createFilterGroup,
  createFilterQuery,
  createFilterRule,
} from "@/components/reui/filters/filters-query"
import { type FilterQuery } from "@/components/reui/filters/filters-types"

import { type PersonId } from "./data-people"
import { DAY, HOLD_OVER, HOUR, MINUTE, REFERENCE_MS } from "./data-world"

type BadgeVariant = ComponentProps<typeof Badge>["variant"]

// ── Actions and verdicts ──

export type RuleAction = "block" | "challenge" | "allow" | "log"

export const ACTION_ORDER: RuleAction[] = ["block", "challenge", "allow", "log"]

export const ACTION_CONFIG: Record<
  RuleAction,
  {
    label: string
    description: string
    variant: BadgeVariant
    /** Title rows take the outline family, never a content chip's variant. */
    heading: BadgeVariant
  }
> = {
  block: {
    label: "Block",
    description: "Refuse the action with a 403",
    variant: "destructive-light",
    heading: "destructive-outline",
  },
  challenge: {
    label: "Hold",
    description: "Keep the action until approved",
    variant: "warning-light",
    heading: "warning-outline",
  },
  allow: {
    label: "Allow",
    description: "Skip every later rule and safeguard",
    variant: "success-light",
    heading: "success-outline",
  },
  log: {
    label: "Log",
    description: "Record the match and keep evaluating",
    variant: "info-light",
    heading: "info-outline",
  },
}

export const isRuleAction = (value: unknown): value is RuleAction =>
  ACTION_ORDER.some((action) => action === value)

/** What happened to an action. `passed` met nothing and is never logged.
 *  `challenged` is held for approval. */
export type Verdict = "blocked" | "challenged" | "allowed" | "logged" | "passed"
export type LoggedVerdict = Exclude<Verdict, "passed">

export const VERDICT_ORDER: LoggedVerdict[] = [
  "blocked",
  "challenged",
  "allowed",
  "logged",
]

export const VERDICT_CONFIG: Record<
  Verdict,
  { label: string; variant: BadgeVariant; heading: BadgeVariant }
> = {
  blocked: {
    label: "Blocked",
    variant: "destructive-light",
    heading: "destructive-outline",
  },
  challenged: {
    label: "Held",
    variant: "warning-light",
    heading: "warning-outline",
  },
  allowed: {
    label: "Allowed",
    variant: "success-light",
    heading: "success-outline",
  },
  logged: { label: "Logged", variant: "info-light", heading: "info-outline" },
  passed: { label: "Passed", variant: "outline", heading: "outline" },
}

// ── Rules ──

export type Rule = {
  id: string
  name: string
  description: string
  action: RuleAction
  query: FilterQuery
  enabled: boolean
  hits24h: number
  lastHitAt: number | null
  createdBy: PersonId
  updatedBy: PersonId
  updatedAt: number
  expiresAt: number | null
}

/** What the rule sheet edits; position and history are not part of it. */
export type RuleDraft = Pick<
  Rule,
  "name" | "description" | "action" | "query" | "enabled" | "expiresAt"
>

export type ExpiryOption = "never" | "1h" | "24h" | "7d"

export const EXPIRY_OPTIONS: {
  value: ExpiryOption
  label: string
  ms: number | null
}[] = [
  { value: "never", label: "Never", ms: null },
  { value: "1h", label: "In 1 hour", ms: HOUR },
  { value: "24h", label: "In 24 hours", ms: DAY },
  { value: "7d", label: "In 7 days", ms: 7 * DAY },
]

export type RulePlacement = "top" | "bottom"

export const PLACEMENT_OPTIONS: { value: RulePlacement; label: string }[] = [
  { value: "top", label: "Top of the list" },
  { value: "bottom", label: "Bottom of the list" },
]

/** Rule conditions read like the reui Filters schema in rule-fields.tsx. */
const when = (id: string, path: string, operator: string, value: unknown) =>
  createFilterRule({ id, path: [path], operator, value })

export const SEED_RULES: Rule[] = [
  {
    id: "CTL-1001",
    name: "Allow bank feed sync",
    description: "Feed polling skips later checks",
    action: "allow",
    query: createFilterQuery([
      when("ctl1001-a", "path", "is", "bank_feed.sync"),
      when("ctl1001-b", "userAgent", "starts_with", "Margin-Sync"),
    ]),
    enabled: true,
    hits24h: 4320,
    lastHitAt: REFERENCE_MS - 4_000,
    createdBy: "dev",
    updatedBy: "dev",
    updatedAt: REFERENCE_MS - 41 * DAY,
    expiresAt: null,
  },
  {
    id: "CTL-1002",
    name: "Allow Stripe settlement",
    description: "Payouts from Stripe's own range",
    action: "allow",
    query: createFilterQuery([
      when("ctl1002-a", "ip", "in_range", "198.51.100.40/29"),
      when("ctl1002-b", "service", "is_any_of", ["US Inc"]),
    ]),
    enabled: true,
    // A check on the open payout every five minutes.
    hits24h: 288,
    lastHitAt: REFERENCE_MS - 38_000,
    createdBy: "priya",
    updatedBy: "priya",
    updatedAt: REFERENCE_MS - 19 * DAY,
    expiresAt: null,
  },
  {
    id: "CTL-1003",
    name: "Block embargoed regions",
    description: "No session from an embargoed country",
    action: "block",
    query: createFilterQuery([
      when("ctl1003-a", "country", "is_any_of", ["KP", "IR", "CU", "SY"]),
    ]),
    enabled: true,
    hits24h: 361,
    lastHitAt: REFERENCE_MS - 6 * MINUTE,
    createdBy: "mira",
    updatedBy: "mira",
    updatedAt: REFERENCE_MS - 88 * DAY,
    expiresAt: null,
  },
  {
    id: "CTL-1004",
    name: "Block bulk pulls",
    description: "Whole ledger exports and scrapers",
    action: "block",
    query: createFilterQuery(
      [
        when("ctl1004-a", "path", "starts_with", "export.all"),
        when("ctl1004-b", "path", "contains", "bulk_"),
        when("ctl1004-c", "userAgent", "contains", "scrapy"),
        when("ctl1004-d", "userAgent", "contains", "curl"),
      ],
      "or"
    ),
    enabled: true,
    hits24h: 388,
    lastHitAt: REFERENCE_MS - 9_000,
    createdBy: "dev",
    updatedBy: "mira",
    updatedAt: REFERENCE_MS - 6 * DAY,
    expiresAt: null,
  },
  {
    id: "CTL-1005",
    name: "Block sanctioned payees",
    description: "Managed lists, refreshed hourly",
    action: "block",
    query: createFilterQuery([
      when("ctl1005-a", "list", "is_any_of", ["sanctions"]),
    ]),
    enabled: true,
    hits24h: 9,
    lastHitAt: REFERENCE_MS - 2 * MINUTE,
    createdBy: "mira",
    updatedBy: "mira",
    updatedAt: REFERENCE_MS - 30 * DAY,
    expiresAt: null,
  },
  {
    id: "CTL-1006",
    name: "Block reported accounts",
    description: "A reported account is never paid",
    action: "block",
    query: createFilterQuery([
      when("ctl1006-a", "list", "is_any_of", ["reported"]),
      when("ctl1006-b", "method", "is_any_of", ["PAY"]),
    ]),
    enabled: true,
    hits24h: 21,
    lastHitAt: REFERENCE_MS - 3 * MINUTE,
    createdBy: "anika",
    updatedBy: "anika",
    updatedAt: REFERENCE_MS - 12 * DAY,
    expiresAt: null,
  },
  {
    id: "CTL-1007",
    name: "Protect role changes",
    description: "Only the office range changes roles",
    action: "block",
    query: createFilterQuery([
      when("ctl1007-a", "path", "starts_with", "role."),
      when("ctl1007-b", "ip", "not_in_range", "198.51.100.16/28"),
    ]),
    enabled: true,
    hits24h: 31,
    lastHitAt: REFERENCE_MS - 9 * MINUTE,
    createdBy: "james",
    updatedBy: "james",
    updatedAt: REFERENCE_MS - 54 * DAY,
    expiresAt: null,
  },
  {
    id: "CTL-1008",
    name: "Hold large releases",
    description: "Runs over $25,000 wait for sign-off",
    action: "challenge",
    query: createFilterQuery([
      when("ctl1008-a", "path", "is", "payment_run.release"),
      when("ctl1008-b", "rate", "gt", HOLD_OVER),
    ]),
    enabled: true,
    // Few: at $25,000 a run, more than five a day would be the month's
    // cash out. The last is the newer of the two in the sampled log.
    hits24h: 4,
    lastHitAt: REFERENCE_MS - 307_000,
    createdBy: "james",
    updatedBy: "james",
    updatedAt: REFERENCE_MS - 9 * HOUR,
    expiresAt: null,
  },
  {
    id: "CTL-1009",
    name: "Hold high risk payouts",
    description: "Payment runs to high risk countries",
    action: "challenge",
    query: createFilterQuery([
      when("ctl1009-a", "list", "is_any_of", ["highrisk"]),
      when("ctl1009-b", "path", "starts_with", "payment_run."),
      when("ctl1009-c", "method", "is_any_of", ["PAY"]),
    ]),
    enabled: true,
    // The last is the one in the sampled log.
    hits24h: 9,
    lastHitAt: REFERENCE_MS - 1_516_000,
    createdBy: "anika",
    updatedBy: "anika",
    updatedAt: REFERENCE_MS - 15 * DAY,
    expiresAt: null,
  },
  {
    id: "CTL-1010",
    name: "Log risky reveals",
    description: "Reveals from low trust sessions",
    action: "log",
    query: createFilterQuery([
      when("ctl1010-a", "path", "is", "account_number.reveal"),
      createFilterGroup({
        id: "ctl1010-g",
        combinator: "or",
        rules: [
          when("ctl1010-b", "botScore", "lt", 50),
          when("ctl1010-c", "country", "is_none_of", [
            "US",
            "GB",
            "DE",
            "NL",
            "FR",
          ]),
        ],
      }),
    ]),
    enabled: true,
    hits24h: 58,
    lastHitAt: REFERENCE_MS - 4 * MINUTE,
    createdBy: "anika",
    updatedBy: "mira",
    updatedAt: REFERENCE_MS - 2 * DAY,
    expiresAt: null,
  },
  {
    id: "CTL-1011",
    name: "Geo hold payouts",
    description: "Payouts outside core markets",
    action: "challenge",
    query: createFilterQuery([
      when("ctl1011-a", "path", "starts_with", "payout."),
      when("ctl1011-b", "country", "is_none_of", [
        "US",
        "GB",
        "DE",
        "NL",
        "FR",
        "SG",
      ]),
    ]),
    enabled: false,
    hits24h: 0,
    lastHitAt: REFERENCE_MS - 5 * DAY,
    createdBy: "priya",
    updatedBy: "priya",
    updatedAt: REFERENCE_MS - 5 * DAY,
    expiresAt: null,
  },
  {
    id: "CTL-1012",
    name: "Block legacy API keys",
    description: "Version 1 keys reached end of life",
    action: "block",
    query: createFilterQuery([
      when("ctl1012-a", "userAgent", "starts_with", "Margin-API/1."),
    ]),
    enabled: false,
    hits24h: 0,
    lastHitAt: null,
    createdBy: "dev",
    updatedBy: "dev",
    updatedAt: REFERENCE_MS - 1 * DAY,
    expiresAt: REFERENCE_MS + 6 * DAY,
  },
]

export const NEW_RULE_DRAFT: RuleDraft = {
  name: "",
  description: "",
  action: "block",
  query: createFilterQuery(),
  enabled: true,
  expiresAt: null,
}
