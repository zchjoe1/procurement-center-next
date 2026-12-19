import { useState } from "react"
import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { cn } from "cn"
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts"

import { Button } from "@/components/ui/button"
import { ChartContainer, ChartTooltip } from "@/components/ui/chart"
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
  ADOPTION_ACTIVITY,
  ADOPTION_OVERVIEW_METRICS,
  ADOPTION_PROGRESS,
  ADOPTION_TREND_CONFIG,
  ADOPTION_TREND_DATA,
  ADOPTION_TREND_OPTIONS,
  ADOPTION_TREND_PERIODS,
  isReportingPeriod,
  isTrendPeriod,
  REPORT_META,
  REPORTING_PERIODS,
  type ReportingPeriod,
  type TrendPeriodKey,
} from "./data"
import { SettingsIcon, TrendingUp, TrendingDown, CircleCheckIcon } from "lucide-react"

function AdoptionStatsPanel({
  period,
  onPeriodChange,
  onToast,
}: {
  period: ReportingPeriod
  onPeriodChange: (period: ReportingPeriod) => void
  onToast: (title: string, description: string) => void
}) {
  return (
    <Frame className="text-foreground h-full w-full">
      <FramePanel className="flex h-full flex-col">
        <div className="mb-6 flex items-start justify-between gap-3">
          <div className="flex flex-col gap-px">
            <h3 className="text-foreground text-base font-semibold">
              Adoption Health
            </h3>
            <span className="text-muted-foreground text-xs font-normal">
              {REPORT_META.eventWindow} at {REPORT_META.updatedAt}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={period}
              onValueChange={(value) => {
                if (!value || !isReportingPeriod(value)) return
                onPeriodChange(value)
              }}
              items={REPORTING_PERIODS}
            >
              <SelectTrigger className="h-8! w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent
                align="start"
                alignItemWithTrigger={false}
                className="w-32"
              >
                {REPORTING_PERIODS.map((range) => (
                  <SelectItem key={range.value} value={range.value}>
                    {range.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Open adoption rules"
              onClick={() =>
                onToast("Rules opened", "2 watch rules active at 09:20.")
              }
            >
              <SettingsIcon aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between gap-5">
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-2">
              {ADOPTION_OVERVIEW_METRICS.map((item) => (
                <div
                  className="flex flex-col items-start justify-start"
                  key={item.label}
                >
                  <div className="text-foreground text-xl font-bold">
                    {item.value}
                  </div>
                  <div className="text-muted-foreground mb-1 text-xs font-medium">
                    {item.label}
                  </div>
                  <span
                    className={cn(
                      "flex items-center gap-0.5 text-xs font-semibold [&_svg]:h-3 [&_svg]:w-3",
                      item.trendDir === "up"
                        ? "text-emerald-500"
                        : "text-destructive"
                    )}
                  >
                    {item.trendDir === "up" ? (
                      <TrendingUp aria-hidden="true" />
                    ) : (
                      <TrendingDown aria-hidden="true" />
                    )}
                    {item.trendDir === "up" ? "+" : "-"}
                    {item.trend}%
                  </span>
                </div>
              ))}
            </div>

            <Separator />

            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-foreground text-sm font-medium">
                  Adoption Progress
                </span>
                <span className="text-foreground text-xs font-semibold">
                  {ADOPTION_PROGRESS}%
                </span>
              </div>
              <Progress
                value={ADOPTION_PROGRESS}
                className="**:data-[slot=progress-track]:h-2.5"
              />
            </div>

            <Separator />

            <div>
              <div className="text-foreground mb-2.5 text-sm font-medium">
                Recent Activity
              </div>
              <ul className="space-y-2">
                {ADOPTION_ACTIVITY.map((item) => (
                  <li
                    key={item.text}
                    className="flex items-center justify-between gap-2.5 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <CircleCheckIcon className={cn("h-3.5 w-3.5 shrink-0", item.color)} aria-hidden="true" />
                      <span className="text-foreground truncate text-xs">
                        {item.text}
                      </span>
                    </span>
                    <Badge
                      variant={
                        item.state === "secondary"
                          ? "info-light"
                          : "warning-light"
                      }
                    >
                      {item.date}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </FramePanel>
      <FrameFooter className="flex-row items-center gap-2.5 p-2!">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={() => onToast("Review opened", "2 watch items need review.")}
        >
          Review
        </Button>
        <Button
          type="button"
          className="flex-1"
          onClick={() => onToast("Report opened", "412k events loaded.")}
        >
          Full Report
        </Button>
      </FrameFooter>
    </Frame>
  )
}

const CustomTooltip = ({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: {
    dataKey: string
    color: string
    value: number
    payload: unknown
  }[]
  label?: string
}) => {
  const firstPayload = payload?.[0]

  if (active && firstPayload) {
    return (
      <div className="bg-popover min-w-[150px] rounded-lg border p-4 shadow-lg backdrop-blur-sm">
        <div className="text-popover-foreground border-border/50 mb-3.5 border-b pb-2 text-sm font-semibold">
          {label}
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className="size-2.5 rounded-sm"
              style={{ backgroundColor: ADOPTION_TREND_CONFIG.value.color }}
            />
            <span className="text-muted-foreground text-xs font-medium">
              Adoption
            </span>
          </div>
          <span className="text-popover-foreground text-sm font-semibold">
            {firstPayload.value}%
          </span>
        </div>
      </div>
    )
  }
  return null
}

function AdoptionTrendPanel() {
  const [selectedPeriod, setSelectedPeriod] = useState<TrendPeriodKey>("12m")
  const currentPeriod = ADOPTION_TREND_PERIODS[selectedPeriod]
  const filteredData =
    selectedPeriod === "6m"
      ? ADOPTION_TREND_DATA.slice(-6)
      : ADOPTION_TREND_DATA
  const latestRate = filteredData[filteredData.length - 1]?.value ?? 0

  return (
    <Frame className="text-foreground h-full w-full">
      <FrameHeader className="flex flex-row items-center justify-between gap-2 px-2! py-1.5!">
        <FrameTitle>Trend</FrameTitle>
        <Select
          value={selectedPeriod}
          onValueChange={(value) => {
            if (!value || !isTrendPeriod(value)) return
            setSelectedPeriod(value)
          }}
          items={ADOPTION_TREND_OPTIONS}
        >
          <SelectTrigger className="w-fit min-w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            alignItemWithTrigger={false}
            className="w-40"
            align="start"
          >
            {ADOPTION_TREND_OPTIONS.map((period) => (
              <SelectItem key={period.value} value={period.value}>
                {period.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FrameHeader>
      <FramePanel className="space-y-4">
        <div className="flex flex-col gap-1">
          <div className="text-muted-foreground text-xs font-medium">
            Latest ({currentPeriod.dateRange})
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-foreground text-xl leading-none font-semibold">
              {latestRate}%
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500 [&_svg]:size-4">
              <TrendingUp aria-hidden="true" />
              13.0%
            </span>
          </div>
        </div>

        <ChartContainer
          config={ADOPTION_TREND_CONFIG}
          className="h-[300px] w-full"
        >
          <ComposedChart
            accessibilityLayer
            data={filteredData}
            margin={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <defs>
              <linearGradient
                id="adoptionTrendGradient"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={ADOPTION_TREND_CONFIG.value.color}
                  stopOpacity={0.15}
                />
                <stop
                  offset="100%"
                  stopColor={ADOPTION_TREND_CONFIG.value.color}
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 3"
              stroke="var(--border)"
            />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              tick={{ fontSize: 12 }}
            />
            <YAxis hide />
            <ChartTooltip content={<CustomTooltip />} />
            <Area
              type="natural"
              dataKey="value"
              fill="url(#adoptionTrendGradient)"
              stroke="transparent"
            />
            <Line
              type="natural"
              dataKey="value"
              stroke={ADOPTION_TREND_CONFIG.value.color}
              strokeWidth={2}
              dot={false}
              activeDot={{
                r: 6,
                fill: ADOPTION_TREND_CONFIG.value.color,
                stroke: "white",
                strokeWidth: 2,
              }}
            />
          </ComposedChart>
        </ChartContainer>
      </FramePanel>
    </Frame>
  )
}

export function AdoptionOverviewRow({
  period,
  onPeriodChange,
  onToast,
}: {
  period: ReportingPeriod
  onPeriodChange: (period: ReportingPeriod) => void
  onToast: (title: string, description: string) => void
}) {
  return (
    <div className="grid gap-4 @5xl:grid-cols-2 [&>*]:min-w-0">
      <AdoptionStatsPanel
        period={period}
        onPeriodChange={onPeriodChange}
        onToast={onToast}
      />
      <AdoptionTrendPanel />
    </div>
  )
}