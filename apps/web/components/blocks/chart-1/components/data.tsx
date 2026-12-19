import { type ReactNode } from "react"

import { type ChartConfig } from "@/components/ui/chart"
import { CircleXIcon, ClockIcon, PackageIcon, TruckIcon } from "lucide-react"

export const PERIODS = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
] as const

export type PeriodKey = (typeof PERIODS)[number]["value"]

export type MetricTone = "positive" | "negative" | "warning" | "neutral"

export type InventoryMetric = {
  id: string
  label: string
  unit: string
  value: string
  delta: string
  tone: MetricTone
  summary: string
  icon: ReactNode
  chartData: { marker: string; value: number }[]
}

export const chartConfig = {
  trend: {
    label: "Trend",
    color: "var(--color-muted-foreground)",
  },
} satisfies ChartConfig

function trend(values: number[], prefix = "P") {
  return values.map((value, index) => ({
    marker: `${prefix}${index + 1}`,
    value,
  }))
}

const metricDetails = {
  available: {
    id: "available",
    label: "In Stock",
    unit: "units",
    icon: (
      <PackageIcon
        className="text-muted-foreground size-4 shrink-0"
        aria-hidden="true"
      />
    ),
  },
  gaps: {
    id: "gaps",
    label: "Out-of-Stock",
    unit: "SKUs",
    icon: (
      <CircleXIcon
        className="text-muted-foreground size-4 shrink-0"
        aria-hidden="true"
      />
    ),
  },
  restock: {
    id: "restock",
    label: "Pending Restock",
    unit: "orders",
    icon: (
      <TruckIcon
        className="text-muted-foreground size-4 shrink-0"
        aria-hidden="true"
      />
    ),
  },
  aging: {
    id: "aging",
    label: "Slow Movers",
    unit: "SKUs",
    icon: (
      <ClockIcon
        className="text-muted-foreground size-4 shrink-0"
        aria-hidden="true"
      />
    ),
  },
} satisfies Record<
  string,
  Pick<InventoryMetric, "id" | "label" | "unit" | "icon">
>

export const inventoryMetrics: Record<PeriodKey, InventoryMetric[]> = {
  week: [
    {
      ...metricDetails.available,
      value: "8,420",
      delta: "+3.4%",
      tone: "positive",
      summary: "Rising",
      chartData: trend(
        [43, 51, 47, 55, 52, 59, 49, 64, 58, 57, 72, 50, 76, 79, 57, 69],
        "D"
      ),
    },
    {
      ...metricDetails.gaps,
      value: "1,245",
      delta: "-1.2%",
      tone: "negative",
      summary: "Gaps easing",
      chartData: trend(
        [72, 49, 63, 42, 45, 67, 50, 47, 69, 65, 44, 55, 38, 49, 58, 42],
        "D"
      ),
    },
    {
      ...metricDetails.restock,
      value: "640",
      delta: "+2.1%",
      tone: "positive",
      summary: "Moving",
      chartData: trend(
        [28, 25, 31, 27, 36, 32, 43, 37, 48, 45, 58, 55, 61, 75, 73, 52],
        "D"
      ),
    },
    {
      ...metricDetails.aging,
      value: "1,105",
      delta: "0.0%",
      tone: "warning",
      summary: "Stable",
      chartData: trend(
        [46, 54, 38, 63, 47, 59, 43, 57, 49, 62, 45, 64, 48, 67, 52, 60],
        "D"
      ),
    },
  ],
  month: [
    {
      ...metricDetails.available,
      value: "32.8k",
      delta: "+6.8%",
      tone: "positive",
      summary: "Ahead",
      chartData: trend(
        [38, 46, 42, 54, 48, 61, 52, 67, 59, 74, 63, 71, 66, 80],
        "W"
      ),
    },
    {
      ...metricDetails.gaps,
      value: "4,980",
      delta: "-3.7%",
      tone: "negative",
      summary: "Easing",
      chartData: trend(
        [70, 62, 67, 54, 59, 49, 55, 43, 50, 39, 45, 34, 41, 31],
        "W"
      ),
    },
    {
      ...metricDetails.restock,
      value: "2,310",
      delta: "+4.5%",
      tone: "positive",
      summary: "Faster",
      chartData: trend(
        [30, 39, 35, 48, 42, 53, 47, 61, 55, 68, 59, 70, 64, 76],
        "W"
      ),
    },
    {
      ...metricDetails.aging,
      value: "4,420",
      delta: "-0.8%",
      tone: "neutral",
      summary: "Steady",
      chartData: trend(
        [48, 43, 50, 41, 47, 39, 45, 38, 43, 36, 41, 35, 39, 33],
        "W"
      ),
    },
  ],
  year: [
    {
      ...metricDetails.available,
      value: "392k",
      delta: "+11.9%",
      tone: "positive",
      summary: "Ahead",
      chartData: trend([32, 45, 38, 56, 47, 63, 54, 72, 61, 78, 69, 86], "M"),
    },
    {
      ...metricDetails.gaps,
      value: "58.4k",
      delta: "-8.4%",
      tone: "negative",
      summary: "Improving",
      chartData: trend([74, 64, 70, 57, 63, 50, 56, 43, 49, 38, 44, 33], "M"),
    },
    {
      ...metricDetails.restock,
      value: "27.6k",
      delta: "+7.2%",
      tone: "positive",
      summary: "Faster",
      chartData: trend([34, 43, 39, 51, 45, 59, 52, 66, 58, 73, 64, 79], "M"),
    },
    {
      ...metricDetails.aging,
      value: "51.9k",
      delta: "+1.5%",
      tone: "warning",
      summary: "Watch",
      chartData: trend([43, 49, 41, 52, 44, 55, 46, 53, 48, 58, 50, 56], "M"),
    },
  ],
}

export const inventorySummaries: Record<PeriodKey, string> = {
  week: "12,845 products tracked across categories. 76% currently available in stock.",
  month:
    "42,420 SKUs reviewed this month; 78% stayed available through demand spikes.",
  year: "478,000 SKU snapshots reconciled this year; availability closed 12 points higher.",
}