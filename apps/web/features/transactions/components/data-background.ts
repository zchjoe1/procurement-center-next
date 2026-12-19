import {
  type ActorId,
  type AuditEvent,
  type Cluster,
  type GlAccount,
  type Journal,
  type Resource,
  type Source,
  GL_ACCOUNTS,
} from "./data-types"
import { ACTORS } from "./data-constants"
import { ANCHOR_EVENTS } from "./data-anchor-events"
import { TEMPLATES } from "./data-templates"
import {
  ALNUM,
  BASE32,
  DAY_MS,
  HEX,
  HOUR_MS,
  MINUTE_MS,
  REFERENCE_MS,
  eventId,
  hashOf,
  isoOf,
  token,
} from "./data-utils"

/** Minutes ago: background spans 30 days and leaves the last hour to the
 *  anchors. Fewer than the block's 226, since the receivables ledger below
 *  brings its own entries into the same 30 days. */
export const BACKGROUND = { count: 160, fromMinutes: 60, toMinutes: 43200 }

/** Relative activity per UTC hour on a weekday: busy from 08:00 to 20:00. */
// prettier-ignore
const HOUR_WEIGHT = [
  0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.35, 0.35,
  1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
  0.35, 0.35, 0.1, 0.1,
]
const WEEKEND_WEIGHT = 0.3
const REVIEW_LAG_MS = 3 * HOUR_MS
/** One sign-in lasts a UTC day: a person's entries from one client inside it
 *  share a session, which is what the sheet's Related trace follows. */
const SESSION_WINDOW_MS = DAY_MS
const SESSION_SOURCES: Source[] = ["web", "mobile", "import", "api", "stripe"]
/** A person's sign-in for one client and UTC day; services run as workloads. */
export function sessionOf(actorId: ActorId, source: Source, atMs: number) {
  if (ACTORS[actorId].kind !== "human")
    return `wl_${actorId.replace(/-/g, "_")}`
  return `ses_${token(
    Object.keys(ACTORS).indexOf(actorId) * 1_000_000 +
      SESSION_SOURCES.indexOf(source) * 200_000 +
      Math.floor(atMs / SESSION_WINDOW_MS),
    6,
    ALNUM
  )}`
}
/** Weekday x hour weight, nudged per day (0.8 to 1.2) so no two days match. */
function activityAt(ms: number) {
  const day = Math.floor(ms / DAY_MS)
  // Day 0 of the epoch was a Thursday, so 2 and 3 are Saturday and Sunday.
  const weekend = day % 7 === 2 || day % 7 === 3
  const dayFactor = 0.8 + ((day * 37) % 41) / 100
  return (
    HOUR_WEIGHT[Math.floor(ms / HOUR_MS) % 24] *
    (weekend ? WEEKEND_WEIGHT : 1) *
    dayFactor
  )
}

/** Minutes ago per background entry, newest first: the weight's inverse CDF. */
function backgroundMinutesAgo(): number[] {
  const { count, fromMinutes, toMinutes } = BACKGROUND
  const first = fromMinutes + 1
  const slots = toMinutes - first
  const cumulative = [0]
  for (let k = 0; k < slots; k++) {
    const at = REFERENCE_MS - (first + k) * MINUTE_MS
    cumulative.push(cumulative[k] + activityAt(at))
  }
  const minutes: number[] = []
  let k = 0
  for (let i = 0; i < count; i++) {
    // Under half a step either way, so the order stays newest to oldest.
    const jitter = (((i * 7919) % 97) - 48) / 110
    const target = ((i + 0.5 + jitter) / count) * cumulative[slots]
    while (k < slots - 1 && cumulative[k + 1] < target) k++
    minutes.push(first + k)
  }
  return minutes
}
/** Anchor payment runs, so background ids can count down around them. */
const ANCHOR_RUNS = ANCHOR_EVENTS.filter(
  (event) => event.resource.type === "run"
).map((event) => ({
  atMs: Date.parse(event.at),
  number: Number(event.resource.id.replace("PAY-", "")),
}))

/** What an adjusting journal to each account is booked against. */
const JOURNAL_COUNTER: Partial<Record<string, GlAccount>> = {
  "6400 Software": "2110 Accrued expenses",
  "6200 Contractors": "2010 Accounts payable",
  "4000 Revenue": "2400 Deferred revenue",
}

const isGlName = (name: string): name is GlAccount =>
  (GL_ACCOUNTS as readonly string[]).includes(name)

/**
 * A background journal's lines. Posted ones are small adjustments, $1,200 to
 * $5,700 in the entity's currency; held ones are over the $25,000 sign-off,
 * as their reason says ($25,600 to $30,100, or pounds). Entry numbers count
 * down from JE-4128, below the hand-written JE-4129.
 */
function journalOf(
  resource: Resource,
  atMs: number,
  ok: boolean,
  memo: string,
  seq: number,
  i: number
): Journal | undefined {
  const credit = JOURNAL_COUNTER[resource.name]
  if (!isGlName(resource.name) || !credit) return undefined
  const spread = hashOf(i + 600)
  return {
    entry: `JE-${4128 - seq}`,
    date: isoOf(atMs).slice(0, 10),
    debit: resource.name,
    credit,
    amount: ok ? 1200 + (spread % 46) * 100 : 25_600 + (spread % 10) * 500,
    memo,
  }
}

export function buildBackgroundEvents(): AuditEvent[] {
  // Payment run ids count down with age and stay below every newer anchor's id.
  let runNumber = Infinity
  let journals = 0
  return backgroundMinutesAgo().map((minutesAgo, i) => {
    const atMs = REFERENCE_MS - (minutesAgo * 60 + ((i * 37) % 60)) * 1000

    // m counts this template's own occurrences; i alone repeats per template.
    const m = Math.floor(i / TEMPLATES.length)
    const t = TEMPLATES[(i * 7) % TEMPLATES.length]
    const actorId = t.actors[(i + m) % t.actors.length]
    const actor = ACTORS[actorId]
    const picked = t.resources[(i + 5 * m) % t.resources.length]
    if (picked.type === "run") {
      runNumber = Math.min(
        310 - Math.floor(i / 2),
        runNumber - 1,
        ...ANCHOR_RUNS.filter((anchor) => anchor.atMs > atMs).map(
          (anchor) => anchor.number - 1
        )
      )
    }
    const resource: Resource =
      picked.type === "run" ? { ...picked, id: `PAY-${runNumber}` } : picked
    const environment =
      typeof t.environments === "function"
        ? t.environments(resource)
        : t.environments[(i + Math.floor(m / 2)) % t.environments.length]
    const cluster: Cluster | undefined =
      environment === "us"
        ? (i + m) % 2
          ? "US-GTM"
          : "US-OPS"
        : environment === "uk"
          ? "UK-OPS"
          : undefined
    const outcome = t.outcomes[m % t.outcomes.length]
    const ok = outcome === "success"

    const event: AuditEvent = {
      id: eventId(i),
      at: isoOf(atMs),
      actorId,
      action: t.action,
      category: t.category,
      resource,
      environment,
      cluster,
      source: t.source,
      ip: actor.ip,
      authMethod: t.authMethod,
      sessionId: sessionOf(actorId, t.source, atMs),
      requestId: `req_01JC${token(i + 200, 6, BASE32)}`,
      traceId: token(i + 300, 32, HEX),
      outcome,
      summary: t.summary({ r: resource, i, m, ok }),
      ...(ok ? {} : { reason: t.reason }),
      ...(t.changeKey ? { changeKey: t.changeKey } : {}),
    }
    if (t.action === "journal.post") {
      const journal = journalOf(resource, atMs, ok, event.summary, journals, i)
      if (journal) {
        event.journal = journal
        journals += 1
      }
    }

    const wantsReview =
      !ok || event.category === "access" || event.category === "banking"
    if (wantsReview && i % 10 < 7) {
      event.reviewedBy = "mira"
      event.reviewedAt = isoOf(Math.min(atMs + REVIEW_LAG_MS, REFERENCE_MS))
    }
    return event
  })
}
