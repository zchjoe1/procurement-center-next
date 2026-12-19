import {
  isForecastMonth,
  MARGIN_ROWS,
  QUARTERS,
  SECTIONS,
  type Better,
  type Line,
  type MarginId,
  type MarginRow,
  type Section,
  type SectionId,
  type StatementInputs,
} from "./data"

/** A month or quarter off by less than this many $k is never flagged. */
export const FLAG_FLOOR = 2

/** Favourable, unfavourable, or inside the tolerance. */
export type Tone = "fav" | "unfav" | "within"

interface Figures {
  /** Values as the statement shows them: contra lines read negative. */
  values: number[]
  budget: number[]
  prior: number[]
  /** The base the variances read against, budget or prior year. */
  base: number[]
  better: Better
  /** Closed actuals plus the forecast months. */
  outlook: number
  /** January to September actuals. */
  closed: number
  /** October to December forecast. */
  open: number
  budgetFy: number
  priorFy: number
  baseFy: number
  /** Outlook less base, $k. */
  variance: number
  /** Variance as a share of the base, percent; null with no base. */
  variancePct: number | null
  tone: Tone
  monthPct: (number | null)[]
  monthTones: Tone[]
  quarters: number[]
  quarterBase: number[]
  quarterTones: Tone[]
}

export interface LineFigures extends Figures {
  kind: "line"
  line: Line
}

export interface SectionFigures extends Figures {
  kind: "section"
  section: Section
  lines: LineFigures[]
  /** Lines whose owner rates the forecast low. */
  lowConfidence: number
}

export interface MarginFigures extends Figures {
  kind: "margin"
  margin: MarginRow
  /** The year's margin over net revenue, percent. */
  marginPctFy: number | null
}

export type AnyFigures = LineFigures | SectionFigures | MarginFigures

export interface ToneCount {
  fav: number
  unfav: number
  within: number
}

export interface Statement {
  lines: LineFigures[]
  lineById: Map<string, LineFigures>
  sections: SectionFigures[]
  sectionById: Map<SectionId, SectionFigures>
  margins: MarginFigures[]
  marginById: Map<MarginId, MarginFigures>
  /** Full year tones over every line, for the variance menu. */
  counts: ToneCount
}

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0)

const plus = (a: number[], b: number[]) => a.map((value, i) => value + b[i]!)
const minus = (a: number[], b: number[]) => a.map((value, i) => value - b[i]!)

/** The month a line reads: its actual while closed, its forecast after. */
function lineValue(line: Line, month: number) {
  const value = isForecastMonth(month)
    ? line.forecast[month]
    : line.actual[month]
  return value ?? 0
}

function toneOf(
  diff: number,
  base: number,
  better: Better,
  tolerance: number
): { pct: number | null; tone: Tone } {
  const pct =
    base === 0 ? (diff === 0 ? 0 : null) : (diff / Math.abs(base)) * 100
  if (pct !== null && Math.abs(pct) <= tolerance) return { pct, tone: "within" }
  if (diff === 0) return { pct, tone: "within" }
  const good = better === "up" ? diff > 0 : diff < 0
  return { pct, tone: good ? "fav" : "unfav" }
}

function figuresOf(
  values: number[],
  budget: number[],
  prior: number[],
  better: Better,
  inputs: StatementInputs
): Figures {
  const base = inputs.compare === "budget" ? budget : prior
  const read = (diff: number, against: number) =>
    toneOf(diff, against, better, inputs.tolerance)
  // A month flags only when it is off by the share and by the floor.
  const months = values.map((value, month) => {
    const diff = value - base[month]!
    const reading = read(diff, base[month]!)
    return Math.abs(diff) < FLAG_FLOOR
      ? { ...reading, tone: "within" as Tone }
      : reading
  })
  const closed = sum(values.filter((_, month) => !isForecastMonth(month)))
  const outlook = sum(values)
  const baseFy = sum(base)
  const fy = read(outlook - baseFy, baseFy)
  const quarters = QUARTERS.map((quarter) =>
    sum(quarter.months.map((month) => values[month]!))
  )
  const quarterBase = QUARTERS.map((quarter) =>
    sum(quarter.months.map((month) => base[month]!))
  )
  return {
    values,
    budget,
    prior,
    base,
    better,
    outlook,
    closed,
    open: outlook - closed,
    budgetFy: sum(budget),
    priorFy: sum(prior),
    baseFy,
    variance: outlook - baseFy,
    variancePct: fy.pct,
    tone: fy.tone,
    monthPct: months.map((item) => item.pct),
    monthTones: months.map((item) => item.tone),
    quarters,
    quarterBase,
    quarterTones: quarters.map((value, index) => {
      const diff = value - quarterBase[index]!
      return Math.abs(diff) < FLAG_FLOOR
        ? "within"
        : read(diff, quarterBase[index]!).tone
    }),
  }
}

const signed = (line: Line, values: number[]) =>
  line.contra ? values.map((value) => -value) : values

export function computeStatement(inputs: StatementInputs): Statement {
  const lines: LineFigures[] = inputs.lines.map((line) => {
    const section = SECTIONS.find((item) => item.id === line.section)
    const values = line.budget.map((_, month) => lineValue(line, month))
    return {
      kind: "line",
      line,
      ...figuresOf(
        signed(line, values),
        signed(line, line.budget),
        signed(line, line.prior),
        line.contra ? "up" : (section?.better ?? "down"),
        inputs
      ),
    }
  })

  const zero = () => line12(0)
  const sections: SectionFigures[] = SECTIONS.map((section) => {
    const members = lines.filter((item) => item.line.section === section.id)
    const total = (key: "values" | "budget" | "prior") =>
      members.reduce((acc, item) => plus(acc, item[key]), zero())
    return {
      kind: "section",
      section,
      lines: members,
      lowConfidence: members.filter((item) => item.line.confidence === "low")
        .length,
      ...figuresOf(
        total("values"),
        total("budget"),
        total("prior"),
        section.better,
        inputs
      ),
    }
  })
  const sectionById = new Map(sections.map((item) => [item.section.id, item]))
  const of = (id: SectionId) => sectionById.get(id)!

  const revenue = of("revenue")
  const marginSeries = (key: "values" | "budget" | "prior") => {
    const gross = minus(revenue[key], of("cogs")[key])
    const contribution = minus(
      minus(gross, of("fulfilment")[key]),
      of("marketing")[key]
    )
    const operating = minus(contribution, of("opex")[key])
    return { gross, contribution, operating }
  }
  const series = {
    values: marginSeries("values"),
    budget: marginSeries("budget"),
    prior: marginSeries("prior"),
  }
  const share = (value: number, over: number) =>
    over === 0 ? null : (value / over) * 100
  const margins: MarginFigures[] = MARGIN_ROWS.map((margin) => {
    const figures = figuresOf(
      series.values[margin.id],
      series.budget[margin.id],
      series.prior[margin.id],
      "up",
      inputs
    )
    return {
      kind: "margin",
      margin,
      marginPctFy: share(figures.outlook, revenue.outlook),
      ...figures,
    }
  })

  const counts: ToneCount = { fav: 0, unfav: 0, within: 0 }
  for (const item of lines) counts[item.tone] += 1

  return {
    lines,
    lineById: new Map(lines.map((item) => [item.line.id, item])),
    sections,
    sectionById,
    margins,
    marginById: new Map(margins.map((item) => [item.margin.id, item])),
    counts,
  }
}

/** Twelve months of one value. */
const line12 = (value: number) => Array.from({ length: 12 }, () => value)

export const labelOf = (figures: AnyFigures) =>
  figures.kind === "line"
    ? figures.line.label
    : figures.kind === "section"
      ? figures.section.label
      : figures.margin.label
