import { format } from "date-fns"

// The Invoice Queue's reporting window, the month to date on the demo's
// reference day (Nov 04, 2026), not the runtime clock. The queue, its summary
// line and Export read it. The range picker that changed it went with the
// page header on 2026-11-11; docs/DECISIONS.md.

export type ReportDateRange = {
  from: Date
  to: Date
}

export const REPORT_RANGE: ReportDateRange = {
  from: new Date(2026, 10, 1),
  to: new Date(2026, 10, 4),
}

/** The demo's today; no invoice reaches past it. */
export const MAX_REPORT_DATE = REPORT_RANGE.to

export function formatReportRange(range: ReportDateRange) {
  return `${format(range.from, "MMM d, yyyy")} - ${format(range.to, "MMM d, yyyy")}`
}
