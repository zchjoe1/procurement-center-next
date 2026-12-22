import { Chart } from "./components/chart"
import { activeUsersData, customersData, revenueData } from "./components/data"

export function Page() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-10 md:p-20">
      <Chart
        periods={[{ value: "28d", label: "Last 28 days" }]}
        selectedPeriod="28d"
        metricsByPeriod={{
          "28d": [
            {
              id: "revenue",
              label: "Revenue",
              period: "Last 28 days",
              value: "6.238$",
              chartData: revenueData,
            },
            {
              id: "customers",
              label: "New Customers",
              period: "Last 28 days",
              value: "6.202",
              chartData: customersData,
            },
            {
              id: "users",
              label: "Active Users",
              period: "Last 28 days",
              value: "18.945",
              chartData: activeUsersData,
            },
          ],
        }}
      />
    </div>
  )
}