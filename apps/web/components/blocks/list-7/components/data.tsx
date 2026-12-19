import { type ReactNode } from "react"
import { DownloadIcon, ShoppingCartIcon, ZapIcon, StoreIcon, TrendingUp } from "lucide-react"

// ── Types ──

export type TransactionTone = "#0B5C22" | "#991930"

export interface TransactionAmount {
  value: string
  tone: TransactionTone
}

export interface TransactionItem {
  title: string
  date: string
  icon: ReactNode
  iconClassName: string
  amounts: TransactionAmount[]
}

export interface TransactionPeriod {
  value: string
  label: string
  transactions: TransactionItem[]
}

// ── Logos ──

const iconDeposit = (
  <DownloadIcon aria-hidden="true" />
)

const iconGrocery = (
  <ShoppingCartIcon aria-hidden="true" />
)

const iconElectric = (
  <ZapIcon aria-hidden="true" />
)

const iconDining = (
  <StoreIcon aria-hidden="true" />
)

const iconInterest = (
  <TrendingUp aria-hidden="true" />
)

// ── Data ──

export const transactionPeriods: TransactionPeriod[] = [
  {
    value: "1d",
    label: "1D",
    transactions: [
      {
        title: "One-time Deposit",
        date: "June 16",
        icon: iconDeposit,
        iconClassName: "bg-emerald-600",
        amounts: [{ value: "+ $1,250.00", tone: "#0B5C22" }],
      },
      {
        title: "Grocery Shopping",
        date: "June 16",
        icon: iconGrocery,
        iconClassName: "bg-violet-600",
        amounts: [{ value: "- $148.75", tone: "#991930" }],
      },
      {
        title: "Electricity Bill",
        date: "June 15",
        icon: iconElectric,
        iconClassName: "bg-orange-500",
        amounts: [{ value: "- $84.20", tone: "#991930" }],
      },
      {
        title: "Dining Out",
        date: "June 14",
        icon: iconDining,
        iconClassName: "bg-blue-600",
        amounts: [{ value: "- $64.50", tone: "#991930" }],
      },
      {
        title: "Interest Payout",
        date: "June 14",
        icon: iconInterest,
        iconClassName: "bg-zinc-700",
        amounts: [{ value: "+ $12.34", tone: "#0B5C22" }],
      },
    ],
  },
  {
    value: "1w",
    label: "1W",
    transactions: [
      {
        title: "One-time Deposit",
        date: "June 16",
        icon: iconDeposit,
        iconClassName: "bg-emerald-600",
        amounts: [{ value: "+ $3,100.00", tone: "#0B5C22" }],
      },
      {
        title: "Grocery Shopping",
        date: "June 14",
        icon: iconGrocery,
        iconClassName: "bg-violet-600",
        amounts: [{ value: "- $312.40", tone: "#991930" }],
      },
      {
        title: "Electricity Bill",
        date: "June 12",
        icon: iconElectric,
        iconClassName: "bg-orange-500",
        amounts: [{ value: "- $84.20", tone: "#991930" }],
      },
      {
        title: "Dining Out",
        date: "June 11",
        icon: iconDining,
        iconClassName: "bg-blue-600",
        amounts: [{ value: "- $189.00", tone: "#991930" }],
      },
      {
        title: "Interest Payout",
        date: "June 9",
        icon: iconInterest,
        iconClassName: "bg-zinc-700",
        amounts: [{ value: "+ $28.90", tone: "#0B5C22" }],
      },
    ],
  },
  {
    value: "1m",
    label: "1M",
    transactions: [
      {
        title: "One-time Deposit",
        date: "June 2",
        icon: iconDeposit,
        iconClassName: "bg-emerald-600",
        amounts: [{ value: "+ $5,000.00", tone: "#0B5C22" }],
      },
      {
        title: "Grocery Shopping",
        date: "May 29",
        icon: iconGrocery,
        iconClassName: "bg-violet-600",
        amounts: [{ value: "- $1,048.32", tone: "#991930" }],
      },
      {
        title: "Electricity Bill",
        date: "May 22",
        icon: iconElectric,
        iconClassName: "bg-orange-500",
        amounts: [{ value: "- $84.20", tone: "#991930" }],
      },
      {
        title: "Dining Out",
        date: "May 18",
        icon: iconDining,
        iconClassName: "bg-blue-600",
        amounts: [{ value: "- $512.15", tone: "#991930" }],
      },
      {
        title: "Interest Payout",
        date: "May 16",
        icon: iconInterest,
        iconClassName: "bg-zinc-700",
        amounts: [{ value: "+ $112.05", tone: "#0B5C22" }],
      },
    ],
  },
  {
    value: "1y",
    label: "1Y",
    transactions: [
      {
        title: "One-time Deposit",
        date: "Mar 4",
        icon: iconDeposit,
        iconClassName: "bg-emerald-600",
        amounts: [{ value: "+ $18,750.00", tone: "#0B5C22" }],
      },
      {
        title: "Grocery Shopping",
        date: "Quarterly avg.",
        icon: iconGrocery,
        iconClassName: "bg-violet-600",
        amounts: [{ value: "- $4,920.00", tone: "#991930" }],
      },
      {
        title: "Electricity Bill",
        date: "YTD",
        icon: iconElectric,
        iconClassName: "bg-orange-500",
        amounts: [{ value: "- $1,010.40", tone: "#991930" }],
      },
      {
        title: "Dining Out",
        date: "YTD",
        icon: iconDining,
        iconClassName: "bg-blue-600",
        amounts: [{ value: "- $2,340.88", tone: "#991930" }],
      },
      {
        title: "Interest Payout",
        date: "YTD",
        icon: iconInterest,
        iconClassName: "bg-zinc-700",
        amounts: [{ value: "+ $410.22", tone: "#0B5C22" }],
      },
    ],
  },
]