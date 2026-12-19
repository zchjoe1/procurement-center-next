import * as z from "zod"

import {
  buildSeries,
  DERIVED_LABELS,
  derivedLabel,
  FINANCE_MONTHS,
  type DerivedId,
  type FinanceSection,
  type IFinanceLine,
  type LineBook,
} from "./data"

/**
 * Adding and editing the grid's lines. A line belongs to Income, Expenses or
 * Treasury; the lines under Cash and Operating Flow are worked out from
 * those three, and edit through them (below). Every month here is closed, so
 * a line's actuals are booked and stay: what a person sets is its name and
 * its plan, as the P&L keeps closed months and edits the forecast. A new
 * line starts with no actuals.
 */

export type ParentId = Exclude<keyof LineBook, "labels">

export const PARENTS: {
  id: ParentId
  label: string
  section: Exclude<FinanceSection, "all" | "liquidity">
  /** Spend: plans are entered positive and stored negative, as the grid
   *  shows spend. */
  spend: boolean
}[] = [
  { id: "income", label: "Income", section: "revenue", spend: false },
  { id: "expenses", label: "Expenses", section: "operating", spend: true },
  { id: "funding", label: "Treasury", section: "funding", spend: false },
]

export const parentMeta = (id: ParentId) =>
  PARENTS.find((parent) => parent.id === id)!

export const isParentId = (value: unknown): value is ParentId =>
  PARENTS.some((parent) => parent.id === value)

/** The parent a line sits under, or null for a worked-out line. */
export function parentOf(book: LineBook, id: string): ParentId | null {
  for (const parent of PARENTS)
    if (book[parent.id].some((line) => line.id === id)) return parent.id
  return null
}

function findLine(book: LineBook, id: string) {
  const parent = parentOf(book, id)
  return parent ? book[parent].find((line) => line.id === id)! : null
}

/** What the form holds: a name, a parent, and a plan for each month in
 *  FINANCE_MONTHS order, in dollars and positive whatever the parent. */
export interface LineDraft {
  label: string
  parent: ParentId
  plan: number[]
}

export function draftOf(book: LineBook, id: string): LineDraft | null {
  const parent = parentOf(book, id)
  const line = findLine(book, id)
  if (!parent || !line) return null
  return {
    label: line.label,
    parent,
    plan: FINANCE_MONTHS.map((month) => Math.abs(line.values[month.key].plan)),
  }
}

/** Spend reads negative; zero stays 0, never -0. */
const signed = (parent: ParentId, value: number) =>
  parentMeta(parent).spend && value !== 0 ? -value : value

/** The next free id for a line a person adds: line-1, line-2, ... */
function nextId(book: LineBook) {
  const taken = new Set(
    PARENTS.flatMap((parent) => book[parent.id]).map((l) => l.id)
  )
  let index = 1
  while (taken.has(`line-${index}`)) index += 1
  return `line-${index}`
}

export function addLine(book: LineBook, draft: LineDraft) {
  const id = nextId(book)
  const line: IFinanceLine = {
    id,
    label: draft.label.trim(),
    section: parentMeta(draft.parent).section,
    values: buildSeries(
      FINANCE_MONTHS.map(() => 0),
      draft.plan.map((value) => signed(draft.parent, value))
    ),
  }
  return {
    id,
    book: { ...book, [draft.parent]: [...book[draft.parent], line] },
  }
}

/** A line's new name and plan; its parent and actuals stay. */
export function updateLine(
  book: LineBook,
  id: string,
  draft: Pick<LineDraft, "label" | "plan">
): LineBook {
  const parent = parentOf(book, id)
  if (!parent) return book
  return {
    ...book,
    [parent]: book[parent].map((line) =>
      line.id === id
        ? {
            ...line,
            label: draft.label.trim(),
            values: Object.fromEntries(
              FINANCE_MONTHS.map((month, index) => [
                month.key,
                {
                  actual: line.values[month.key].actual,
                  plan: signed(parent, draft.plan[index] ?? 0),
                },
              ])
            ),
          }
        : line
    ),
  }
}

/** Takes an added line back out, for Undo. */
export function removeLine(book: LineBook, id: string): LineBook {
  const parent = parentOf(book, id)
  if (!parent) return book
  return { ...book, [parent]: book[parent].filter((line) => line.id !== id) }
}

// ── The form ──

/** Plan fields read in $ thousands, to the $10: "67.58" is $67,580. A net
 *  line's may run below zero ("-16.15"); every other line's may not. */
export function parsePlan(text: string, signed = false): number | null {
  const trimmed = text.trim().replace(/,/g, "").replace("\u2212", "-")
  if (trimmed === "") return 0
  const pattern = signed ? /^-?\d+(\.\d{1,2})?$/ : /^\d+(\.\d{1,2})?$/
  if (!pattern.test(trimmed)) return null
  const dollars = Math.round(Number(trimmed) * 1000)
  return dollars === 0 ? 0 : dollars
}

/** $67,580 as "67.58", $9,000 as "9", for a field. */
export const planText = (dollars: number) =>
  dollars === 0 ? "" : String(Number((dollars / 1000).toFixed(2)))

/** Every line's name by id, the worked-out ones included. */
function namesOf(book: LineBook): [string, string][] {
  return [
    ...PARENTS.flatMap((parent) => book[parent.id]).map(
      (line): [string, string] => [line.id, line.label]
    ),
    ...DERIVED_IDS.map((id): [string, string] => [id, derivedLabel(book, id)]),
  ]
}

const NAME_MAX = 48
const PLAN_FORMAT = "Plans are in $ thousands, to two decimals."

/** A line's name: given, short, and no other line's, worked-out ones
 *  included. A line keeps its own name on an edit. */
const nameSchema = (book: LineBook, editingId: string | null) =>
  z
    .string()
    .trim()
    .min(1, "Name the line.")
    .max(NAME_MAX, `Keep the name to ${NAME_MAX} characters.`)
    .refine(
      (label) =>
        !namesOf(book).some(
          ([id, name]) =>
            id !== editingId && name.toLowerCase() === label.toLowerCase()
        ),
      "Another line has this name."
    )

/** A plan refused: the month it is about, or none for the plan as a whole. */
interface PlanIssue {
  message: string
  month?: number
}

/** Each month whose text did not read, refused with how to write one. */
const unreadMonths = (plan: (number | null)[], message: string) =>
  plan.flatMap((value, month): PlanIssue[] =>
    value === null ? [{ message, month }] : []
  )

/** What a line's form checks, by the line it edits: a name, how its plan
 *  fields read (a net's may run below zero), and the plan they read to. */
export interface LineRules {
  name: ReturnType<typeof nameSchema>
  signed: boolean
  plan: (plan: (number | null)[]) => PlanIssue[]
}

/** A line of its own, or a new one (no id): a name, and a plan of at least
 *  one month. */
export const ownLineRules = (
  book: LineBook,
  editingId: string | null
): LineRules => ({
  name: nameSchema(book, editingId),
  signed: false,
  plan: (plan) => {
    const unread = unreadMonths(plan, PLAN_FORMAT)
    if (unread.length > 0) return unread
    return plan.every((value) => value === 0)
      ? [{ message: "Plan at least one month." }]
      : []
  },
})

/**
 * The line form, as its resolver reads it: the name, the parent and the
 * twelve plan fields as typed. A month that does not read is refused on its
 * own field; a plan refused whole, on the plan. It leaves with the plan in
 * dollars, a LineDraft.
 */
export function lineFormSchema(rules: LineRules) {
  const read = (plan: string[]) =>
    plan.map((text) => parsePlan(text, rules.signed))
  return z
    .object({
      label: rules.name,
      parent: z.enum(["income", "expenses", "funding"]),
      plan: z.array(z.string()),
    })
    .superRefine((draft, ctx) => {
      for (const issue of rules.plan(read(draft.plan)))
        ctx.addIssue({
          code: "custom",
          message: issue.message,
          path: issue.month === undefined ? ["plan"] : ["plan", issue.month],
        })
    })
    .transform((draft): LineDraft => ({
      ...draft,
      plan: read(draft.plan).map((value) => value ?? 0),
    }))
}

// ── Worked-out lines ──
// Cash's and Operating Flow's lines are made of the three parents' lines. A
// new name is kept on the book; a new plan is shared across what the line is
// made of, pro rata to each source's plan that month, so every total still
// adds up. Operating Cash Movement is a net, in less out: a change to it
// lands on collections. Opening Cash Balance is booked cash, so only its
// name changes.

export const DERIVED: Record<
  DerivedId,
  {
    /** The parent whose lines take a plan change; null where none can. */
    sources: ParentId | null
    /** A net, so its plan may read below zero. */
    net: boolean
    /** What the form says about the plan. */
    hint: string
  }
> = {
  collections: {
    sources: "income",
    net: false,
    hint: "Each month in $ thousands, shared across Income's lines by their plan.",
  },
  "operating-outflows": {
    sources: "expenses",
    net: false,
    hint: "Each month's spend in $ thousands, shared across Expenses' lines by their plan.",
  },
  "treasury-income": {
    sources: "funding",
    net: false,
    hint: "Each month in $ thousands, shared across Treasury's lines by their plan.",
  },
  "operating-cash-movement": {
    sources: "income",
    net: true,
    hint: "Each month's net in $ thousands; a change lands on Income's lines, by their plan.",
  },
  "opening-cash-balance": {
    sources: null,
    net: false,
    hint: "Booked: each month opens on the month before's close, so only the name changes.",
  },
}

const DERIVED_IDS = Object.keys(DERIVED_LABELS) as DerivedId[]

export const isDerivedId = (id: string): id is DerivedId =>
  (DERIVED_IDS as string[]).includes(id)

const sumOf = (values: number[]) =>
  values.reduce((total, value) => total + value, 0)

/** A worked-out line's name and plan as the form shows them: spend positive,
 *  a net as it nets. */
export function derivedDraftOf(lines: IFinanceLine[], id: DerivedId) {
  const line = lines
    .flatMap((parent) => parent.children ?? [])
    .find((item) => item.id === id)!
  const spend = id === "operating-outflows"
  return {
    label: line.label,
    plan: FINANCE_MONTHS.map((month) => {
      const plan = line.values[month.key].plan
      return spend && plan !== 0 ? -plan : plan
    }),
  }
}

/** An amount over weights, to the $10; the largest weight takes the rest. */
function allocate(amount: number, weights: number[]) {
  const spread = sumOf(weights) > 0 ? weights : weights.map(() => 1)
  const total = sumOf(spread)
  const shares = spread.map(
    (weight) => Math.round((amount * weight) / total / 10) * 10
  )
  shares[spread.indexOf(Math.max(...spread))] += amount - sumOf(shares)
  return shares
}

export function updateDerived(
  book: LineBook,
  lines: IFinanceLine[],
  id: DerivedId,
  draft: { label: string; plan: number[] }
): LineBook {
  const labels = { ...book.labels, [id]: draft.label.trim() }
  const sources = DERIVED[id].sources
  if (!sources) return { ...book, labels }

  const current = derivedDraftOf(lines, id).plan
  const spend = parentMeta(sources).spend
  const next = book[sources].map((line) => ({
    ...line,
    values: { ...line.values },
  }))
  FINANCE_MONTHS.forEach((month, index) => {
    const change = (draft.plan[index] ?? 0) - current[index]
    if (change === 0) return
    const shares = allocate(
      spend ? -change : change,
      next.map((line) => Math.abs(line.values[month.key].plan))
    )
    next.forEach((line, at) => {
      const plan = line.values[month.key].plan + shares[at]
      line.values[month.key] = {
        ...line.values[month.key],
        plan: plan === 0 ? 0 : plan,
      }
    })
  })
  return { ...book, [sources]: next, labels }
}

/** What a worked-out line's edit can touch, to put back on Undo. */
export function snapshotOf(book: LineBook, id: DerivedId) {
  const sources = DERIVED[id].sources
  return {
    labels: book.labels,
    sources,
    values: new Map(
      sources ? book[sources].map((line) => [line.id, line.values]) : []
    ),
  }
}

export function restoreSnapshot(
  book: LineBook,
  snapshot: ReturnType<typeof snapshotOf>
): LineBook {
  const { sources, values, labels } = snapshot
  if (!sources) return { ...book, labels }
  return {
    ...book,
    labels,
    [sources]: book[sources].map((line) =>
      values.has(line.id) ? { ...line, values: values.get(line.id)! } : line
    ),
  }
}

/** A worked-out line: a name, and a plan only where it has sources. */
export function derivedLineRules(
  book: LineBook,
  lines: IFinanceLine[],
  id: DerivedId
): LineRules {
  const { sources, net } = DERIVED[id]
  return {
    name: nameSchema(book, id),
    signed: net,
    plan: (plan) => {
      if (!sources) return []
      const unread = unreadMonths(
        plan,
        net
          ? "Plans are in $ thousands, to two decimals, below zero with a minus."
          : PLAN_FORMAT
      )
      if (unread.length > 0 || !net) return unread
      // A net's change lands on collections, which cannot plan below $0.
      const current = derivedDraftOf(lines, id).plan
      const income = lines.find((line) => line.id === "income")!
      return FINANCE_MONTHS.flatMap((month, index): PlanIssue[] => {
        const change = (plan[index] ?? 0) - current[index]
        return income.values[month.key].plan + change < 0
          ? [
              {
                message: `${month.label} would plan collections below $0.`,
                month: index,
              },
            ]
          : []
      })
    },
  }
}
