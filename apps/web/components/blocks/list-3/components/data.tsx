"use client"

import { type ReactNode } from "react"

import { Tether } from "@/components/ui/svgs/tether"
import { Binance } from "@/components/ui/svgs/binance"
import { Coinbase } from "@/components/ui/svgs/coinbase"

export interface InflowFund {
  name: string
  amount: string
  share: string
  logo: ReactNode
}

export interface InflowPeriod {
  value: string
  label: string
  funds: InflowFund[]
}

const logoClassName = "size-5"

export const inflowPeriods: InflowPeriod[] = [
  {
    value: "weekly",
    label: "Weekly",
    funds: [
      {
        name: "Tether Capital",
        amount: "$7,6M",
        share: "35%",
        logo: <Tether className={logoClassName} aria-hidden="true" />,
      },
      {
        name: "Binance Market",
        amount: "$3,4M",
        share: "34%",
        logo: <Binance className={logoClassName} aria-hidden="true" />,
      },
      {
        name: "Coinbase Investment",
        amount: "$1,2M",
        share: "14%",
        logo: <Coinbase className={logoClassName} aria-hidden="true" />,
      },
    ],
  },
  {
    value: "all-time",
    label: "All Time",
    funds: [
      {
        name: "Tether Capital",
        amount: "$42,8M",
        share: "39%",
        logo: <Tether className={logoClassName} aria-hidden="true" />,
      },
      {
        name: "Binance Market",
        amount: "$31,6M",
        share: "29%",
        logo: <Binance className={logoClassName} aria-hidden="true" />,
      },
      {
        name: "Coinbase Investment",
        amount: "$18,4M",
        share: "17%",
        logo: <Coinbase className={logoClassName} aria-hidden="true" />,
      },
    ],
  },
]