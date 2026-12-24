"use client"

/**
 * Call analytics overview: toolbar filters, metric tiles over one call chart, agents and integrations.
 * Tiles, chart and agent ranking all derive during render from the hourly rows in data.tsx.
 * Customize: swap the rows in data.tsx; filter rules live in selectCallRecords.
 */
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { Badge, type BadgeProps } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts"
import { toast } from "sonner"

import { GoogleMeet } from "@/components/ui/svgs/googleMeet"
import { Openai } from "@/components/ui/svgs/openai"
import { OpenaiDark } from "@/components/ui/svgs/openaiDark"
import { Slack } from "@/components/ui/svgs/slack"
import { Zoom } from "@/components/ui/svgs/zoom"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { ArrowRightIcon, BarChart3, CalendarIcon, CircleCheckIcon, ExternalLinkIcon, FilterIcon, Headphones, HelpCircleIcon, InfoIcon, NetworkIcon, Plug, PlusIcon, SettingsIcon } from "lucide-react"

import {
  agentScopeOptions,
  businessHours,
  callAgents,
  callChartConfig,
  callDays,
  callVolumeData,
  chartToggleOptions,
  daysFilterOptions,
  DEMO_DAY_COUNT,
  hoursFilterOptions,
  intervalOptions,
  overviewMetrics,
  rangeOptions,
  type AgentScope,
  type AgentTone,
  type CallAgent,
  type CallRecord,
  type ChartToggle,
  type DaysFilter,
  type HoursFilter,
  type IntervalKey,
  type MetricKey,
  type RangeKey,
  type SelectOption,
} from "./data"

interface CallView {
  range: RangeKey
  interval: IntervalKey
  scope: AgentScope
  hours: HoursFilter
  days: DaysFilter
}

interface CallTotals {
  calls: number
  talkSeconds: number
  credits: number
  llmCost: number
}

type MetricValues = Record<MetricKey, number>

type ChartPoint = MetricValues & {
  key: string
  day: number
  tooltipLabel: string
}

type ChartToggles = Record<ChartToggle, boolean>

export interface AgentRow {
  agent: CallAgent
  calls: number
  share: number
  barPercent: number
  /** 供应商采购吨数（unit='吨' 的 qty 之和），供「数量」指标使用。 */
  tons?: number
}

type AgentMetricFilter = "calls" | "share" | "count"

type IntegrationId =
  "openai" | "slack" | "voice-gateway" | "google-meet" | "zoom"

type IntegrationStatus = "live" | "syncing" | "expired" | "off"

type IntegrationItem = {
  id: IntegrationId
  name: string
  description: string
  logo: ReactNode
}

const defaultView: CallView = {
  range: "7d",
  interval: "daily",
  scope: "all",
  hours: "all",
  days: "all",
}

const defaultChartToggles: ChartToggles = {
  minMax: true,
  area: true,
  smooth: true,
}

const UNDO_TOAST_MS = 8000

const TOAST_SUCCESS_ICON = (
  <CircleCheckIcon className="text-success size-4" aria-hidden="true" />
)

const TOAST_INFO_ICON = (
  <InfoIcon className="text-info size-4" aria-hidden="true" />
)

const countFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
})
const creditRateFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const usdFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})
const usdPerCallFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
})

const metricById = new Map(overviewMetrics.map((metric) => [metric.id, metric]))
const agentById = new Map(callAgents.map((agent) => [agent.id, agent]))

const agentMetricFilters: { value: AgentMetricFilter; label: string }[] = [
  { value: "calls", label: "金额" },
  { value: "share", label: "占比" },
  { value: "count", label: "数量" },
]

const agentTones: Record<
  AgentTone,
  { dot: string; fill: string; text: string }
> = {
  blue: {
    dot: "bg-blue-500",
    fill: "bg-blue-500",
    text: "text-blue-600 dark:text-blue-400",
  },
  violet: {
    dot: "bg-violet-500",
    fill: "bg-violet-500",
    text: "text-violet-600 dark:text-violet-400",
  },
  amber: {
    dot: "bg-amber-500",
    fill: "bg-amber-500",
    text: "text-amber-600 dark:text-amber-400",
  },
  emerald: {
    dot: "bg-emerald-500",
    fill: "bg-emerald-500",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  rose: {
    dot: "bg-rose-500",
    fill: "bg-rose-500",
    text: "text-rose-600 dark:text-rose-400",
  },
  cyan: {
    dot: "bg-cyan-500",
    fill: "bg-cyan-500",
    text: "text-cyan-600 dark:text-cyan-400",
  },
  indigo: {
    dot: "bg-indigo-500",
    fill: "bg-indigo-500",
    text: "text-indigo-600 dark:text-indigo-400",
  },
}

const integrationStatusFaces: Record<
  IntegrationStatus,
  { label: string; variant: BadgeProps["variant"]; action: string }
> = {
  live: { label: "Live", variant: "success-light", action: "Disconnect" },
  syncing: { label: "Syncing", variant: "info-light", action: "Disconnect" },
  expired: { label: "Expired", variant: "warning-light", action: "Reconnect" },
  off: { label: "Off", variant: "outline", action: "Connect" },
}

const integrationItems: IntegrationItem[] = [
  {
    id: "openai",
    name: "OpenAI",
    description: "Transcripts and response traces",
    logo: (
      <>
        <Openai className="size-6 dark:hidden" aria-hidden="true" />
        <OpenaiDark className="hidden size-6 dark:block" aria-hidden="true" />
      </>
    ),
  },
  {
    id: "slack",
    name: "Slack",
    description: "Escalation alerts and handoffs",
    logo: <Slack className="size-6" aria-hidden="true" />,
  },
  {
    id: "voice-gateway",
    name: "Voice Gateway",
    description: "SIP routing and failover",
    logo: (
      <IconTile size="sm">
        <NetworkIcon aria-hidden="true" />
      </IconTile>
    ),
  },
  {
    id: "google-meet",
    name: "Google Meet",
    description: "Meetings and call context",
    logo: <GoogleMeet className="size-6" aria-hidden="true" />,
  },
  {
    id: "zoom",
    name: "Zoom",
    description: "Voice sessions and recordings",
    logo: <Zoom className="size-6" aria-hidden="true" />,
  },
]

const initialIntegrationStatus: Record<IntegrationId, IntegrationStatus> = {
  openai: "live",
  slack: "live",
  "voice-gateway": "live",
  "google-meet": "syncing",
  zoom: "expired",
}

function isAgentMetricFilter(value: string | null): value is AgentMetricFilter {
  return value === "calls" || value === "share" || value === "count"
}

function isConnected(status: IntegrationStatus) {
  return status === "live" || status === "syncing"
}

function optionLabel<T extends string>(options: SelectOption<T>[], value: T) {
  return options.find((option) => option.value === value)?.label ?? value
}

function rangeDays(range: RangeKey) {
  return (
    rangeOptions.find((option) => option.value === range)?.days ??
    DEMO_DAY_COUNT
  )
}

function isIntervalAvailable(interval: IntervalKey, range: RangeKey) {
  const option = intervalOptions.find((item) => item.value === interval)
  const days = rangeDays(range)
  return option ? days >= option.minDays && days <= option.maxDays : false
}

function formatHour(hour: number) {
  return `${String(hour).padStart(2, "0")}:00`
}

function formatMetricValue(metric: MetricKey, value: number) {
  switch (metric) {
    case "avgDuration": {
      const seconds = Math.round(value)
      return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
    }
    case "avgCost":
      return creditRateFormat.format(value)
    case "llmCost":
      return usdFormat.format(value)
    case "avgLlmCost":
      return usdPerCallFormat.format(value)
    default:
      return countFormat.format(value)
  }
}

function summarizeView(view: CallView) {
  const parts = [
    optionLabel(rangeOptions, view.range),
    optionLabel(intervalOptions, view.interval),
    optionLabel(agentScopeOptions, view.scope),
  ]
  if (view.hours !== "all")
    parts.push(optionLabel(hoursFilterOptions, view.hours))
  if (view.days !== "all") parts.push(optionLabel(daysFilterOptions, view.days))
  return parts.join(", ")
}

function matchesHours(filter: HoursFilter, hour: number) {
  if (filter === "all") return true
  const inBusinessHours =
    hour >= businessHours.start && hour < businessHours.end
  return filter === "business" ? inBusinessHours : !inBusinessHours
}

function matchesDays(filter: DaysFilter, weekday: number) {
  if (filter === "all") return true
  const weekend = weekday === 0 || weekday === 6
  return filter === "weekends" ? weekend : !weekend
}

// customize: every toolbar filter is applied here, once, before any total is summed.
function selectCallRecords(view: CallView) {
  const firstDay = DEMO_DAY_COUNT - rangeDays(view.range)

  return callVolumeData.filter((record) => {
    const group = agentById.get(record.agentId)?.group
    const weekday = callDays[record.day]?.weekday ?? 0

    return (
      record.day >= firstDay &&
      (view.scope === "all" || group === view.scope) &&
      matchesHours(view.hours, record.hour) &&
      matchesDays(view.days, weekday)
    )
  })
}

function emptyTotals(): CallTotals {
  return { calls: 0, talkSeconds: 0, credits: 0, llmCost: 0 }
}

function addRecord(totals: CallTotals, record: CallRecord) {
  totals.calls += record.calls
  totals.talkSeconds += record.talkSeconds
  totals.credits += record.credits
  totals.llmCost += record.llmCost
}

function toMetricValues(totals: CallTotals): MetricValues {
  const perCall = (value: number) =>
    totals.calls > 0 ? value / totals.calls : 0

  return {
    calls: totals.calls,
    avgDuration: perCall(totals.talkSeconds),
    totalCost: totals.credits,
    avgCost: perCall(totals.credits),
    llmCost: totals.llmCost,
    avgLlmCost: perCall(totals.llmCost),
  }
}

function sumRecords(records: CallRecord[]) {
  const totals = emptyTotals()
  for (const record of records) addRecord(totals, record)
  return totals
}

function bucketRecords(records: CallRecord[], view: CallView): ChartPoint[] {
  const firstDay = DEMO_DAY_COUNT - rangeDays(view.range)
  const buckets = new Map<number, { day: number; totals: CallTotals }>()

  for (const record of records) {
    const week = Math.floor((record.day - firstDay) / 7)
    const order =
      view.interval === "hourly"
        ? record.day * 24 + record.hour
        : view.interval === "weekly"
          ? week
          : record.day
    const bucket = buckets.get(order) ?? {
      day: view.interval === "weekly" ? firstDay + week * 7 : record.day,
      totals: emptyTotals(),
    }
    addRecord(bucket.totals, record)
    buckets.set(order, bucket)
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => a - b)
    .map(([order, bucket]) => {
      const dayLabel = callDays[bucket.day]?.label ?? ""
      const tooltipLabel =
        view.interval === "hourly"
          ? `${dayLabel}, ${formatHour(order % 24)}`
          : view.interval === "weekly"
            ? `Week of ${dayLabel}`
            : dayLabel

      return {
        key: String(order),
        day: bucket.day,
        tooltipLabel,
        ...toMetricValues(bucket.totals),
      }
    })
}

function rankAgents(records: CallRecord[], scope: AgentScope): AgentRow[] {
  const callsByAgent = new Map<string, number>()
  for (const record of records) {
    callsByAgent.set(
      record.agentId,
      (callsByAgent.get(record.agentId) ?? 0) + record.calls
    )
  }

  const ranked = callAgents
    .filter((agent) => scope === "all" || agent.group === scope)
    .map((agent) => ({ agent, calls: callsByAgent.get(agent.id) ?? 0 }))
    .sort((a, b) => b.calls - a.calls)
  const total = ranked.reduce((sum, row) => sum + row.calls, 0)
  const top = ranked[0]?.calls ?? 0

  return ranked.map((row) => ({
    ...row,
    share: total > 0 ? (row.calls / total) * 100 : 0,
    barPercent: top > 0 ? (row.calls / top) * 100 : 0,
  }))
}

function FilterSelect<T extends string>({
  options,
  value,
  onValueChange,
  icon,
  "aria-label": ariaLabel,
}: {
  options: (SelectOption<T> & { disabled?: boolean })[]
  value: T
  onValueChange: (value: T) => void
  icon?: ReactNode
  "aria-label": string
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        const option = options.find((item) => item.value === next)
        if (option) onValueChange(option.value)
      }}
      items={options}
    >
      <SelectTrigger className="w-40" aria-label={ariaLabel}>
        {icon}
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              disabled={option.disabled}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

function OverviewToolbar({
  view,
  onViewChange,
  chartToggles,
  onChartTogglesChange,
  onAddReport,
}: {
  view: CallView
  onViewChange: (view: CallView) => void
  chartToggles: ChartToggles
  onChartTogglesChange: (toggles: ChartToggles) => void
  onAddReport: () => void
}) {
  const filterCount =
    (view.hours === "all" ? 0 : 1) + (view.days === "all" ? 0 : 1)
  const intervalChoices = intervalOptions.map((option) => ({
    ...option,
    disabled: !isIntervalAvailable(option.value, view.range),
  }))

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2.5">
        <FilterSelect
          options={rangeOptions}
          value={view.range}
          onValueChange={(range) =>
            onViewChange({
              ...view,
              range,
              // A range the current interval cannot chart falls back to daily.
              interval: isIntervalAvailable(view.interval, range)
                ? view.interval
                : "daily",
            })
          }
          icon={
            <CalendarIcon className="size-4" aria-hidden="true" />
          }
          aria-label="Date range"
        />
        <FilterSelect
          options={intervalChoices}
          value={view.interval}
          onValueChange={(interval) => onViewChange({ ...view, interval })}
          aria-label="Aggregation interval"
        />
        <FilterSelect
          options={agentScopeOptions}
          value={view.scope}
          onValueChange={(scope) => onViewChange({ ...view, scope })}
          aria-label="Agent scope"
        />
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant={filterCount > 0 ? "secondary" : "outline"}
              />
            }
          >
            {filterCount > 0 ? (
              <FilterIcon aria-hidden="true" />
            ) : (
              <PlusIcon aria-hidden="true" />
            )}
            {filterCount === 0
              ? "Add Filter"
              : `${filterCount} ${filterCount === 1 ? "Filter" : "Filters"}`}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-auto">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Hours</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={view.hours}
                onValueChange={(value) => {
                  const option = hoursFilterOptions.find(
                    (item) => item.value === value
                  )
                  if (option) onViewChange({ ...view, hours: option.value })
                }}
              >
                {hoursFilterOptions.map((option) => (
                  <DropdownMenuRadioItem
                    key={option.value}
                    value={option.value}
                  >
                    {option.icon}
                    {option.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Days</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={view.days}
                onValueChange={(value) => {
                  const option = daysFilterOptions.find(
                    (item) => item.value === value
                  )
                  if (option) onViewChange({ ...view, days: option.value })
                }}
              >
                {daysFilterOptions.map((option) => (
                  <DropdownMenuRadioItem
                    key={option.value}
                    value={option.value}
                  >
                    {option.icon}
                    {option.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto sm:justify-end">
        <Button type="button" onClick={onAddReport}>
          <PlusIcon aria-hidden="true" />
          Add
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button type="button" variant="outline" />}
          >
            <SettingsIcon aria-hidden="true" />
            Configure
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Chart</DropdownMenuLabel>
              {chartToggleOptions.map((option) => (
                <DropdownMenuCheckboxItem
                  key={option.value}
                  checked={chartToggles[option.value]}
                  onCheckedChange={(checked) =>
                    onChartTogglesChange({
                      ...chartToggles,
                      [option.value]: checked,
                    })
                  }
                >
                  {option.icon}
                  {option.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}

function OverviewChart({
  series,
  metricValues,
  interval,
  activeMetric,
  onActiveMetricChange,
  chartToggles,
  onViewMore,
}: {
  series: ChartPoint[]
  metricValues: MetricValues
  interval: IntervalKey
  activeMetric: MetricKey
  onActiveMetricChange: (metric: MetricKey) => void
  chartToggles: ChartToggles
  onViewMore: () => void
}) {
  const selectedMetric = metricById.get(activeMetric) ?? overviewMetrics[0]
  const pointValues = series.map((point) => point[activeMetric])
  const minMetricValue = pointValues.length ? Math.min(...pointValues) : 0
  const maxMetricValue = pointValues.length ? Math.max(...pointValues) : 0
  const domainPadding =
    (maxMetricValue - minMetricValue) * 0.2 || maxMetricValue * 0.1 || 1
  const metricDomain: [number, number] = [
    Math.max(0, minMetricValue - domainPadding),
    maxMetricValue + domainPadding,
  ]
  const tooltipLabels = new Map(
    series.map((point) => [point.key, point.tooltipLabel])
  )
  const dayLabels = new Map(
    series.map((point) => [point.key, callDays[point.day]?.label ?? ""])
  )
  // Hourly series tick once per day, on that day's first bucket.
  const hourlyTicks =
    interval === "hourly"
      ? series
          .filter(
            (point, index) =>
              index === 0 || series[index - 1]?.day !== point.day
          )
          .map((point) => point.key)
      : undefined
  const lineType = chartToggles.smooth ? "natural" : "linear"

  return (
    <Frame stacked className="w-full overflow-hidden">
      <FrameHeader className="p-0!">
        <div className="grid sm:grid-cols-3 lg:grid-cols-6">
          {overviewMetrics.map((metric, index) => {
            const active = metric.id === activeMetric

            return (
              <button
                key={metric.id}
                type="button"
                className={cn(
                  "focus-visible:ring-ring/50 group hover:bg-muted/40 hover:text-foreground relative flex min-h-18 min-w-0 flex-col items-start justify-center gap-1 border-b px-4 py-3 text-start transition-colors outline-none focus-visible:z-10 focus-visible:ring-[3px] sm:border-b-0",
                  index % 3 !== 2 && "sm:border-e",
                  index < overviewMetrics.length - 1 && "lg:border-e",
                  active ? "bg-muted/60 text-foreground" : "text-foreground"
                )}
                aria-pressed={active}
                onClick={() => onActiveMetricChange(metric.id)}
              >
                <span
                  className={cn(
                    "text-xs transition-colors",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground group-hover:text-foreground"
                  )}
                >
                  {metric.label}
                </span>
                <span className="text-sm font-semibold tabular-nums transition-colors">
                  {formatMetricValue(metric.id, metricValues[metric.id])}
                  {metric.detail ? (
                    <span className="text-muted-foreground ms-1 text-xs font-normal transition-colors">
                      {metric.detail}
                    </span>
                  ) : null}
                </span>
                {active ? (
                  <span
                    className="bg-foreground absolute inset-x-4 bottom-0 h-0.5"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            )
          })}
        </div>
      </FrameHeader>

      <FramePanel className="p-0!">
        <div className="px-4 pt-6 pb-3">
          {chartToggles.minMax ? (
            <div className="text-muted-foreground mb-5 flex flex-wrap items-center justify-end gap-2 text-xs">
              <span>
                Min{" "}
                <span className="text-foreground font-medium tabular-nums">
                  {formatMetricValue(activeMetric, minMetricValue)}
                </span>
              </span>
              <span
                aria-hidden="true"
                className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"
              />
              <span>
                Max{" "}
                <span className="text-foreground font-medium tabular-nums">
                  {formatMetricValue(activeMetric, maxMetricValue)}
                </span>
              </span>
            </div>
          ) : null}

          <ChartContainer
            config={callChartConfig}
            className="h-[400px] w-full"
            initialDimension={{ width: 900, height: 400 }}
          >
            <ComposedChart
              accessibilityLayer
              data={series}
              margin={{ top: 20, right: 8, bottom: 0, left: 0 }}
            >
              <defs>
                <pattern
                  id="dashboard-4-call-volume-stripe"
                  patternUnits="userSpaceOnUse"
                  width="6"
                  height="6"
                >
                  <rect
                    width="6"
                    height="6"
                    fill={`var(--color-${activeMetric})`}
                    opacity="0.04"
                  />
                  <path
                    d="M0,6 L6,0"
                    stroke={`var(--color-${activeMetric})`}
                    strokeWidth="0.8"
                    opacity="0.15"
                  />
                </pattern>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="key"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                ticks={hourlyTicks}
                tickFormatter={(key) => dayLabels.get(String(key)) ?? ""}
                interval="preserveStartEnd"
              />
              <YAxis hide domain={metricDomain} />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    indicator="dot"
                    className="min-w-40 gap-2.5"
                    labelFormatter={(value) => (
                      <div className="border-border/50 mb-0.5 border-b pb-2">
                        <span className="text-xs font-medium">
                          {tooltipLabels.get(String(value)) ?? value}
                        </span>
                      </div>
                    )}
                    formatter={(value, name) => {
                      const metricKey = name as MetricKey
                      const metric = metricById.get(metricKey) ?? selectedMetric

                      return (
                        <div className="flex w-full items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5">
                            <div
                              className="size-2.5 shrink-0 rounded-full bg-(--metric-color)"
                              style={
                                {
                                  "--metric-color": `var(--color-${metricKey})`,
                                } as CSSProperties
                              }
                            />
                            <span className="text-muted-foreground">
                              {metric.label}
                            </span>
                          </div>
                          <span className="text-foreground font-semibold tabular-nums">
                            {formatMetricValue(metricKey, Number(value))}
                          </span>
                        </div>
                      )
                    }}
                  />
                }
              />
              {chartToggles.area ? (
                <Area
                  key={activeMetric}
                  type={lineType}
                  dataKey={activeMetric}
                  fill="url(#dashboard-4-call-volume-stripe)"
                  stroke="none"
                  connectNulls
                  legendType="none"
                  tooltipType="none"
                />
              ) : null}
              <Line
                key={`${activeMetric}-line`}
                type={lineType}
                dataKey={activeMetric}
                stroke={`var(--color-${activeMetric})`}
                strokeWidth={1}
                dot={false}
                activeDot={{
                  r: 3,
                  fill: "var(--background)",
                  stroke: `var(--color-${activeMetric})`,
                  strokeWidth: 2,
                }}
                connectNulls
                isAnimationActive={false}
              />
            </ComposedChart>
          </ChartContainer>

          <div className="mt-2 flex justify-end">
            <Button type="button" variant="outline" onClick={onViewMore}>
              View more
              <ArrowRightIcon aria-hidden="true" />
            </Button>
          </div>
        </div>
      </FramePanel>
    </Frame>
  )
}

function AgentsPanel({ rows }: { rows: AgentRow[] }) {
  const [agentMetric, setAgentMetric] = useState<AgentMetricFilter>("calls")
  const maxTons = useMemo(
    () => Math.max(...rows.map((row) => row.tons ?? 0), 0),
    [rows]
  )

  return (
    <Frame stacked className="min-h-full w-full overflow-hidden">
      <FrameHeader className="flex-row items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <IconTile size="sm" aria-hidden="true">
              <BarChart3 />
            </IconTile>
            <FrameTitle>供应商采购额排行</FrameTitle>
            <HelpCircleIcon className="text-muted-foreground size-3.5" aria-hidden="true" />
          </div>
        </div>

        <Select
          value={agentMetric}
          onValueChange={(value) => {
            if (isAgentMetricFilter(value)) setAgentMetric(value)
          }}
          items={agentMetricFilters}
        >
          <SelectTrigger
            aria-label="指标"
            className="min-w-28 shrink-0"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end" alignItemWithTrigger={false}>
            <SelectGroup>
              {agentMetricFilters.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </FrameHeader>

      <FramePanel className="p-0!">
        <div className="space-y-3 px-4 py-4">
          {rows.map((row) => {
            const tone = agentTones[row.agent.tone]
            // Share is of all calls in view; the bar is scaled to the top agent.
            const value =
              agentMetric === "calls"
                ? row.calls
                  ? `${countFormat.format(row.calls)} 万元`
                  : "—"
                : agentMetric === "count"
                  ? row.tons
                    ? `${countFormat.format(row.tons)} 吨`
                    : "—"
                  : `${Math.round(row.share)}%`
            const barPercent =
              agentMetric === "count"
                ? maxTons > 0
                  ? ((row.tons ?? 0) / maxTons) * 100
                  : 0
                : row.barPercent

            return (
              <div
                key={row.agent.id}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-3"
              >
                <div className="bg-muted relative h-8 min-w-0 overflow-hidden rounded-full">
                  <div
                    className={cn(
                      "absolute inset-y-0 start-0 rounded-full opacity-20",
                      tone.fill
                    )}
                    style={{ width: `${barPercent}%` }}
                    aria-hidden="true"
                  />
                  <span className="relative z-10 flex h-full min-w-0 items-center gap-2 px-3 text-xs font-medium">
                    <span
                      className={cn("size-2 shrink-0 rounded-full", tone.dot)}
                      aria-hidden="true"
                    />
                    <span className="truncate">{row.agent.name}</span>
                  </span>
                </div>
                <span
                  className={cn(
                    "justify-self-end text-end text-xs font-semibold tabular-nums",
                    tone.text
                  )}
                >
                  {value}
                </span>
              </div>
            )
          })}
        </div>
      </FramePanel>
    </Frame>
  )
}

function IntegrationRow({
  item,
  status,
  onAction,
  showSeparator,
}: {
  item: IntegrationItem
  status: IntegrationStatus
  onAction: (trigger: HTMLElement) => void
  showSeparator: boolean
}) {
  const face = integrationStatusFaces[status]

  return (
    <li>
      <Item size="sm" className="gap-3 px-3 py-3">
        <ItemMedia className="size-8">{item.logo}</ItemMedia>

        <ItemContent className="min-w-0 gap-0.5">
          <ItemTitle className="text-sm font-medium">{item.name}</ItemTitle>
          <ItemDescription className="truncate text-xs">
            {item.description}
          </ItemDescription>
        </ItemContent>

        <ItemActions className="ms-auto flex-wrap justify-end gap-2">
          <Badge variant={face.variant}>{face.label}</Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={(event) => onAction(event.currentTarget)}
          >
            {face.action}
          </Button>
        </ItemActions>
      </Item>
      {showSeparator ? (
        <Separator className="mx-3 w-auto border-t border-dashed bg-transparent" />
      ) : null}
    </li>
  )
}

function IntegrationsPanel() {
  const [statusById, setStatusById] = useState(initialIntegrationStatus)
  const [confirmOpen, setConfirmOpen] = useState(false)
  // Kept after close so the dialog copy holds through its exit animation.
  const [pendingId, setPendingId] = useState<IntegrationId | null>(null)
  const focusTargetRef = useRef<HTMLElement | null>(null)
  const pending = integrationItems.find((item) => item.id === pendingId)
  const connectedCount = integrationItems.filter((item) =>
    isConnected(statusById[item.id])
  ).length

  function changeStatus(
    item: IntegrationItem,
    next: IntegrationStatus,
    title: string
  ) {
    const previous = statusById[item.id]
    setStatusById((current) => ({ ...current, [item.id]: next }))
    toast.success(title, {
      description: item.name,
      icon: TOAST_SUCCESS_ICON,
      duration: UNDO_TOAST_MS,
      action: {
        label: "Undo",
        onClick: () =>
          setStatusById((current) => ({ ...current, [item.id]: previous })),
      },
    })
  }

  function handleRowAction(item: IntegrationItem, trigger: HTMLElement) {
    const status = statusById[item.id]

    if (isConnected(status)) {
      focusTargetRef.current = trigger
      setPendingId(item.id)
      setConfirmOpen(true)
      return
    }

    changeStatus(
      item,
      "live",
      status === "expired" ? "Integration reconnected" : "Integration connected"
    )
  }

  function handleConfirmDisconnect() {
    setConfirmOpen(false)
    if (pending) changeStatus(pending, "off", "Integration disconnected")
  }

  return (
    <Frame stacked className="min-h-full w-full">
      <FrameHeader className="flex-row items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile size="sm" aria-hidden="true">
            <Plug />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>Integrations</FrameTitle>
            <FrameDescription>Connections for voice ops</FrameDescription>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            toast.info("Integrations", {
              description: `${connectedCount} of ${integrationItems.length} connected.`,
              icon: TOAST_INFO_ICON,
            })
          }
        >
          Manage
          <ExternalLinkIcon aria-hidden="true" className="opacity-50" />
        </Button>
      </FrameHeader>

      <FramePanel className="p-0!">
        <ul className="flex flex-col">
          {integrationItems.map((item, index) => (
            <IntegrationRow
              key={item.id}
              item={item}
              status={statusById[item.id]}
              onAction={(trigger) => handleRowAction(item, trigger)}
              showSeparator={index < integrationItems.length - 1}
            />
          ))}
        </ul>
      </FramePanel>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent
          size="sm"
          finalFocus={() => focusTargetRef.current ?? true}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect Integration?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="text-foreground font-medium">
                {pending?.name}
              </span>{" "}
              stops sending data to this workspace until you connect it again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleConfirmDisconnect}
            >
              Disconnect Integration
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Frame>
  )
}

export function Dashboard() {
  const [view, setView] = useState<CallView>(defaultView)
  const [activeMetric, setActiveMetric] = useState<MetricKey>("calls")
  const [chartToggles, setChartToggles] =
    useState<ChartToggles>(defaultChartToggles)

  const records = selectCallRecords(view)
  const metricValues = toMetricValues(sumRecords(records))
  const series = bucketRecords(records, view)
  const agentRows = rankAgents(records, view.scope)
  const viewSummary = summarizeView(view)

  function handleAddReport() {
    toast.success("Report created", {
      description: `${metricById.get(activeMetric)?.label ?? "Calls"}, ${viewSummary}`,
      icon: TOAST_SUCCESS_ICON,
    })
  }

  function handleViewMore() {
    toast.info("Call log", {
      description: `${countFormat.format(metricValues.calls)} calls match this view.`,
      icon: TOAST_INFO_ICON,
    })
  }

  return (
    <div className="text-foreground @container mx-auto flex w-full max-w-6xl flex-col gap-3">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <span className="text-muted-foreground inline-flex items-center gap-1.5 pb-1 text-xs font-medium">
            <Headphones className="size-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            Active Calls
            <span className="text-foreground tabular-nums">294</span>
          </span>
        </div>
        <OverviewToolbar
          view={view}
          onViewChange={setView}
          chartToggles={chartToggles}
          onChartTogglesChange={setChartToggles}
          onAddReport={handleAddReport}
        />
      </header>

      <OverviewChart
        series={series}
        metricValues={metricValues}
        interval={view.interval}
        activeMetric={activeMetric}
        onActiveMetricChange={setActiveMetric}
        chartToggles={chartToggles}
        onViewMore={handleViewMore}
      />

      <section className="grid gap-1 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <AgentsPanel rows={agentRows} />
        <IntegrationsPanel />
      </section>
    </div>
  )
}

/**
 * 只导出「Most Called Agents」这一张卡。
 *
 * rows 由调用方传入（采购分析页用供应商数据适配成同样的形状）。
 * 只换 rows；指标下拉补「数量」（采购吨数），仅随吨数文案微调右列宽度。
 */
export function MostCalledAgents({ rows }: { rows: AgentRow[] }) {
  return <AgentsPanel rows={rows} />
}
