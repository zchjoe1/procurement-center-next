"use client"

import { Frame, FramePanel } from "@/components/reui/frame"

import { Button } from "@/components/ui/button"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import { ActivityRow } from "./activity-row"
import { transactionPeriods } from "./data"
import { ExternalLinkIcon } from "lucide-react"

type TransactionPeriodValue = (typeof transactionPeriods)[number]["value"]

const transactionPeriodOptions = [
  { value: "1w", label: "Weekly" },
  { value: "1y", label: "All Time" },
] satisfies { value: TransactionPeriodValue; label: string }[]

export function WalletActivityList() {
  return (
    <Tabs defaultValue="1w" className="w-full max-w-md">
      <Frame stacked className="@container w-full">
        <FramePanel className="flex items-center justify-between gap-4 p-3.5!">
          {/* Header */}
          <h2 className="text-foreground text-base font-medium">
            Transactions
          </h2>
          <TabsList>
            {transactionPeriodOptions.map((period) => (
              <TabsTrigger key={period.value} value={period.value}>
                {period.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </FramePanel>

        <FramePanel className="p-4!">
          {/* Content */}
          {transactionPeriodOptions.map((option) => (
            <TabsContent key={option.value} value={option.value}>
              <ul className="flex flex-col">
                {(
                  transactionPeriods.find(
                    (period) => period.value === option.value
                  ) ?? transactionPeriods[0]
                ).transactions.map((transaction, index, transactions) => (
                  <ActivityRow
                    key={`${option.value}-${transaction.title}-${transaction.date}`}
                    transaction={transaction}
                    showSeparator={index < transactions.length - 1}
                  />
                ))}
              </ul>
            </TabsContent>
          ))}
        </FramePanel>

        <FramePanel className="p-3.5!">
          {/* Footer */}
          <Button
            variant="outline"
            size="lg"
            className="text-foreground w-full"
          >
            <ExternalLinkIcon aria-hidden="true" className="opacity-50" />
            View More
          </Button>
        </FramePanel>
      </Frame>
    </Tabs>
  )
}