"use client"

import { Frame, FramePanel } from "@/components/reui/frame"

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { inflowPeriods } from "./data"
import { InflowRow } from "./inflow-row"
import { InfoIcon } from "lucide-react"

export function CapitalInflowTabs() {
  return (
    <Tabs defaultValue={inflowPeriods[0].value} className="w-full max-w-md">
      <Frame className="@container w-full">
        <FramePanel className="p-4!">
          <div className="flex flex-col gap-4">
            {/* Header */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-1.5">
                <h2 className="text-foreground text-base font-medium">
                  Capital Inflows
                </h2>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring focus-visible:ring-offset-background inline-flex shrink-0 rounded-full p-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                          aria-label="Capital Inflows info"
                        />
                      }
                    >
                      <InfoIcon className="size-3.5" aria-hidden="true" />
                    </TooltipTrigger>
                    <TooltipContent
                      side="top"
                      className="max-w-56 px-2.5 py-1.5 text-xs leading-5"
                    >
                      Net new capital by selected period.
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>

              <TabsList>
                {inflowPeriods.map((period) => (
                  <TabsTrigger key={period.value} value={period.value}>
                    {period.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            {/* Content */}
            <div>
              {inflowPeriods.map((period) => (
                <TabsContent key={period.value} value={period.value}>
                  <ul className="flex flex-col">
                    {period.funds.map((fund, index) => (
                      <InflowRow
                        key={fund.name}
                        fund={fund}
                        showSeparator={index < period.funds.length - 1}
                      />
                    ))}
                  </ul>
                </TabsContent>
              ))}
            </div>
          </div>
        </FramePanel>
      </Frame>
    </Tabs>
  )
}