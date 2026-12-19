import {
  type FilterNode,
  type FilterQuery,
  type FilterRule,
} from "@/components/reui/filters/filters-types"

import {
  BOT_THRESHOLD,
  NETWORKS,
  PAYEE_LIST_CONFIG,
  payeeName,
  RATE_LIMIT,
  RECENT_LIMIT,
  REFERENCE_MS,
  REQUEST_TEMPLATES,
  SEED_REQUEST_COUNT,
  SEED_WINDOW_MS,
  THREAT_LABEL,
  TICK_MS,
  WAF_COVERAGE,
  type CountryCode,
  type HttpMethod,
  type LoggedVerdict,
  type ManagedListId,
  type PayeeEntry,
  type PayeeId,
  type PayeeListId,
  type Protections,
  type Rule,
  type RuleAction,
  type ServiceId,
  type ThreatSignal,
  type Verdict,
} from "./data"
import { formatMoney } from "./firewall-format"

// ── Addresses ──

type ParsedRange = { network: number; prefix: number }

function parseIpv4(text: string): number | null {
  const parts = text.split(".")
  if (parts.length !== 4) return null
  let value = 0
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const octet = Number(part)
    if (octet > 255) return null
    value = value * 256 + octet
  }
  return value
}

const toIpv4 = (value: number) =>
  [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) % 256).join(".")

const maskOf = (prefix: number) =>
  prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0

/** An IPv4 address or CIDR range; a host bit set past the prefix is an error,
 *  never silently widened. */
export function parseRange(
  input: string
): { ok: true; range: ParsedRange } | { ok: false; error: string } {
  const value = input.trim()
  if (!value) return { ok: false, error: "Enter an IPv4 address or range." }
  const [address, prefixText, extra] = value.split("/")
  if (extra !== undefined) {
    return { ok: false, error: "Use one slash, as in 203.0.113.0/24." }
  }
  const ip = parseIpv4(address)
  if (ip === null) {
    return { ok: false, error: "Enter an IPv4 address, as in 203.0.113.7." }
  }
  const prefix = prefixText === undefined ? 32 : Number(prefixText)
  if (!/^\d{1,2}$/.test(prefixText ?? "32") || prefix > 32) {
    return { ok: false, error: "The prefix runs from /8 to /32." }
  }
  if (prefix < 8) {
    return { ok: false, error: "Ranges wider than /8 are not allowed." }
  }
  const network = (ip & maskOf(prefix)) >>> 0
  if (network !== ip) {
    return {
      ok: false,
      error: `Use the network address ${toIpv4(network)}/${prefix}.`,
    }
  }
  return { ok: true, range: { network, prefix } }
}

export function inRange(ip: string, range: string) {
  const address = parseIpv4(ip)
  const parsed = parseRange(range)
  if (address === null || !parsed.ok) return false
  const { network, prefix } = parsed.range
  return (address & maskOf(prefix)) >>> 0 === network
}

// ── Requests and judgements ──

export type FirewallRequest = {
  id: string
  seq: number
  at: number
  ip: string
  country: CountryCode
  asn: number
  method: HttpMethod
  path: string
  service: ServiceId
  userAgent: string
  botScore: number
  /** US dollars the action moves; 0 where it moves none. */
  rate: number
  /** Who the action pays, or whose record it edits; null where it has none. */
  payee: PayeeId | null
  /** The managed lists that payee is on. */
  lists: ManagedListId[]
  threats: ThreatSignal[]
}

export type ProtectionKey = "rateLimit" | "waf" | "bots" | "attackMode"

export const PROTECTION_LABEL: Record<ProtectionKey, string> = {
  rateLimit: "Amount limit",
  waf: "Anomaly screening",
  bots: "Session trust",
  attackMode: "Lockdown",
}

export type MatchRef =
  | { kind: "rule"; id: string; label: string; action: RuleAction }
  | {
      kind: "list"
      id: string
      label: string
      list: PayeeListId
      payee: PayeeId
      note: string
    }
  | { kind: "protection"; id: ProtectionKey; label: string }

export type TraceStage = "lists" | "rules" | "protections" | "default"

/** match ends evaluation, logged records and continues; skipped steps sit
 *  behind the step that ended it. */
export type TraceOutcome =
  "match" | "logged" | "noMatch" | "disabled" | "off" | "skipped"

export type TraceStep = {
  key: string
  stage: TraceStage
  label: string
  outcome: TraceOutcome
  result?: Verdict
  detail?: string
}

export type Judgement = {
  verdict: Verdict
  matched: MatchRef | null
  status: number
  trace: TraceStep[]
}

export type LogEntry = FirewallRequest &
  Omit<Judgement, "verdict"> & { verdict: LoggedVerdict }

export type EngineState = {
  rules: Rule[]
  entries: PayeeEntry[]
  protections: Protections
}

// ── Rule conditions ──

function readField(request: FirewallRequest, path: string[]): unknown {
  switch (path[0]) {
    case "ip":
      return request.ip
    case "list":
      return request.lists
    case "payee":
      return request.payee
    case "country":
      return request.country
    case "asn":
      return request.asn
    case "method":
      return request.method
    case "path":
      return request.path
    case "service":
      return request.service
    case "userAgent":
      return request.userAgent
    case "botScore":
      return request.botScore
    case "rate":
      return request.rate
    default:
      return undefined
  }
}

const asList = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [value]
const text = (value: unknown) => String(value ?? "").toLowerCase()
const overlaps = (actual: unknown, value: unknown) =>
  asList(actual).some((item) => asList(value).includes(item))

const TESTS: Record<string, (actual: unknown, value: unknown) => boolean> = {
  in_range: (actual, value) => inRange(String(actual), String(value)),
  not_in_range: (actual, value) => !inRange(String(actual), String(value)),
  is_any_of: overlaps,
  is_none_of: (actual, value) => !overlaps(actual, value),
  is: (actual, value) => text(actual) === text(value),
  is_not: (actual, value) => text(actual) !== text(value),
  starts_with: (actual, value) => text(actual).startsWith(text(value)),
  ends_with: (actual, value) => text(actual).endsWith(text(value)),
  contains: (actual, value) => text(actual).includes(text(value)),
  not_contains: (actual, value) => !text(actual).includes(text(value)),
  eq: (actual, value) => Number(actual) === Number(value),
  neq: (actual, value) => Number(actual) !== Number(value),
  gt: (actual, value) => Number(actual) > Number(value),
  lt: (actual, value) => Number(actual) < Number(value),
}

function isComplete(rule: FilterRule) {
  const { value } = rule
  if (value === undefined || value === null || value === "") return false
  if (Array.isArray(value)) return value.length > 0
  if (rule.path[0] === "ip") return parseRange(String(value)).ok
  return true
}

/** null abstains: an unfinished condition never matches on its own. */
function evaluate(request: FirewallRequest, node: FilterNode): boolean | null {
  if (node.type === "group") {
    const votes = node.rules
      .map((child) => evaluate(request, child))
      .filter((vote): vote is boolean => vote !== null)
    if (votes.length === 0) return null
    return node.combinator === "and"
      ? votes.every(Boolean)
      : votes.some(Boolean)
  }
  const test = TESTS[node.operator]
  if (!test || !isComplete(node)) return null
  const result = test(readField(request, node.path), node.value)
  return node.negated ? !result : result
}

export const matchesQuery = (request: FirewallRequest, query: FilterQuery) =>
  evaluate(request, query) === true

/** Complete conditions in the tree; a rule needs at least one to save. */
export function conditionCount(node: FilterNode): number {
  if (node.type === "group") {
    return node.rules.reduce((total, child) => total + conditionCount(child), 0)
  }
  return isComplete(node) ? 1 : 0
}

// ── Expressions ──

const FIELD_KEY: Record<string, string> = {
  ip: "ip.src",
  payee: "payee.id",
  list: "payee.list",
  country: "ip.geo.country",
  asn: "ip.asn",
  method: "action.type",
  path: "action.name",
  service: "ledger.entity",
  userAgent: "client.name",
  botScore: "session.trust",
  rate: "action.amount",
}

const OPERATOR_WORD: Record<string, string> = {
  in_range: "in",
  not_in_range: "not in",
  is_any_of: "in",
  is_none_of: "not in",
  is: "eq",
  is_not: "ne",
  starts_with: "starts_with",
  ends_with: "ends_with",
  contains: "contains",
  not_contains: "not contains",
  eq: "eq",
  neq: "ne",
  gt: "gt",
  lt: "lt",
}

function literal(path: string, value: unknown): string {
  if (Array.isArray(value)) {
    return `{${value.map((item) => literal(path, item)).join(" ")}}`
  }
  if (path === "ip" || typeof value === "number" || path === "list") {
    return String(value)
  }
  if (path === "asn" || path === "botScore" || path === "rate") {
    return String(value)
  }
  return `"${String(value)}"`
}

function expressionNode(node: FilterNode, nested: boolean): string {
  if (node.type === "group") {
    const parts = node.rules
      .map((child) => expressionNode(child, true))
      .filter((part) => part.length > 0)
    if (parts.length === 0) return ""
    const joined = parts.join(` ${node.combinator} `)
    return nested && parts.length > 1 ? `(${joined})` : joined
  }
  if (!isComplete(node)) return ""
  const field = FIELD_KEY[node.path[0]] ?? node.path.join(".")
  const word = OPERATOR_WORD[node.operator] ?? node.operator
  const condition = `${field} ${word} ${literal(node.path[0], node.value)}`
  return node.negated ? `not (${condition})` : condition
}

/** The rule as one line of expression language. */
export const expressionOf = (query: FilterQuery) =>
  expressionNode(query, false) || "No conditions yet"

// ── The pipeline ──

const RESPONSE: Record<Verdict, number> = {
  blocked: 403,
  challenged: 202,
  allowed: 200,
  logged: 200,
  passed: 200,
}

const ACTION_VERDICT: Record<RuleAction, Verdict> = {
  block: "blocked",
  challenge: "challenged",
  allow: "allowed",
  log: "logged",
}

function protectionCheck(
  key: ProtectionKey,
  request: FirewallRequest,
  protections: Protections
): { verdict: Verdict; detail: string } | null {
  if (key === "rateLimit" && request.rate > RATE_LIMIT) {
    return {
      verdict: "blocked",
      detail: `${formatMoney(request.rate)}, limit ${formatMoney(RATE_LIMIT)}`,
    }
  }
  if (key === "waf") {
    const hit = request.threats.find((threat) =>
      WAF_COVERAGE[protections.wafLevel].includes(threat)
    )
    if (hit)
      return { verdict: "blocked", detail: `${THREAT_LABEL[hit]} signal` }
  }
  if (key === "bots" && request.botScore < BOT_THRESHOLD) {
    return {
      verdict: "challenged",
      detail: `Trust score ${request.botScore}, threshold ${BOT_THRESHOLD}`,
    }
  }
  if (key === "attackMode") {
    return { verdict: "challenged", detail: "Every action is held" }
  }
  return null
}

const PROTECTION_ORDER: ProtectionKey[] = [
  "rateLimit",
  "waf",
  "bots",
  "attackMode",
]

export function judge(request: FirewallRequest, state: EngineState): Judgement {
  const trace: TraceStep[] = []
  let decided: { verdict: Verdict; matched: MatchRef } | null = null
  let logged: MatchRef | null = null
  const push = (step: TraceStep) => trace.push(step)

  // 1. Payee lists: the trusted list wins over the blocklist. An action
  //    that pays no one meets neither.
  for (const list of ["allowlist", "blocklist"] satisfies PayeeListId[]) {
    const label = PAYEE_LIST_CONFIG[list].label
    if (decided) {
      push({ key: list, stage: "lists", label, outcome: "skipped" })
      continue
    }
    const entry = state.entries.find(
      (item) => item.list === list && item.payee === request.payee
    )
    if (!entry) {
      push({ key: list, stage: "lists", label, outcome: "noMatch" })
      continue
    }
    const verdict = list === "allowlist" ? "allowed" : "blocked"
    push({
      key: list,
      stage: "lists",
      label,
      outcome: "match",
      result: verdict,
      detail: `${payeeName(entry.payee)}, ${entry.note}`,
    })
    decided = {
      verdict,
      matched: {
        kind: "list",
        id: entry.id,
        label,
        list,
        payee: entry.payee,
        note: entry.note,
      },
    }
  }

  // 2. Rules, top to bottom; Log records and keeps going.
  for (const rule of state.rules) {
    const base = { key: rule.id, stage: "rules" as const, label: rule.name }
    if (decided) {
      push({ ...base, outcome: "skipped" })
      continue
    }
    if (!rule.enabled) {
      push({ ...base, outcome: "disabled" })
      continue
    }
    if (!matchesQuery(request, rule.query)) {
      push({ ...base, outcome: "noMatch" })
      continue
    }
    const ref: MatchRef = {
      kind: "rule",
      id: rule.id,
      label: rule.name,
      action: rule.action,
    }
    const detail = expressionOf(rule.query)
    if (rule.action === "log") {
      push({ ...base, outcome: "logged", result: "logged", detail })
      logged = logged ?? ref
      continue
    }
    push({
      ...base,
      outcome: "match",
      result: ACTION_VERDICT[rule.action],
      detail,
    })
    decided = { verdict: ACTION_VERDICT[rule.action], matched: ref }
  }

  // 3. Managed protections.
  for (const key of PROTECTION_ORDER) {
    const base = {
      key,
      stage: "protections" as const,
      label: PROTECTION_LABEL[key],
    }
    if (decided) {
      push({ ...base, outcome: "skipped" })
      continue
    }
    if (!state.protections[key]) {
      push({ ...base, outcome: "off" })
      continue
    }
    const hit = protectionCheck(key, request, state.protections)
    if (!hit) {
      push({ ...base, outcome: "noMatch" })
      continue
    }
    push({ ...base, outcome: "match", result: hit.verdict, detail: hit.detail })
    decided = {
      verdict: hit.verdict,
      matched: { kind: "protection", id: key, label: PROTECTION_LABEL[key] },
    }
  }

  if (decided) {
    trace.push({
      key: "default",
      stage: "default",
      label: "Default",
      outcome: "skipped",
    })
    return {
      verdict: decided.verdict,
      matched: decided.matched,
      status: RESPONSE[decided.verdict],
      trace,
    }
  }

  const verdict: Verdict = logged ? "logged" : "passed"
  trace.push({
    key: "default",
    stage: "default",
    label: "Default",
    outcome: "match",
    result: verdict,
    detail: "Passed to the ledger",
  })
  return { verdict, matched: logged, status: RESPONSE[verdict], trace }
}

export const toLogEntry = (
  request: FirewallRequest,
  judgement: Judgement
): LogEntry | null =>
  judgement.verdict === "passed"
    ? null
    : { ...request, ...judgement, verdict: judgement.verdict }

/** Every rule the request met, terminal or logged. */
export const ruleIdsOf = (entry: Pick<Judgement, "trace">) =>
  entry.trace
    .filter(
      (step) =>
        step.stage === "rules" &&
        (step.outcome === "match" || step.outcome === "logged")
    )
    .map((step) => step.key)

// ── Sampler ──

/** A 32-bit avalanche hash: the same seq always draws the same request. */
function hash(seq: number, salt: number) {
  let value =
    Math.imul(seq ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt, 0xc2b2ae35)
  value ^= value >>> 16
  value = Math.imul(value, 0x7feb352d)
  value ^= value >>> 15
  value = Math.imul(value, 0x846ca68b)
  value ^= value >>> 16
  return value >>> 0
}

const pick = <T>(items: readonly T[], seq: number, salt: number): T =>
  items[hash(seq, salt) % items.length]

const between = ([low, high]: [number, number], seq: number, salt: number) =>
  low + (hash(seq, salt) % (high - low + 1))

const TOTAL_WEIGHT = REQUEST_TEMPLATES.reduce(
  (total, template) => total + template.weight,
  0
)

function templateFor(seq: number) {
  let roll = hash(seq, 1) % TOTAL_WEIGHT
  for (const template of REQUEST_TEMPLATES) {
    if (roll < template.weight) return template
    roll -= template.weight
  }
  return REQUEST_TEMPLATES[0]
}

const rayIdOf = (seq: number) =>
  `${hash(seq, 91).toString(16).padStart(8, "0")}${hash(seq, 92).toString(16).padStart(8, "0")}`

/** The action a seq draws. Seeded seqs sit before the reference moment,
 *  live ones follow it one tick apart. */
export function sampleRequest(seq: number): FirewallRequest {
  const template = templateFor(seq)
  const source = hash(seq, 3) % template.ips.length
  const at =
    seq < SEED_REQUEST_COUNT
      ? REFERENCE_MS -
        SEED_WINDOW_MS +
        Math.round((seq * SEED_WINDOW_MS) / SEED_REQUEST_COUNT) +
        (hash(seq, 2) % 9000)
      : REFERENCE_MS + (seq - SEED_REQUEST_COUNT + 1) * TICK_MS
  return {
    id: rayIdOf(seq),
    seq,
    at,
    // One address keeps one country and network across the whole log.
    ip: template.ips[source],
    country: template.countries[source % template.countries.length],
    asn: template.asns[source % template.asns.length],
    method: template.method,
    path: pick(template.paths, seq, 6),
    service: template.service,
    userAgent: pick(template.userAgents, seq, 7),
    botScore: between(template.botScore, seq, 8),
    rate: between(template.rate, seq, 9),
    payee: template.payees ? pick(template.payees, seq, 10) : null,
    lists: template.lists ?? [],
    threats: template.threats ?? [],
  }
}

export const networkOf = (asn: number) => NETWORKS[asn] ?? "Unknown network"

/** The seeded half hour, judged by the seed state, newest first. */
export function seedTraffic(state: EngineState) {
  const recent: FirewallRequest[] = []
  const log: LogEntry[] = []
  for (let seq = 0; seq < SEED_REQUEST_COUNT; seq += 1) {
    const request = sampleRequest(seq)
    recent.unshift(request)
    const entry = toLogEntry(request, judge(request, state))
    if (entry) log.unshift(entry)
  }
  return { recent: recent.slice(0, RECENT_LIMIT), log }
}
