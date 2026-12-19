import {
  DEFAULT_INPUTS,
  type ExpenseBasis,
  type ExpenseLine,
  type IncomeBasis,
  type IncomeLine,
  type ProFormaInputs,
} from "./data"
import type { ProForma } from "./model"
import type { IncomeKind, InputTarget, ListKind, ListTarget } from "./rows"

/** What every line list shares, whatever its basis reads. */
type BaseLine = { id: string; label: string; amount: number; custom: boolean }

/** One edit run over whichever line list a kind names. */
function editLines(
  inputs: ProFormaInputs,
  kind: ListKind,
  edit: <T extends BaseLine>(lines: T[]) => T[]
): ProFormaInputs {
  switch (kind) {
    case "income":
      return { ...inputs, incomes: edit(inputs.incomes) }
    case "expense":
      return { ...inputs, expenses: edit(inputs.expenses) }
    case "cash":
      return { ...inputs, cashLines: edit(inputs.cashLines) }
    case "return":
      return { ...inputs, returnLines: edit(inputs.returnLines) }
  }
}

/** Monthly or yearly lists, for writes that set an income basis. */
function editIncomeLines(
  inputs: ProFormaInputs,
  kind: IncomeKind,
  edit: (lines: IncomeLine[]) => IncomeLine[]
): ProFormaInputs {
  if (kind === "income") return { ...inputs, incomes: edit(inputs.incomes) }
  if (kind === "cash") return { ...inputs, cashLines: edit(inputs.cashLines) }
  return { ...inputs, returnLines: edit(inputs.returnLines) }
}

function incomeLines(inputs: ProFormaInputs, kind: IncomeKind) {
  if (kind === "income") return inputs.incomes
  return kind === "cash" ? inputs.cashLines : inputs.returnLines
}

/** One input cell's new value: an amount, or a fraction for rates. */
export function writeInput(
  inputs: ProFormaInputs,
  target: InputTarget,
  value: number
): ProFormaInputs {
  switch (target.kind) {
    case "growth":
      return { ...inputs, growth: { ...inputs.growth, [target.key]: value } }
    case "rent":
      return { ...inputs, rent: { ...inputs.rent, amount: value } }
    case "vacancy":
      return { ...inputs, vacancyRate: value }
    default:
      return editLines(inputs, target.kind, (lines) =>
        lines.map((line) =>
          line.id === target.id ? { ...line, amount: value } : line
        )
      )
  }
}

export function renameLine(
  inputs: ProFormaInputs,
  target: ListTarget,
  label: string
): ProFormaInputs {
  return editLines(inputs, target.kind, (lines) =>
    lines.map((line) => (line.id === target.id ? { ...line, label } : line))
  )
}

/** Switching basis keeps the line's year one figure, so totals hold. */
export function setExpenseBasis(
  inputs: ProFormaInputs,
  model: ProForma,
  id: string,
  basis: ExpenseBasis
): ProFormaInputs {
  const yearOne = model.expenses[id]?.years[0] ?? 0
  const rent = model.netRent.years[0] ?? 0
  const amount =
    basis === "annual"
      ? Math.round(yearOne)
      : basis === "monthly"
        ? Math.round(yearOne / 12)
        : rent > 0
          ? Number((yearOne / rent).toFixed(6))
          : 0
  return {
    ...inputs,
    expenses: inputs.expenses.map((line) =>
      line.id === id ? { ...line, basis, amount } : line
    ),
  }
}

export function addLine(
  inputs: ProFormaInputs,
  kind: ListKind,
  id: string,
  label: string,
  amount: number,
  basis: string | null
): ProFormaInputs {
  if (kind === "expense") {
    const line: ExpenseLine = {
      id,
      label,
      basis: toExpenseBasis(basis),
      amount,
      custom: true,
    }
    return { ...inputs, expenses: [...inputs.expenses, line] }
  }
  const line: IncomeLine = {
    id,
    label,
    basis: toIncomeBasis(basis),
    amount,
    custom: true,
  }
  return editIncomeLines(inputs, kind, (lines) => [...lines, line])
}

const EXPENSE_BASES: ExpenseBasis[] = ["annual", "monthly", "rent"]

/** A basis string from a form or a picker, read as an expense basis. */
export function toExpenseBasis(basis: string | null): ExpenseBasis {
  return EXPENSE_BASES.find((item) => item === basis) ?? "annual"
}

export function toIncomeBasis(basis: string | null): IncomeBasis {
  return basis === "annual" ? "annual" : "monthly"
}

/** Monthly and yearly amounts convert, so year one never moves. */
export function setIncomeBasis(
  inputs: ProFormaInputs,
  target: InputTarget,
  basis: IncomeBasis
): ProFormaInputs {
  const convert = (from: IncomeBasis, amount: number) =>
    from === basis ? amount : basis === "annual" ? amount * 12 : amount / 12
  if (target.kind === "rent")
    return {
      ...inputs,
      rent: { basis, amount: convert(inputs.rent.basis, inputs.rent.amount) },
    }
  if (!isIncomeKind(target.kind) || !("id" in target)) return inputs
  return editIncomeLines(inputs, target.kind, (lines) =>
    lines.map((line) =>
      line.id === target.id
        ? { ...line, basis, amount: convert(line.basis, line.amount) }
        : line
    )
  )
}

/** The sheet's basis as typed, with no conversion: its amount follows. */
export function applyBasis(
  inputs: ProFormaInputs,
  target: InputTarget,
  basis: string
): ProFormaInputs {
  if (target.kind === "rent")
    return { ...inputs, rent: { ...inputs.rent, basis: toIncomeBasis(basis) } }
  if (target.kind === "expense") {
    const next = toExpenseBasis(basis)
    return {
      ...inputs,
      expenses: inputs.expenses.map((line) =>
        line.id === target.id ? { ...line, basis: next } : line
      ),
    }
  }
  if (!isIncomeKind(target.kind) || !("id" in target)) return inputs
  const next = toIncomeBasis(basis)
  return editIncomeLines(inputs, target.kind, (lines) =>
    lines.map((line) =>
      line.id === target.id ? { ...line, basis: next } : line
    )
  )
}

const isIncomeKind = (kind: InputTarget["kind"]): kind is IncomeKind =>
  kind === "income" || kind === "cash" || kind === "return"

/** The copy lands right under its source line. */
export function duplicateLine(
  inputs: ProFormaInputs,
  target: ListTarget,
  id: string
): ProFormaInputs {
  return editLines(inputs, target.kind, (lines) => {
    const at = lines.findIndex((line) => line.id === target.id)
    if (at < 0) return lines
    const source = lines[at]
    const copy = { ...source, id, label: `${source.label} Copy`, custom: true }
    return [...lines.slice(0, at + 1), copy, ...lines.slice(at + 1)]
  })
}

export function removeLine(
  inputs: ProFormaInputs,
  target: ListTarget
): ProFormaInputs {
  return editLines(inputs, target.kind, (lines) =>
    lines.filter((line) => line.id !== target.id)
  )
}

/** Back to the demo deal's figure for a catalog line. */
export function resetLine(
  inputs: ProFormaInputs,
  target: InputTarget
): ProFormaInputs {
  switch (target.kind) {
    case "growth":
      return writeInput(inputs, target, DEFAULT_INPUTS.growth[target.key])
    case "rent":
      return { ...inputs, rent: { ...DEFAULT_INPUTS.rent } }
    case "vacancy":
      return writeInput(inputs, target, DEFAULT_INPUTS.vacancyRate)
    case "income": {
      const source = DEFAULT_INPUTS.incomes.find((l) => l.id === target.id)
      if (!source) return inputs
      return {
        ...inputs,
        incomes: inputs.incomes.map((line) =>
          line.id === target.id ? { ...source } : line
        ),
      }
    }
    case "expense": {
      const source = DEFAULT_INPUTS.expenses.find((l) => l.id === target.id)
      if (!source) return inputs
      return {
        ...inputs,
        expenses: inputs.expenses.map((line) =>
          line.id === target.id ? { ...source } : line
        ),
      }
    }
    // Cash and return lines are all user added, with no demo figure.
    default:
      return inputs
  }
}

/** What one line looked like, so an undo restores it and nothing else. */
type LineSnapshot =
  | { kind: "value"; value: number }
  | { kind: "rent"; rent: ProFormaInputs["rent"] }
  | { kind: IncomeKind; line: IncomeLine; index: number }
  | { kind: "expense"; line: ExpenseLine; index: number }

export function snapshotLine(
  inputs: ProFormaInputs,
  target: InputTarget
): LineSnapshot | null {
  switch (target.kind) {
    case "growth":
      return { kind: "value", value: inputs.growth[target.key] }
    case "rent":
      return { kind: "rent", rent: inputs.rent }
    case "vacancy":
      return { kind: "value", value: inputs.vacancyRate }
    case "expense": {
      const index = inputs.expenses.findIndex((l) => l.id === target.id)
      return index < 0
        ? null
        : { kind: "expense", line: inputs.expenses[index], index }
    }
    default: {
      const lines = incomeLines(inputs, target.kind)
      const index = lines.findIndex((l) => l.id === target.id)
      return index < 0 ? null : { kind: target.kind, line: lines[index], index }
    }
  }
}

/** Puts a line back as it was: in place when present, at its old slot if removed. */
export function restoreLine(
  inputs: ProFormaInputs,
  target: InputTarget,
  snapshot: LineSnapshot
): ProFormaInputs {
  if (snapshot.kind === "value")
    return writeInput(inputs, target, snapshot.value)
  if (snapshot.kind === "rent") return { ...inputs, rent: snapshot.rent }
  const put = <T extends BaseLine>(lines: T[], item: T) => {
    const rest = lines.filter((l) => l.id !== item.id)
    const at = Math.min(snapshot.index, rest.length)
    return [...rest.slice(0, at), item, ...rest.slice(at)]
  }
  if (snapshot.kind === "expense")
    return { ...inputs, expenses: put(inputs.expenses, snapshot.line) }
  const { line } = snapshot
  return editIncomeLines(inputs, snapshot.kind, (lines) => put(lines, line))
}
