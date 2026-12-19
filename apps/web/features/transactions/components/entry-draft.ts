import { CURRENCIES } from "@/features/receivables/components/data"
import * as z from "zod"

import {
  ACTORS,
  CURRENT_REVIEWER,
  ENTITY_BOOKS,
  eventId,
  GL_ACCOUNTS,
  JOURNAL_SIGN_OFF_REASON,
  JOURNAL_SIGN_OFF_USD,
  REFERENCE_DATE,
  sessionOf,
  token,
  type AuditEvent,
  type ChangeDiff,
  type Cluster,
  type Environment,
  type GlAccount,
  type Journal,
  type Outcome,
} from "./data"

/**
 * The entry form's model: what its fields hold, the rules a save checks (a
 * Zod schema its React Hook Form resolver reads), and the entry a save makes
 * or changes.
 */

/** What the fields show. An unpicked account is "", so a refused save can
 *  name it; an empty amount is null. */
export type EntryDraft = {
  debit: GlAccount | ""
  credit: GlAccount | ""
  amount: number | null
  entity: Environment
  cluster: Cluster | ""
  memo: string
}

export type EntryField = keyof EntryDraft

const MEMO_MAX = 120

export const isGlAccount = (value: unknown): value is GlAccount =>
  typeof value === "string" &&
  (GL_ACCOUNTS as readonly string[]).includes(value)

/** Spaces collapsed, ends trimmed: what a memo saves as. */
const cleanMemo = (memo: string) => memo.replace(/\s+/g, " ").trim()

const ENTITIES = Object.keys(ENTITY_BOOKS) as Environment[]
const account = z.enum(GL_ACCOUNTS).or(z.literal(""))

/** What a save accepts. The memo is measured as it saves, spaces collapsed;
 *  the credit is checked against the debit once both are picked. */
export const entrySchema = z
  .object({
    debit: account.refine(Boolean, "Pick the account to debit."),
    credit: account.refine(Boolean, "Pick the account to credit."),
    amount: z
      .number({ error: "Enter an amount over 0." })
      .nullable()
      .refine(
        (amount) => amount !== null && amount > 0,
        "Enter an amount over 0."
      ),
    entity: z.enum(ENTITIES),
    cluster: z
      .enum(ENTITIES.flatMap((entity) => ENTITY_BOOKS[entity].clusters))
      .or(z.literal("")),
    memo: z
      .string()
      .overwrite(cleanMemo)
      .min(1, "Say what the entry is for.")
      .max(MEMO_MAX, `Keep the memo to ${MEMO_MAX} characters.`),
  })
  .superRefine((draft, ctx) => {
    if (draft.credit && draft.credit === draft.debit)
      ctx.addIssue({
        code: "custom",
        path: ["credit"],
        message: "Credit an account other than the one debited.",
      })
  }) satisfies z.ZodType<EntryDraft>

/** A new entry: US Inc and its first cost center, the rest to fill. */
export const blankDraft = (): EntryDraft => ({
  debit: "",
  credit: "",
  amount: null,
  entity: "us",
  cluster: ENTITY_BOOKS.us.clusters[0],
  memo: "",
})

/** An entry's journal as the form shows it. */
export function draftOf(event: AuditEvent): EntryDraft {
  const journal = event.journal
  if (!journal) return blankDraft()
  return {
    debit: journal.debit,
    credit: journal.credit,
    amount: journal.amount,
    entity: event.environment,
    cluster: event.cluster ?? "",
    memo: journal.memo,
  }
}

/** An amount in US dollars, at the rates Receivables keeps totals in. */
const usdOf = (amount: number, entity: Environment) =>
  amount * CURRENCIES[ENTITY_BOOKS[entity].currency].usdRate

/** Over $25,000 a journal waits for the Controller's sign-off. */
export const needsSignOff = (amount: number, entity: Environment) =>
  usdOf(amount, entity) > JOURNAL_SIGN_OFF_USD

/** The sign-off line in an entity's own currency, to the whole unit below. */
export const signOffIn = (entity: Environment) =>
  Math.floor(
    JOURNAL_SIGN_OFF_USD / CURRENCIES[ENTITY_BOOKS[entity].currency].usdRate
  )

/** A person's journal can be added to and changed. What a service posted,
 *  and every payment, invoice and access event, is history, as a paid
 *  invoice is on Receivables. */
export const isEditable = (event: AuditEvent) =>
  Boolean(event.journal) && ACTORS[event.actorId].kind === "human"

/** The highest entry number in the log: new ones count on from it. */
export const highestEntryNumber = (events: AuditEvent[]) =>
  Math.max(
    0,
    ...events.flatMap((event) =>
      event.journal ? [Number(event.journal.entry.replace("JE-", ""))] : []
    )
  )

/** A journal's Changes tab: its lines, and whether it posted or is held. */
export function journalChange(
  journal: Journal,
  entity: Environment,
  outcome: Outcome
): ChangeDiff {
  const amount = journal.amount.toFixed(2)
  return {
    file: `journals/${journal.entry}.yaml`,
    language: "yaml",
    removed: "9",
    added: "10",
    code: [
      `entry: ${journal.entry}`,
      `date: ${journal.date}`,
      `currency: ${ENTITY_BOOKS[entity].currency}`,
      "lines:",
      `  - account: ${journal.debit}`,
      `    debit: ${amount}`,
      `  - account: ${journal.credit}`,
      `    credit: ${amount}`,
      "status: draft",
      `status: ${outcome === "success" ? "posted" : "held"}`,
    ].join("\n"),
  }
}

const BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
const HEX = "0123456789abcdef"

/** What a draft that passed entrySchema says, in the entry's own terms. */
function linesOf(draft: EntryDraft) {
  if (!draft.debit || !draft.credit || draft.amount === null)
    throw new Error("A draft is saved only once it validates.")
  return {
    debit: draft.debit,
    credit: draft.credit,
    amount: Math.round(draft.amount * 100) / 100,
    memo: cleanMemo(draft.memo),
  }
}

/** Posted, or held for sign-off with the rule's reason. */
const verdictOf = (amount: number, entity: Environment) =>
  needsSignOff(amount, entity)
    ? { outcome: "denied" as const, reason: JOURNAL_SIGN_OFF_REASON }
    : { outcome: "success" as const }

/** The parts of an entry its journal decides. */
function bookedFields(draft: EntryDraft, journal: Journal) {
  return {
    resource: {
      type: "gl" as const,
      name: journal.debit,
      id: `gl_${journal.debit.slice(0, 4)}`,
    },
    environment: draft.entity,
    ...(draft.cluster ? { cluster: draft.cluster } : {}),
    summary: journal.memo,
    journal,
    ...verdictOf(journal.amount, draft.entity),
  }
}

/** A new entry: posted by the signed-in account from the web app, now, on
 *  the demo's day, under the next entry number. */
export function entryFromDraft(draft: EntryDraft, number: number): AuditEvent {
  const actorId = CURRENT_REVIEWER
  const atMs = Date.parse(REFERENCE_DATE)
  const journal: Journal = {
    entry: `JE-${number}`,
    date: REFERENCE_DATE.slice(0, 10),
    ...linesOf(draft),
  }
  return {
    id: eventId(number + 40_000),
    at: REFERENCE_DATE,
    actorId,
    action: "journal.post",
    category: "journal",
    source: "web",
    ip: ACTORS[actorId].ip,
    authMethod: "sso_mfa",
    sessionId: sessionOf(actorId, "web", atMs),
    requestId: `req_01JD${token(number + 41_000, 6, BASE32)}`,
    traceId: token(number + 42_000, 32, HEX),
    ...bookedFields(draft, journal),
  }
}

/**
 * An entry with its journal changed. Who posted it, when, and from where
 * stay; the record, the books, the memo and the verdict follow the lines.
 * A verdict that changes reopens the review: a held entry that now posts,
 * or one now held, is a new thing to look at.
 */
export function editEntry(event: AuditEvent, draft: EntryDraft): AuditEvent {
  if (!event.journal) return event
  const journal: Journal = { ...event.journal, ...linesOf(draft) }
  const booked = bookedFields(draft, journal)
  // The fields the lines may clear start empty, then come back as they apply.
  const kept: AuditEvent = { ...event }
  delete kept.cluster
  delete kept.reason
  if (booked.outcome !== event.outcome) {
    delete kept.reviewedBy
    delete kept.reviewedAt
  }
  return { ...kept, ...booked }
}
