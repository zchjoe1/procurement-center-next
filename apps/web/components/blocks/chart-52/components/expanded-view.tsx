import type { RefObject } from "react"
import { cn } from "cn"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

import { SeriesLegend, TrendLegend } from "./chart-legend"
import { years as demoYears, type ViewState, type Years } from "./data"
import { LeadsPlot } from "./leads-plot"
import type { SeriesView } from "./series-views"
import { ACCENT_SCOPE, accentStyle } from "./value-faces"

/**
 * The chart at reading size, with the card's view, trend and accent. Layout
 * centering keeps an odd-height dialog off the half pixel, so lines stay crisp.
 */
export function ExpandedView({
  open,
  onOpenChange,
  view,
  seriesView,
  accent,
  revision,
  returnFocus,
  years: activeYears = demoYears,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  view: ViewState
  seriesView: SeriesView
  accent: string | null
  revision: number
  returnFocus: RefObject<HTMLButtonElement | null>
  years?: Years
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        finalFocus={returnFocus}
        style={accentStyle(accent)}
        className={cn(
          "inset-0 m-auto h-fit translate-x-0 translate-y-0 sm:max-w-4xl",
          ACCENT_SCOPE
        )}
      >
        <DialogHeader>
          <DialogTitle>月度采购额</DialogTitle>
          <DialogDescription>
            按{seriesView.unit === "month" ? "月" : "季度"}采购额，
            {activeYears.current} 年对比 {activeYears.prior} 年 · 发票日期口径 · 价税合计（万元）
          </DialogDescription>
        </DialogHeader>
        <LeadsPlot
          key={`${view.granularity}-${revision}`}
          rows={seriesView.rows}
          curve={view.curve}
          compare={view.compare}
          trend={view.trend}
          layers={view.layers}
          heightClassName="h-72 sm:h-96"
          years={activeYears}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SeriesLegend compare={view.compare} />
          <TrendLegend trend={view.trend} view={seriesView} />
        </div>
      </DialogContent>
    </Dialog>
  )
}