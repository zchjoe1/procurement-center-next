"use client"

import { ActivityTabs } from "./activity-tabs"
import { DashboardHeader } from "./dashboard-header"
import { Stats } from "./stats"
import { TopCategories } from "./top-categories"
import { VelocityChart } from "./velocity-chart"

export function Dashboard() {
  return (
    <div className="@container mx-auto flex w-full max-w-7xl flex-col gap-6">
      {/* Page header */}
      <DashboardHeader />

      {/* Stats strip: 4 KPI tiles */}
      <Stats />

      {/* Charts row: velocity chart (2/3) + top categories (1/3), full-height matched */}
      <div className="grid grid-cols-1 items-stretch gap-6 @4xl:grid-cols-3">
        <div className="@4xl:col-span-2">
          <VelocityChart />
        </div>
        <div>
          <TopCategories />
        </div>
      </div>

      {/* Tabbed shop activity table, full ReuiDataGrid + Frame chrome */}
      <ActivityTabs />
    </div>
  )
}