import { describe, expect, it } from "vitest"

import {
  addLine,
  derivedDraftOf,
  derivedLineRules,
  draftOf,
  lineFormSchema,
  ownLineRules,
  parentOf,
  parsePlan,
  planText,
  removeLine,
  restoreSnapshot,
  snapshotOf,
  updateDerived,
  updateLine,
  type LineRules,
} from "./book"
import {
  buildTreasuryLines,
  FINANCE_MONTHS,
  SEED_BOOK,
  type IFinanceLine,
  type LineBook,
} from "./data"

const OCT = "2026-10"
const lineOf = (lines: IFinanceLine[], id: string) =>
  lines.find((line) => line.id === id)!

/** The first message for the name and for the plan under a line's rules,
 *  what the form shows first for each. */
function ruleErrors(
  rules: LineRules,
  draft: { label: string; plan: (number | null)[] }
) {
  const errors: Partial<Record<"label" | "plan", string>> = {}
  const name = rules.name.safeParse(draft.label)
  if (!name.success) errors.label = name.error.issues[0].message
  const [plan] = rules.plan(draft.plan)
  if (plan) errors.plan = plan.message
  return errors
}

describe("Cash flow line book", () => {
  it("adds a planned line with no actuals, spend reading negative", () => {
    const { id, book } = addLine(SEED_BOOK, {
      label: "  Contractors ",
      parent: "expenses",
      plan: FINANCE_MONTHS.map(() => 5000),
    })
    const line = book.expenses.find((item) => item.id === id)!

    expect(id).toBe("line-1")
    expect(parentOf(book, id)).toBe("expenses")
    expect(line.label).toBe("Contractors")
    expect(line.section).toBe("operating")
    for (const month of FINANCE_MONTHS) {
      expect(line.values[month.key]).toEqual({ actual: 0, plan: -5000 })
    }
    expect(addLine(book, { ...draftOf(book, id)!, label: "More" }).id).toBe(
      "line-2"
    )
  })

  // The new plan reaches every total it rolls into; booked cash stays.
  it("moves plans through Expenses, Operating Flow and Cash, not actuals", () => {
    const before = buildTreasuryLines(SEED_BOOK)
    const { book } = addLine(SEED_BOOK, {
      label: "Contractors",
      parent: "expenses",
      plan: FINANCE_MONTHS.map(() => 5000),
    })
    const after = buildTreasuryLines(book)

    for (const id of ["expenses", "burn", "cash"]) {
      expect(lineOf(after, id).values[OCT].plan).toBe(
        lineOf(before, id).values[OCT].plan - 5000
      )
      expect(lineOf(after, id).values[OCT].actual).toBe(
        lineOf(before, id).values[OCT].actual
      )
    }
    expect(lineOf(after, "income").values[OCT]).toEqual(
      lineOf(before, "income").values[OCT]
    )
  })

  it("edits a line's name and plan, keeping its parent and actuals", () => {
    const draft = draftOf(SEED_BOOK, "payroll")!
    const plan = [...draft.plan]
    plan[11] = 80_000
    const book = updateLine(SEED_BOOK, "payroll", {
      label: "Payroll",
      plan,
    })
    const line = book.expenses.find((item) => item.id === "payroll")!
    const seed = SEED_BOOK.expenses.find((item) => item.id === "payroll")!

    expect(draft.parent).toBe("expenses")
    expect(draft.plan[11]).toBe(85_200)
    expect(line.label).toBe("Payroll")
    expect(line.values[OCT]).toEqual({
      actual: seed.values[OCT].actual,
      plan: -80_000,
    })
    expect(line.values["2026-09"]).toEqual(seed.values["2026-09"])
  })

  it("takes an added line back out", () => {
    const { id, book } = addLine(SEED_BOOK, {
      label: "Grants",
      parent: "funding",
      plan: FINANCE_MONTHS.map((_, index) => (index === 11 ? 25_000 : 0)),
    })

    expect(book.funding.map((line) => line.id)).toEqual(["interest", id])
    expect(removeLine(book, id)).toEqual(SEED_BOOK)
  })

  it("reads plan fields in $ thousands, to the $10", () => {
    expect(parsePlan("67.58")).toBe(67_580)
    expect(parsePlan("1,200")).toBe(1_200_000)
    expect(parsePlan("  ")).toBe(0)
    expect(parsePlan("-3")).toBeNull()
    expect(parsePlan("4.567")).toBeNull()
    expect(parsePlan("abc")).toBeNull()
    expect(planText(67_580)).toBe("67.58")
    expect(planText(9_000)).toBe("9")
    expect(planText(0)).toBe("")
  })

  it("asks for a name of its own and a plan", () => {
    const zero = FINANCE_MONTHS.map(() => 0)

    expect(
      ruleErrors(ownLineRules(SEED_BOOK, null), { label: " ", plan: zero })
    ).toEqual({
      label: "请填写批次名称。",
      plan: "至少填写一个月的目标。",
    })
    expect(
      ruleErrors(ownLineRules(SEED_BOOK, null), {
        label: "中碳锰铁",
        plan: [1000, ...zero.slice(1)],
      })
    ).toEqual({ label: "已有同名批次线。" })
    // A line keeps its own name on an edit.
    expect(
      ruleErrors(ownLineRules(SEED_BOOK, "payroll"), {
        label: "中碳锰铁",
        plan: [1000, ...zero.slice(1)],
      })
    ).toEqual({})
    expect(
      ruleErrors(ownLineRules(SEED_BOOK, null), {
        label: "Contractors",
        plan: [null, ...zero.slice(1)],
      })
    ).toEqual({ plan: "目标按千批填写，最多两位小数。" })
  })
})

describe("Cash flow worked-out lines", () => {
  const lines = buildTreasuryLines(SEED_BOOK)
  const plansOf = (book: LineBook, parent: "income" | "expenses") =>
    book[parent].map((line) => line.values[OCT].plan)

  it("shares a new outflow plan across Expenses' lines by their plan", () => {
    const draft = derivedDraftOf(lines, "operating-outflows")
    expect(draft.plan[11]).toBe(137_000)
    const plan = [...draft.plan]
    plan[11] = 140_000
    const book = updateDerived(SEED_BOOK, lines, "operating-outflows", {
      label: draft.label,
      plan,
    })

    // Payroll 85.2 of 137 takes 1,860 of 3,000 (its 1,870 less the rest).
    expect(plansOf(book, "expenses")).toEqual([
      -87_060, -21_460, -9_200, -22_280, 0,
    ])
    expect(lineOf(buildTreasuryLines(book), "expenses").values[OCT]).toEqual({
      actual: lineOf(lines, "expenses").values[OCT].actual,
      plan: -140_000,
    })
    // The other months are as they were.
    expect(book.expenses[0].values["2026-09"]).toEqual(
      SEED_BOOK.expenses[0].values["2026-09"]
    )
  })

  // A net's change lands on collections, so Operating Flow and Cash's plan
  // follow and spend stays.
  it("lands a change to the operating net on Income's lines", () => {
    const draft = derivedDraftOf(lines, "operating-cash-movement")
    expect(draft.plan[11]).toBe(-16_000)
    const plan = [...draft.plan]
    plan[11] = -10_000
    const book = updateDerived(SEED_BOOK, lines, "operating-cash-movement", {
      label: draft.label,
      plan,
    })
    const after = buildTreasuryLines(book)

    expect(lineOf(after, "income").values[OCT].plan).toBe(
      lineOf(lines, "income").values[OCT].plan + 6_000
    )
    expect(plansOf(book, "expenses")).toEqual(plansOf(SEED_BOOK, "expenses"))
    expect(lineOf(after, "burn").values[OCT].plan).toBe(-10_000)
  })

  it("renames a balance, and Undo restores what an edit touched", () => {
    const renamed = updateDerived(SEED_BOOK, lines, "opening-cash-balance", {
      label: "月初在库批次",
      plan: derivedDraftOf(lines, "opening-cash-balance").plan,
    })
    expect(
      buildTreasuryLines(renamed)
        .find((line) => line.id === "cash")!
        .children!.map((line) => line.label)
    ).toEqual([
      "月初在库批次",
      "本期检测变动",
      "复检合格",
    ])
    expect(renamed.expenses).toBe(SEED_BOOK.expenses)

    const snapshot = snapshotOf(SEED_BOOK, "collections")
    const shared = updateDerived(SEED_BOOK, lines, "collections", {
      label: "合格批次回补",
      plan: derivedDraftOf(lines, "collections").plan.map((v) => v + 1_000),
    })
    expect(restoreSnapshot(shared, snapshot)).toEqual(SEED_BOOK)
  })

  it("keeps collections at $0 or more, and names unique across all lines", () => {
    const draft = derivedDraftOf(lines, "operating-cash-movement")
    const plan: (number | null)[] = [...draft.plan]
    plan[11] = -200_000
    expect(
      ruleErrors(
        derivedLineRules(SEED_BOOK, lines, "operating-cash-movement"),
        {
          label: draft.label,
          plan,
        }
      )
    ).toEqual({ plan: "2026年10月 会使合格批次目标低于 0 批。" })
    expect(
      ruleErrors(derivedLineRules(SEED_BOOK, lines, "collections"), {
        label: "中碳锰铁",
        plan: derivedDraftOf(lines, "collections").plan,
      })
    ).toEqual({ label: "已有同名批次线。" })
    // An own line may not take a worked-out line's name either.
    expect(
      ruleErrors(ownLineRules(SEED_BOOK, null), {
        label: "复检合格",
        plan: [1000, ...FINANCE_MONTHS.slice(1).map(() => 0)],
      })
    ).toEqual({ label: "已有同名批次线。" })
    expect(parsePlan("-16.15", true)).toBe(-16_150)
    expect(parsePlan("−16", true)).toBe(-16_000)
    expect(parsePlan("-16.15")).toBeNull()
  })
})

describe("Cash flow line form schema", () => {
  const lines = buildTreasuryLines(SEED_BOOK)
  const blank = FINANCE_MONTHS.map(() => "")
  const issuesOf = (result: { error?: { issues: unknown[] } }) =>
    (result.error?.issues ?? []).map((issue) => {
      const { path, message } = issue as { path: unknown[]; message: string }
      return [path.join("."), message]
    })

  // The form's resolver reads these: the name's message on the name, each
  // month that does not read on its own field, a plan refused whole on the
  // plan.
  it("refuses on the field each rule is about", () => {
    const schema = lineFormSchema(ownLineRules(SEED_BOOK, null))
    const plan = [...blank]
    plan[3] = "4.567"
    plan[11] = "abc"

    expect(
      issuesOf(schema.safeParse({ label: " ", parent: "expenses", plan }))
    ).toEqual([
      ["label", "请填写批次名称。"],
      ["plan.3", "目标按千批填写，最多两位小数。"],
      ["plan.11", "目标按千批填写，最多两位小数。"],
    ])
    expect(
      issuesOf(
        schema.safeParse({
          label: "Contractors",
          parent: "expenses",
          plan: blank,
        })
      )
    ).toEqual([["plan", "至少填写一个月的目标。"]])
  })

  it("leaves with the name trimmed and the plan in dollars", () => {
    const schema = lineFormSchema(ownLineRules(SEED_BOOK, null))
    const plan = [...blank]
    plan[11] = "67.58"

    expect(
      schema.parse({ label: "  Contractors ", parent: "income", plan })
    ).toEqual({
      label: "Contractors",
      parent: "income",
      plan: [...FINANCE_MONTHS.slice(1).map(() => 0), 67_580],
    })
  })

  it("refuses each month a net would plan collections below $0 in", () => {
    const rules = derivedLineRules(SEED_BOOK, lines, "operating-cash-movement")
    const plan = derivedDraftOf(lines, "operating-cash-movement").plan.map(
      planText
    )
    plan[10] = "-200"
    plan[11] = "-200"

    expect(
      issuesOf(
        lineFormSchema(rules).safeParse({
          label: "本期检测变动",
          parent: "expenses",
          plan,
        })
      )
    ).toEqual([
      ["plan.10", "2026年9月 会使合格批次目标低于 0 批。"],
      ["plan.11", "2026年10月 会使合格批次目标低于 0 批。"],
    ])
    // The draft check keeps the first, as before.
    expect(
      ruleErrors(
        derivedLineRules(SEED_BOOK, lines, "operating-cash-movement"),
        {
          label: "本期检测变动",
          plan: plan.map((text) => parsePlan(text, true)),
        }
      )
    ).toEqual({ plan: "2026年9月 会使合格批次目标低于 0 批。" })
  })

  // Booked cash has no plan to check: only its name is.
  it("checks only the name of a balance", () => {
    const rules = derivedLineRules(SEED_BOOK, lines, "opening-cash-balance")

    expect(
      lineFormSchema(rules).safeParse({
        label: "月初在库批次",
        parent: "expenses",
        plan: blank.map(() => "abc"),
      }).success
    ).toBe(true)
  })
})
