import type {
  ExpenseBasis,
  GrowthRates,
  IncomeBasis,
  ProFormaInputs,
} from "./data"
import type { ProForma } from "./model"

export type SectionId =
  "growth" | "revenue" | "expense" | "noi" | "cash" | "returns"

/** Lines read monthly or yearly; expenses add a share of rent. */
export type IncomeKind = "income" | "cash" | "return"

/** Line lists the user can rename, add to and remove from. */
export type ListKind = IncomeKind | "expense"

/** What a row's Monthly cell writes; absent on derived rows. */
export type InputTarget =
  | { kind: "growth"; key: keyof GrowthRates }
  | { kind: "rent" }
  | { kind: "vacancy" }
  | { kind: ListKind; id: string }

export type ListTarget = Extract<InputTarget, { id: string }>

export const isListTarget = (target?: InputTarget): target is ListTarget =>
  target !== undefined && "id" in target

export type Unit = "amount" | "percent"

export interface GridRow {
  id: string
  section: SectionId
  /** Section parents carry the section total; lines sit under them. */
  level: "section" | "line" | "filler"
  label: string
  /** The total a section row shows, named after its title. */
  totalLabel?: string
  basis?: string
  /** Expense lines pick their basis in the Basis column. */
  expenseBasis?: ExpenseBasis
  /** Income lines pick monthly or yearly amounts. */
  incomeBasis?: IncomeBasis
  /** Debt service picks its loan term. */
  loanTerm?: number
  input?: InputTarget
  /** Monthly column figure: an amount, or a rate for percent inputs. */
  monthly: number | null
  monthlyUnit: Unit
  years: number[]
  unit: Unit
  /** Negative results read red: cash flow and returns. */
  signed?: boolean
  emphasis?: boolean
  /** Added by the user, so it can be renamed, duplicated and removed. */
  custom?: boolean
  subRows?: GridRow[]
}

interface RowsView {
  showGrowth: boolean
  showReturns: boolean
}

export const SECTION_ROW_ID: Record<SectionId, string> = {
  growth: "section-growth",
  revenue: "section-revenue",
  expense: "section-expense",
  noi: "section-noi",
  cash: "section-cash",
  returns: "section-returns",
}

const BASIS_LABEL: Record<ExpenseBasis, string> = {
  annual: "Annual",
  monthly: "Monthly",
  rent: "% of Subs",
}

const line = (
  row: Omit<GridRow, "level" | "monthlyUnit" | "unit"> &
    Partial<Pick<GridRow, "monthlyUnit" | "unit">>
): GridRow => ({ level: "line", monthlyUnit: "amount", unit: "amount", ...row })

export function buildRows(
  inputs: ProFormaInputs,
  model: ProForma,
  view: RowsView
): GridRow[] {
  const rows: GridRow[] = []

  if (view.showGrowth) {
    const growth = (
      id: string,
      label: string,
      key: keyof GrowthRates,
      years: number[]
    ) =>
      line({
        id,
        section: "growth",
        label,
        basis: "Yearly",
        input: { kind: "growth", key },
        monthly: inputs.growth[key],
        monthlyUnit: "percent",
        years,
        unit: "percent",
      })
    rows.push({
      id: SECTION_ROW_ID.growth,
      section: "growth",
      level: "section",
      label: "Growth Rates",
      monthly: null,
      monthlyUnit: "amount",
      years: [],
      unit: "amount",
      subRows: [
        growth(
          "growth-revenue",
          "Revenue Growth",
          "revenue",
          model.growth.revenue
        ),
        growth(
          "growth-expense",
          "Expense Growth",
          "expense",
          model.growth.expense
        ),
        growth(
          "growth-appreciation",
          "Appreciation Rate",
          "appreciation",
          model.growth.appreciation
        ),
      ],
    })
  }

  rows.push({
    id: SECTION_ROW_ID.revenue,
    section: "revenue",
    level: "section",
    label: "Revenues",
    totalLabel: "Net Revenue",
    monthly: model.grossIncome.monthly,
    monthlyUnit: "amount",
    years: model.grossIncome.years,
    unit: "amount",
    subRows: [
      line({
        id: "rent",
        section: "revenue",
        label: "Subscriptions",
        incomeBasis: inputs.rent.basis,
        input: { kind: "rent" },
        monthly: inputs.rent.amount,
        years: model.rent.years,
      }),
      line({
        id: "vacancy",
        section: "revenue",
        label: "Churn",
        basis: "% Gross Subs",
        input: { kind: "vacancy" },
        monthly: inputs.vacancyRate,
        monthlyUnit: "percent",
        years: model.vacancy.years,
      }),
      line({
        id: "effective-rent",
        section: "revenue",
        label: "Net Subscriptions",
        monthly: model.netRent.monthly,
        years: model.netRent.years,
        emphasis: true,
      }),
      ...inputs.incomes.map((income) =>
        line({
          id: income.id,
          section: "revenue",
          label: income.label,
          incomeBasis: income.basis,
          input: { kind: "income", id: income.id },
          monthly: income.amount,
          years: model.incomes[income.id]?.years ?? [],
          custom: income.custom,
        })
      ),
    ],
  })

  rows.push({
    id: SECTION_ROW_ID.expense,
    section: "expense",
    level: "section",
    label: "Expenses",
    totalLabel: "Total Expenses",
    monthly: model.totalExpenses.monthly,
    monthlyUnit: "amount",
    years: model.totalExpenses.years,
    unit: "amount",
    subRows: inputs.expenses.map((expense) =>
      line({
        id: expense.id,
        section: "expense",
        label: expense.label,
        basis: BASIS_LABEL[expense.basis],
        expenseBasis: expense.basis,
        input: { kind: "expense", id: expense.id },
        monthly: expense.amount,
        monthlyUnit: expense.basis === "rent" ? "percent" : "amount",
        years: model.expenses[expense.id]?.years ?? [],
        custom: expense.custom,
      })
    ),
  })

  rows.push({
    id: SECTION_ROW_ID.noi,
    section: "noi",
    level: "section",
    label: "EBITDA",
    monthly: model.noi.monthly,
    monthlyUnit: "amount",
    years: model.noi.years,
    unit: "amount",
    signed: true,
  })

  rows.push({
    id: SECTION_ROW_ID.cash,
    section: "cash",
    level: "section",
    label: "Cash Flow",
    totalLabel: "Net Cash Flow",
    monthly: model.cashFlow.monthly,
    monthlyUnit: "amount",
    years: model.cashFlow.years,
    unit: "amount",
    signed: true,
    subRows: [
      line({
        id: "cash-available",
        section: "cash",
        label: "Cash Available",
        monthly: model.noi.monthly,
        years: model.noi.years,
      }),
      line({
        id: "debt-service",
        section: "cash",
        label: "Debt Service",
        loanTerm: inputs.deal.termYears,
        monthly: -(model.debtService.monthly ?? 0),
        years: model.debtService.years.map((value) => -value),
      }),
      ...inputs.cashLines.map((item) =>
        line({
          id: item.id,
          section: "cash",
          label: item.label,
          incomeBasis: item.basis,
          input: { kind: "cash", id: item.id },
          monthly: item.amount,
          years: model.cashLines[item.id]?.years ?? [],
          signed: true,
          custom: item.custom,
        })
      ),
      line({
        id: "cash-roi",
        section: "cash",
        label: "Cash ROI",
        basis: "On Cash In",
        monthly: null,
        years: model.cashRoi,
        unit: "percent",
        signed: true,
      }),
    ],
  })

  if (view.showReturns) {
    rows.push({
      id: SECTION_ROW_ID.returns,
      section: "returns",
      level: "section",
      label: "Returns",
      totalLabel: "Total Return",
      monthly: null,
      monthlyUnit: "amount",
      years: model.totalReturn,
      unit: "amount",
      signed: true,
      subRows: [
        line({
          id: "returns-cash",
          section: "returns",
          label: "Net Cash Flow",
          monthly: null,
          years: model.cashFlow.years,
          signed: true,
        }),
        line({
          id: "returns-equity",
          section: "returns",
          label: "Equity Accrued",
          monthly: null,
          years: model.equity,
        }),
        line({
          id: "returns-appreciation",
          section: "returns",
          label: "Appreciation",
          monthly: null,
          years: model.appreciation,
        }),
        ...inputs.returnLines.map((item) =>
          line({
            id: item.id,
            section: "returns",
            label: item.label,
            incomeBasis: item.basis,
            input: { kind: "return", id: item.id },
            monthly: item.amount,
            years: model.returnLines[item.id]?.years ?? [],
            signed: true,
            custom: item.custom,
          })
        ),
      ],
    })
  }

  // Blank to the floor, so the totals band sits at the grid's bottom edge.
  rows.push({
    id: FILLER_ROW_ID,
    section: "returns",
    level: "filler",
    label: "",
    monthly: null,
    monthlyUnit: "amount",
    years: [],
    unit: "amount",
  })

  return rows
}

/** Sections that hold lines open by default; NOI has none. */
export const DEFAULT_EXPANDED: Record<string, boolean> = {
  [SECTION_ROW_ID.growth]: true,
  [SECTION_ROW_ID.revenue]: true,
  [SECTION_ROW_ID.expense]: true,
  [SECTION_ROW_ID.cash]: true,
  [SECTION_ROW_ID.returns]: true,
}

const FILLER_ROW_ID = "filler"

/** The line list each addable section writes to; the others are fixed. */
export const SECTION_LIST: Partial<Record<SectionId, ListKind>> = {
  revenue: "income",
  expense: "expense",
  cash: "cash",
  returns: "return",
}

/** The total a section's lines count toward, for toasts and the sheet. */
export const SECTION_TOTAL: Partial<Record<SectionId, string>> = {
  revenue: "Net Revenue",
  expense: "Total Expenses",
  cash: "Net Cash Flow",
  returns: "Total Return",
}
