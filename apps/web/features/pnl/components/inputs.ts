import {
  isForecastMonth,
  LINES,
  MONTHS,
  SECTION_BY_ID,
  type Confidence,
  type Line,
  type Note,
  type SectionId,
  type StatementInputs,
} from "./data"

/** What the line form hands back, for a new line or a saved one. */
export interface LineValues {
  label: string
  section: SectionId
  ownerId: string
  contra: boolean
  /** October to December, $k. */
  forecast: [number, number, number]
  confidence: Confidence
}

const patchLine = (
  inputs: StatementInputs,
  id: string,
  patch: (line: Line) => Line
): StatementInputs => ({
  ...inputs,
  lines: inputs.lines.map((line) => (line.id === id ? patch(line) : line)),
})

/** One open month's forecast; closed months never take a write. */
export function writeForecast(
  inputs: StatementInputs,
  id: string,
  month: number,
  value: number
) {
  if (!isForecastMonth(month)) return inputs
  return patchLine(inputs, id, (line) => ({
    ...line,
    forecast: line.forecast.map((current, index) =>
      index === month ? Math.max(0, Math.round(value)) : current
    ),
  }))
}

export function setConfidence(
  inputs: StatementInputs,
  id: string,
  confidence: Confidence
) {
  return patchLine(inputs, id, (line) => ({ ...line, confidence }))
}

const forecastOf = (values: [number, number, number]) =>
  MONTHS.map((_, month) =>
    isForecastMonth(month)
      ? Math.max(0, Math.round(values[month - 9] ?? 0))
      : null
  )

/** A new line starts with its section's owner. */
export const ownerOfSection = (section: SectionId) =>
  SECTION_BY_ID.get(section)?.ownerId ?? "james"

/** A blank line added mid year, named in the grid: no actuals, no prior
 *  year and no budget, since the budget was approved without it. */
export function addLine(
  inputs: StatementInputs,
  id: string,
  section: SectionId
): StatementInputs {
  const line: Line = {
    id,
    section,
    label: "",
    ownerId: ownerOfSection(section),
    contra: false,
    budget: MONTHS.map(() => 0),
    actual: MONTHS.map((_, month) => (isForecastMonth(month) ? null : 0)),
    forecast: forecastOf([0, 0, 0]),
    prior: MONTHS.map(() => 0),
    confidence: "medium",
    notes: [],
    custom: true,
  }
  // A new line lands last in its section.
  const lastIndex = inputs.lines.findLastIndex(
    (item) => item.section === section
  )
  const lines = [...inputs.lines]
  lines.splice(lastIndex + 1, 0, line)
  return { ...inputs, lines }
}

export const renameLine = (
  inputs: StatementInputs,
  id: string,
  label: string
) => patchLine(inputs, id, (line) => ({ ...line, label }))

/** The budget is approved, so an edit leaves it and the actuals alone. */
export function updateLine(
  inputs: StatementInputs,
  id: string,
  values: LineValues
): StatementInputs {
  const current = inputs.lines.find((line) => line.id === id)
  if (!current) return inputs
  const next: Line = {
    ...current,
    label: values.label,
    ownerId: values.ownerId,
    section: values.section,
    contra: values.section === "revenue" && values.contra,
    forecast: forecastOf(values.forecast),
    confidence: values.confidence,
  }
  const lines = inputs.lines.filter((line) => line.id !== id)
  // A line that changes section moves to that section's end.
  const at =
    next.section === current.section
      ? inputs.lines.findIndex((line) => line.id === id)
      : lines.findLastIndex((line) => line.section === next.section) + 1
  lines.splice(at, 0, next)
  return { ...inputs, lines }
}

/** A line the New Line form filled in: a blank one, then its values. */
export const createLine = (
  inputs: StatementInputs,
  id: string,
  values: LineValues
) => updateLine(addLine(inputs, id, values.section), id, values)

export function duplicateLine(
  inputs: StatementInputs,
  id: string,
  newId: string
): StatementInputs {
  const index = inputs.lines.findIndex((line) => line.id === id)
  const source = inputs.lines[index]
  if (!source) return inputs
  const copy: Line = {
    ...source,
    id: newId,
    label: `${source.label} Copy`,
    notes: [],
    custom: true,
  }
  const lines = [...inputs.lines]
  lines.splice(index + 1, 0, copy)
  return { ...inputs, lines }
}

export function removeLine(inputs: StatementInputs, id: string) {
  return { ...inputs, lines: inputs.lines.filter((line) => line.id !== id) }
}

/** A line and where it sat, so undo puts it back in place. */
interface LineSnapshot {
  line: Line
  index: number
}

export function snapshotLine(
  inputs: StatementInputs,
  id: string
): LineSnapshot | null {
  const index = inputs.lines.findIndex((line) => line.id === id)
  const line = inputs.lines[index]
  return line ? { line, index } : null
}

export function restoreLine(
  inputs: StatementInputs,
  snapshot: LineSnapshot
): StatementInputs {
  const lines = inputs.lines.filter((line) => line.id !== snapshot.line.id)
  lines.splice(Math.min(snapshot.index, lines.length), 0, snapshot.line)
  return { ...inputs, lines }
}

const SEED_BY_ID = new Map(LINES.map((line) => [line.id, line]))

/** A demo line whose forecast, confidence or notes moved off the seed. */
export function isResettable(line: Line) {
  const seed = SEED_BY_ID.get(line.id)
  return Boolean(seed && seed !== line)
}

export function resetLine(inputs: StatementInputs, id: string) {
  const seed = SEED_BY_ID.get(id)
  return seed ? patchLine(inputs, id, () => seed) : inputs
}

export function addNote(
  inputs: StatementInputs,
  lineId: string,
  note: Note
): StatementInputs {
  return patchLine(inputs, lineId, (line) => ({
    ...line,
    notes: [...line.notes, note],
  }))
}

export function removeNote(
  inputs: StatementInputs,
  lineId: string,
  noteId: string
): StatementInputs {
  return patchLine(inputs, lineId, (line) => ({
    ...line,
    notes: line.notes.filter((note) => note.id !== noteId),
  }))
}
