import { useState } from "react"
import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameFooter,
  FramePanel,
} from "@/components/reui/frame"
import { cn } from "cn"
import { format } from "date-fns"
import { toast } from "sonner"
import { CircleCheckIcon, TrendingDown, TrendingUp } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"

import {
  PERFORMANCE_RANGE_OPTIONS,
  SHIFT_METRICS,
  SHIFT_SNAPSHOTS,
  summarizeFulfillment,
  type ReportDateRange,
  type ShiftMetric,
  type ShiftRange,
} from "./data"

function isShiftRange(value: string | null): value is ShiftRange {
  return PERFORMANCE_RANGE_OPTIONS.some((option) => option.value === value)
}

function formatCompact(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`
  return String(value)
}

function formatMetricValue(metric: ShiftMetric, value: number) {
  if (metric.unit === "percent") return `${value.toFixed(1)}%`
  if (metric.unit === "currency") return `¥${formatCompact(value)}`
  return formatCompact(value)
}

// Rates change in points; counts and money change in percent.
function getMetricDelta(
  metric: ShiftMetric,
  current: number,
  previous: number
) {
  const delta =
    metric.unit === "percent"
      ? current - previous
      : previous > 0
        ? ((current - previous) / previous) * 100
        : 0

  return {
    rising: delta >= 0,
    improving: metric.higherIsBetter ? delta >= 0 : delta <= 0,
    label: `${delta >= 0 ? "+" : "-"}${Math.abs(delta).toFixed(1)}${metric.unit === "percent" ? " 个点" : "%"}`,
  }
}

function formatWindow(window: ReportDateRange) {
  return window.from.getTime() === window.to.getTime()
    ? format(window.to, "M月d日")
    : `${format(window.from, "M月d日")} - ${format(window.to, "M月d日")}`
}

export function InvestorCard() {
  const [range, setRange] = useState<ShiftRange>("today")
  const snapshot = SHIFT_SNAPSHOTS[range]
  const { readyOrders } = summarizeFulfillment(snapshot.window).current
  const pipelineProgress = Math.min(
    Math.round((snapshot.current.ordersCleared / readyOrders) * 100),
    100
  )

  function handleRangeChange(value: string | null) {
    if (isShiftRange(value)) setRange(value)
  }

  function handleSchedule() {
    toast.success("报告已排期", {
      description: `发送「${snapshot.reportName}」，${snapshot.cadence}。`,
    })
  }

  function handleFullReport() {
    toast.info("正在打开完整报告", {
      description: `「${snapshot.reportName}」· ${formatWindow(snapshot.window)}。`,
    })
  }

  return (
    <Frame className="h-full w-full">
      {/* Content */}
      <FramePanel>
        <div className="mb-6 flex items-start justify-between gap-3">
          <div className="flex flex-col gap-px">
            <h3 className="text-base font-semibold">执行情况</h3>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={range}
              onValueChange={handleRangeChange}
              items={PERFORMANCE_RANGE_OPTIONS}
            >
              <SelectTrigger className="h-8! w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent
                align="start"
                alignItemWithTrigger={false}
                className="w-28"
              >
                {PERFORMANCE_RANGE_OPTIONS.map((range) => (
                  <SelectItem key={range.value} value={range.value}>
                    {range.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-2">
            {SHIFT_METRICS.map((metric) => {
              const delta = getMetricDelta(
                metric,
                snapshot.current[metric.key],
                snapshot.previous[metric.key]
              )

              return (
                <div
                  className="flex flex-col items-start justify-start"
                  key={metric.key}
                >
                  <div className="text-foreground text-xl font-bold tabular-nums">
                    {formatMetricValue(metric, snapshot.current[metric.key])}
                  </div>
                  <div className="text-muted-foreground mb-1 text-xs font-medium">
                    {metric.label}
                  </div>
                  <span
                    className={cn(
                      "flex items-center gap-0.5 text-xs font-semibold tabular-nums [&_svg]:h-3 [&_svg]:w-3",
                      delta.improving ? "text-emerald-500" : "text-destructive"
                    )}
                  >
                    {delta.rising ? (
                      <TrendingUp
                        aria-hidden="true"
                      />
                    ) : (
                      <TrendingDown
                        aria-hidden="true"
                      />
                    )}
                    {delta.label}
                  </span>
                </div>
              )
            })}
          </div>

          <Separator />

          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-foreground text-sm font-medium">
                执行进度
              </span>
              <span className="text-foreground text-xs font-semibold">
                {pipelineProgress}%
              </span>
            </div>
            <Progress
              value={pipelineProgress}
              className="h-1! **:data-[slot=progress-track]:h-1"
            />
          </div>

          <Separator />

          <div>
            <div className="text-foreground mb-2.5 text-sm font-medium">
              最近动态
            </div>
            <ul className="space-y-2">
              {snapshot.activity.map((activity) => (
                <li
                  key={activity.id}
                  className="flex items-center justify-between gap-2.5 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <CircleCheckIcon
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        activity.tone === "success" && "text-emerald-500",
                        activity.tone === "info" && "text-sky-500",
                        activity.tone === "warning" && "text-amber-500"
                      )}
                      aria-hidden="true"
                    />
                    <span className="text-foreground truncate text-xs">
                      {activity.title}
                    </span>
                  </span>
                  <Badge
                    variant={
                      activity.tone === "success"
                        ? "success-light"
                        : activity.tone === "info"
                          ? "info-light"
                          : "warning-light"
                    }
                    className="shrink-0"
                  >
                    {activity.status}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </FramePanel>
      {/* Footer */}
      <FrameFooter className="flex-row items-center gap-2.5 p-2!">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={handleSchedule}
        >
          定时
        </Button>
        <Button type="button" className="flex-1" onClick={handleFullReport}>
          完整报告
        </Button>
      </FrameFooter>
    </Frame>
  )
}