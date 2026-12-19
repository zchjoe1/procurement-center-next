// Demo inputs for the Acquisition scenario's pro forma: buying a partner's
// customer book with a term loan. Every other figure derives from these.
//
// The model is ReUI data-grid-advanced-7's, a leveraged purchase, and its
// names are the block's: `rent` is the book's subscriptions, `vacancyRate`
// its churn, a `rent` basis a share of net subscriptions, and NOI reads as
// EBITDA.
//
// A line Margin already has carries Margin's name for it: the catalog's
// Advisory Retainer and Onboarding Pack, and the P&L's Cloud Hosting, Customer
// Support, Software & Tools and Payment Fees. Account Mgmt and Reserves are
// the book's own.

/** How an expense input reads: a yearly sum, a monthly sum or a share of net subscriptions. */
export type ExpenseBasis = "annual" | "monthly" | "rent"

/** How an income input reads: a monthly or a yearly sum. */
export type IncomeBasis = "monthly" | "annual"

export interface IncomeLine {
  id: string
  label: string
  basis: IncomeBasis
  /** Dollars per month or per year, as the basis says. */
  amount: number
  /** Added by the user, so it can be renamed and removed. */
  custom: boolean
}

export interface ExpenseLine {
  id: string
  label: string
  basis: ExpenseBasis
  /** Dollars for annual and monthly, a fraction of net subscriptions for rent. */
  amount: number
  custom: boolean
}

export interface GrowthRates {
  revenue: number
  expense: number
  appreciation: number
}

export interface Deal {
  price: number
  /** Down payment as a fraction of price. */
  downPct: number
  closing: number
  /** Yearly interest rate as a fraction. */
  rate: number
  termYears: number
}

export interface ProFormaInputs {
  growth: GrowthRates
  rent: { basis: IncomeBasis; amount: number }
  vacancyRate: number
  /** Income lines between Net Subscriptions and Net Revenue. */
  incomes: IncomeLine[]
  expenses: ExpenseLine[]
  /** Lines after debt service: positive adds cash, negative spends it. */
  cashLines: IncomeLine[]
  /** Extra yearly gains, such as tax savings, added to the total return. */
  returnLines: IncomeLine[]
  deal: Deal
}

/** The plan year the deal closes into: Year 1, the year after the P&L's. */
export const FIRST_YEAR = 2027

export const DEFAULT_INPUTS: ProFormaInputs = {
  growth: { revenue: 0.04, expense: 0.03, appreciation: 0.03 },
  rent: { basis: "monthly", amount: 14800 },
  vacancyRate: 0.06,
  incomes: [
    {
      id: "advisory-retainer",
      label: "Advisory Retainer",
      basis: "monthly",
      amount: 1250,
      custom: false,
    },
    {
      id: "onboarding-pack",
      label: "Onboarding Pack",
      basis: "monthly",
      amount: 420,
      custom: false,
    },
  ],
  expenses: [
    {
      id: "customer-support",
      label: "Customer Support",
      basis: "annual",
      amount: 52800,
      custom: false,
    },
    {
      id: "software",
      label: "Software & Tools",
      basis: "annual",
      amount: 6900,
      custom: false,
    },
    {
      id: "cloud-hosting",
      label: "Cloud Hosting",
      basis: "rent",
      amount: 0.11,
      custom: false,
    },
    {
      id: "account-mgmt",
      label: "Account Mgmt",
      basis: "annual",
      amount: 31200,
      custom: false,
    },
    {
      id: "payment-fees",
      label: "Payment Fees",
      basis: "monthly",
      amount: 480,
      custom: false,
    },
    {
      id: "reserves",
      label: "Reserves",
      basis: "annual",
      amount: 4800,
      custom: false,
    },
  ],
  cashLines: [],
  returnLines: [],
  deal: {
    price: 460000,
    downPct: 0.3,
    closing: 12500,
    rate: 0.08,
    termYears: 10,
  },
}

export const BASIS_OPTIONS: { value: ExpenseBasis; label: string }[] = [
  { value: "annual", label: "Annual" },
  { value: "monthly", label: "Monthly" },
  { value: "rent", label: "% of Subs" },
]

export const INCOME_BASIS_OPTIONS: { value: IncomeBasis; label: string }[] = [
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Annual" },
]

/** Common loan terms; a custom term from the toolbar joins the list. */
export const TERM_YEARS = [5, 7, 10, 15]

export const HORIZON_OPTIONS: { value: string; label: string }[] = [
  { value: "5", label: "5 Years" },
  { value: "10", label: "10 Years" },
  { value: "15", label: "15 Years" },
  { value: "20", label: "20 Years" },
]

export const DEFAULT_HORIZON = 10
