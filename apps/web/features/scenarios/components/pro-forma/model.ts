import type {
  ExpenseLine,
  IncomeBasis,
  IncomeLine,
  ProFormaInputs,
} from "./data"

export interface LineSeries {
  /** Monthly figure for the Monthly column, null where none applies. */
  monthly: number | null
  years: number[]
}

export interface ProForma {
  growth: { revenue: number[]; expense: number[]; appreciation: number[] }
  rent: LineSeries
  vacancy: LineSeries
  netRent: LineSeries
  incomes: Record<string, LineSeries>
  grossIncome: LineSeries
  expenses: Record<string, LineSeries>
  totalExpenses: LineSeries
  noi: LineSeries
  debtService: LineSeries
  cashLines: Record<string, LineSeries>
  cashFlow: LineSeries
  cashRoi: number[]
  equity: number[]
  appreciation: number[]
  returnLines: Record<string, LineSeries>
  totalReturn: number[]
  totalRoi: number[]
  cashInvested: number
  loan: number
  payment: number
}

const range = (count: number) => Array.from({ length: count }, (_, i) => i)

/** Year n (0 based) grows from year one by a yearly rate. */
const grown = (base: number, rate: number, year: number) =>
  base * Math.pow(1 + rate, year)

/** Year one of an income input, whatever its basis. */
const incomeYearOne = (basis: IncomeBasis, amount: number) =>
  basis === "annual" ? amount : amount * 12

const series = (years: number[], monthly: number | null): LineSeries => ({
  monthly,
  years,
})

const sum = (lists: number[][], count: number) =>
  range(count).map((i) => lists.reduce((total, list) => total + list[i], 0))

function monthlyPayment(loan: number, rate: number, termYears: number) {
  const months = termYears * 12
  if (loan <= 0 || months <= 0) return 0
  const monthlyRate = rate / 12
  if (monthlyRate === 0) return loan / months
  return (loan * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months))
}

/** Principal repaid in each year, from a month by month amortization. */
function principalByYear(
  loan: number,
  rate: number,
  payment: number,
  count: number
) {
  let balance = loan
  return range(count).map(() => {
    let repaid = 0
    for (let month = 0; month < 12 && balance > 0; month += 1) {
      const principal = Math.min(balance, payment - (balance * rate) / 12)
      balance -= principal
      repaid += principal
    }
    return repaid
  })
}

/** Cash and return lines hold flat: the same sum every year. */
function flatLines(lines: IncomeLine[], count: number) {
  const out: Record<string, LineSeries> = {}
  for (const line of lines) {
    const yearOne = incomeYearOne(line.basis, line.amount)
    out[line.id] = series(
      range(count).map(() => yearOne),
      line.amount
    )
  }
  return out
}

function expenseYears(
  line: ExpenseLine,
  netRent: number[],
  rate: number,
  count: number
) {
  if (line.basis === "rent") return netRent.map((rent) => rent * line.amount)
  const yearOne = line.basis === "monthly" ? line.amount * 12 : line.amount
  return range(count).map((year) => grown(yearOne, rate, year))
}

export function computeProForma(
  inputs: ProFormaInputs,
  count: number
): ProForma {
  const { growth, deal } = inputs
  const years = range(count)

  const rentYears = years.map((y) =>
    grown(
      incomeYearOne(inputs.rent.basis, inputs.rent.amount),
      growth.revenue,
      y
    )
  )
  const vacancyYears = rentYears.map((rent) => -rent * inputs.vacancyRate)
  const netRentYears = sum([rentYears, vacancyYears], count)

  const incomes: Record<string, LineSeries> = {}
  for (const line of inputs.incomes) {
    incomes[line.id] = series(
      years.map((y) =>
        grown(incomeYearOne(line.basis, line.amount), growth.revenue, y)
      ),
      line.amount
    )
  }
  const grossYears = sum(
    [netRentYears, ...Object.values(incomes).map((s) => s.years)],
    count
  )

  const expenses: Record<string, LineSeries> = {}
  for (const line of inputs.expenses) {
    expenses[line.id] = series(
      expenseYears(line, netRentYears, growth.expense, count),
      line.amount
    )
  }
  const expenseYearsTotal = sum(
    Object.values(expenses).map((s) => s.years),
    count
  )
  const noiYears = years.map((y) => grossYears[y] - expenseYearsTotal[y])

  const loan = Math.max(0, deal.price * (1 - deal.downPct))
  const cashInvested = deal.price * deal.downPct + deal.closing
  const payment = monthlyPayment(loan, deal.rate, deal.termYears)
  const debtYears = years.map((y) => (y < deal.termYears ? payment * 12 : 0))
  const cashLines = flatLines(inputs.cashLines, count)
  const cashExtra = sum(
    Object.values(cashLines).map((s) => s.years),
    count
  )
  const cashFlowYears = years.map(
    (y) => noiYears[y] - debtYears[y] + cashExtra[y]
  )
  const equity = principalByYear(loan, deal.rate, payment, count)
  const appreciation = years.map(
    (y) => grown(deal.price, growth.appreciation, y) * growth.appreciation
  )
  const returnLines = flatLines(inputs.returnLines, count)
  const returnExtra = sum(
    Object.values(returnLines).map((s) => s.years),
    count
  )
  const totalReturn = years.map(
    (y) => cashFlowYears[y] + equity[y] + appreciation[y] + returnExtra[y]
  )
  const roi = (value: number) => (cashInvested > 0 ? value / cashInvested : 0)

  const rentMonthly = rentYears[0] / 12
  const vacancyMonthly = -rentMonthly * inputs.vacancyRate

  return {
    growth: {
      revenue: years.map((y) => (y === 0 ? 0 : growth.revenue)),
      expense: years.map((y) => (y === 0 ? 0 : growth.expense)),
      appreciation: years.map(() => growth.appreciation),
    },
    rent: series(rentYears, inputs.rent.amount),
    vacancy: series(vacancyYears, vacancyMonthly),
    netRent: series(netRentYears, rentMonthly + vacancyMonthly),
    incomes,
    grossIncome: series(grossYears, grossYears[0] / 12),
    expenses,
    totalExpenses: series(expenseYearsTotal, expenseYearsTotal[0] / 12),
    noi: series(noiYears, noiYears[0] / 12),
    debtService: series(debtYears, payment),
    cashLines,
    cashFlow: series(cashFlowYears, cashFlowYears[0] / 12),
    cashRoi: cashFlowYears.map(roi),
    equity,
    appreciation,
    returnLines,
    totalReturn,
    totalRoi: totalReturn.map(roi),
    cashInvested,
    loan,
    payment,
  }
}
