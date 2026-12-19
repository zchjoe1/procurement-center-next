"use client"

import { useState } from "react"

import { AdoptionByAreaGrid } from "./adoption-grid"
import { AdoptionOverviewRow } from "./adoption-overview-row"
import { AnalyticsHeader } from "./analytics-header"
import {
  REPORT_META,
  REPORTING_PERIODS,
  SEGMENT_LABELS,
  type ReportingPeriod,
  type SegmentFilter,
} from "./data"
import { showReportToast } from "./report-toast"

const REFRESH_DELAY_MS = 1200
const EXPORT_DELAY_MS = 1400

export function FeatureAdoptionReport() {
  const [period, setPeriod] = useState<ReportingPeriod>("30d")
  const [segmentFilter, setSegmentFilter] = useState<SegmentFilter>("all")
  const [refreshing, setRefreshing] = useState(false)
  const [exporting, setExporting] = useState(false)

  function handleRefresh() {
    setRefreshing(true)
    setTimeout(() => setRefreshing(false), REFRESH_DELAY_MS)
    showReportToast(
      "Report refreshed",
      `${SEGMENT_LABELS[segmentFilter]} refreshed at ${REPORT_META.updatedAt}.`
    )
  }

  function handleExportReport() {
    const activePeriod =
      REPORTING_PERIODS.find((option) => option.value === period) ??
      REPORTING_PERIODS[0]!

    setExporting(true)
    setTimeout(() => setExporting(false), EXPORT_DELAY_MS)
    showReportToast(
      "Export started",
      `${REPORT_META.product} CSV for ${activePeriod.label} finishes in ${REPORT_META.exportWindow}.`
    )
  }

  return (
    <main
      className="@container mx-auto flex min-h-svh w-full max-w-7xl flex-col gap-4 p-6 sm:p-8"
      aria-labelledby="page-heading"
    >
      <h1 id="page-heading" className="sr-only">
        Feature Adoption
      </h1>

      <AnalyticsHeader
        segmentFilter={segmentFilter}
        onSegmentFilterChange={setSegmentFilter}
        exporting={exporting}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        onExportReport={handleExportReport}
      />

      <AdoptionOverviewRow
        period={period}
        onPeriodChange={setPeriod}
        onToast={showReportToast}
      />

      <AdoptionByAreaGrid
        segmentFilter={segmentFilter}
        onSegmentFilterChange={setSegmentFilter}
        exporting={exporting}
        onExportReport={handleExportReport}
        onToast={showReportToast}
      />
    </main>
  )
}