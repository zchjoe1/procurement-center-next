"use client"

import { useState } from "react"

import { Chart as CapacityChart } from "./capacity-chart"
import { Chart as ChartCards } from "./chart-cards"
import { InvestorCard as CommanderCard } from "./commander-card"
import { DEFAULT_REPORT_RANGE, type ReportDateRange } from "./data"
import { ExceptionGrid } from "./exception-grid"
import { Navbar } from "./navbar"

export function Dashboard() {
  const [reportRange, setReportRange] =
    useState<ReportDateRange>(DEFAULT_REPORT_RANGE)

  return (
    <div className="text-foreground @container mx-auto flex w-full max-w-7xl flex-col gap-2">
      <h1 id="page-heading" className="sr-only">
        采购分析
      </h1>

      <Navbar range={reportRange} onRangeChange={setReportRange} />

      <section aria-label="采购指标">
        <ChartCards range={reportRange} />
      </section>

      <section
        aria-label="采购执行"
        className="grid min-w-0 items-stretch gap-3 @5xl:grid-cols-2"
      >
        <div className="flex min-w-0">
          <CommanderCard />
        </div>
        <div className="flex min-w-0">
          <CapacityChart />
        </div>
      </section>

      <section aria-label="异常采购队列">
        <ExceptionGrid />
      </section>
    </div>
  )
}