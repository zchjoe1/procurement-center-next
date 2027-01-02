import { useState } from "react"

import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import {
  TOTAL_COLOR,
  type ChartMode,
  type ChartSource,
  type PlanFilter,
  type RangeKey,
  type ViewState,
} from "./data"
import { DISPLAY_ICONS, RANGE_ICONS, UI_ICONS } from "./icons"
import { DEMO_SOURCE, formatMonth } from "./model"
import { useTriggerTooltip } from "./use-trigger-tooltip"
import { CAP_BOX, PlanSwatch } from "./value-faces"

export interface ChartActions {
  refresh: () => void
  downloadCsv: () => void
  copyData: () => void
  copySummary: () => void
  resetView: () => void
}

const MODES: { value: ChartMode; label: string }[] = [
  { value: "plans", label: "By Plan" },
  { value: "total", label: "Total" },
]

const LAYERS: { key: "values" | "forecast" | "gridlines"; label: string }[] = [
  { key: "values", label: "Value Labels" },
  { key: "forecast", label: "Month-end Forecast" },
  { key: "gridlines", label: "Gridlines" },
]

const ZH_MODE_LABEL: Record<ChartMode, string> = {
  plans: "按品类",
  total: "合计",
}

const ZH_LAYER_LABEL: Record<(typeof LAYERS)[number]["key"], string> = {
  values: "数值标签",
  forecast: "月末预计",
  gridlines: "网格线",
}

/**
 * The widget toolbar, grouped by purpose: scope (months and plan, attached),
 * view (the display menu), then actions (refresh and more, attached).
 */
// The toolbar sits at the header's right edge, placed by its own width. A
// slow device paints before its last group has arrived, and the first then
// stepped left as the rest landed (24px at 8x CPU). It shows once its last
// node, the marker that ends it, is in the document, as the app header's
// actions do.
const AWAIT_WHOLE = "[&:not(:has(>[data-toolbar-end]))]:invisible"
/** The marker AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
const TOOLBAR_END = <span data-toolbar-end hidden />

/** Shared with SelectTrigger so all three toolbar triggers render identically. */
const TRIGGER_CLASS =
  "flex w-fit items-center justify-between gap-1.5 rounded-md border border-input bg-input/20 px-2 py-1.5 text-xs/relaxed whitespace-nowrap transition-colors outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5"

export function ChartToolbar({
  view,
  onViewChange,
  filter,
  onFilterChange,
  refreshing,
  canReset,
  actions,
  source = DEMO_SOURCE,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
  filter: PlanFilter
  onFilterChange: (filter: PlanFilter) => void
  refreshing: boolean
  canReset: boolean
  actions: ChartActions
  source?: ChartSource
}) {
  const zh = source.locale === "zh"
  return (
    <div
      className={`flex flex-wrap items-center gap-2 max-sm:shrink-0 max-sm:flex-nowrap max-sm:gap-0.5 max-sm:[&_button]:gap-0.5 max-sm:[&_button]:px-1 ${AWAIT_WHOLE}`}
    >
      <ButtonGroup aria-label={zh ? "数据范围" : "Data scope"}>
        <RangeMenu
          range={view.range}
          onRangeChange={(range) => onViewChange({ range })}
          source={source}
        />
        <PlanMenu
          filter={filter}
          onFilterChange={onFilterChange}
          disabled={view.mode === "total"}
          source={source}
        />
      </ButtonGroup>
      <DisplayMenu view={view} onViewChange={onViewChange} source={source} />
      <ButtonGroup aria-label={zh ? "图表操作" : "Chart actions"}>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={
                  zh
                    ? refreshing
                      ? "正在刷新采购数据"
                      : "刷新采购数据"
                    : refreshing
                      ? "Refreshing revenue"
                      : "Refresh revenue"
                }
                aria-busy={refreshing}
                disabled={refreshing}
                onClick={actions.refresh}
              />
            }
          >
            {refreshing ? <Spinner /> : UI_ICONS.refresh}
          </TooltipTrigger>
          <TooltipContent>
            {zh ? "刷新采购数据" : "Refresh revenue"}
          </TooltipContent>
        </Tooltip>
        <MoreMenu actions={actions} canReset={canReset} source={source} />
      </ButtonGroup>
      {TOOLBAR_END}
    </div>
  )
}

const spanOf = (months: number, source: ChartSource) => {
  const from = source.months[Math.max(0, source.months.length - months)]
  const to = source.months[source.months.length - 1]
  return source.locale === "zh"
    ? `${formatMonth(from, source)} 至 ${formatMonth(to, source)}`
    : `${formatMonth(from)} to ${formatMonth(to)}`
}

// A single choice in a ReUI Select.
function RangeMenu({
  range,
  onRangeChange,
  source = DEMO_SOURCE,
}: {
  range: RangeKey
  onRangeChange: (range: RangeKey) => void
  source?: ChartSource
}) {
  const zh = source.locale === "zh"
  const current =
    source.ranges.find((option) => option.value === range) ??
    source.ranges[source.ranges.length - 1]
  return (
    <Select
      value={range}
      onValueChange={(value: string | null) => {
        const next = source.ranges.find((option) => option.value === value)
        if (next) onRangeChange(next.value)
      }}
    >
      <SelectTrigger
        size="sm"
        className="shrink-0 [&_[data-slot=select-value]]:flex-none [&_[data-slot=select-value]]:shrink-0 [&_[data-slot=select-value]]:overflow-visible"
        aria-label={`${zh ? "月份范围" : "Month range"}: ${current.label}, ${spanOf(current.months, source)}`}
      >
        <SelectValue>
          <span className="inline-flex max-sm:hidden">{UI_ICONS.calendar}</span>
          <span className={CAP_BOX}>{current.label}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        <SelectGroup>
          {source.ranges.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {RANGE_ICONS[option.value]}
              {option.label}
              <span className="ms-auto ps-6 text-xs text-muted-foreground tabular-nums">
                {spanOf(option.months, source)}
              </span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

// The display menu stays open while toggling, so several changes read at once.
function DisplayMenu({
  view,
  onViewChange,
  source = DEMO_SOURCE,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
  source?: ChartSource
}) {
  const zh = source.locale === "zh"
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className={`${TRIGGER_CLASS} h-6 shrink-0`}
          />
        }
      >
        <span className="inline-flex max-sm:hidden">{UI_ICONS.display}</span>
        <span className={CAP_BOX}>{zh ? "显示" : "Display"}</span>
        {UI_ICONS.chevron}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{zh ? "棱柱" : "Prisms"}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={view.mode}
            onValueChange={(value: string) => {
              const next = MODES.find((option) => option.value === value)
              if (next) onViewChange({ mode: next.value })
            }}
          >
            {MODES.map((option) => (
              <DropdownMenuRadioItem
                key={option.value}
                value={option.value}
                closeOnClick={false}
              >
                {DISPLAY_ICONS[option.value]}
                {zh ? ZH_MODE_LABEL[option.value] : option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>{zh ? "图层" : "Layers"}</DropdownMenuLabel>
          {LAYERS.map((layer) => (
            <DropdownMenuCheckboxItem
              key={layer.key}
              checked={view[layer.key]}
              onCheckedChange={(checked: boolean) =>
                onViewChange({ [layer.key]: checked })
              }
              closeOnClick={false}
            >
              {DISPLAY_ICONS[layer.key]}
              {zh ? ZH_LAYER_LABEL[layer.key] : layer.label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// A single choice in a ReUI Select.
function PlanMenu({
  filter,
  onFilterChange,
  disabled,
  source = DEMO_SOURCE,
}: {
  filter: PlanFilter
  onFilterChange: (filter: PlanFilter) => void
  disabled: boolean
  source?: ChartSource
}) {
  const zh = source.locale === "zh"
  const plan = source.plans.find((item) => item.id === filter)
  return (
    <Select
      value={filter}
      disabled={disabled}
      onValueChange={(value: string | null) => {
        const next = source.plans.find((item) => item.id === value)
        onFilterChange(next?.id ?? "all")
      }}
    >
      <SelectTrigger
        size="sm"
        className="shrink-0 [&_[data-slot=select-value]]:flex-none [&_[data-slot=select-value]]:shrink-0 [&_[data-slot=select-value]]:overflow-visible"
        aria-label={`${zh ? "品类" : "Plan shown"}: ${plan?.name ?? (zh ? "全部品类" : "All plans")}`}
      >
        <SelectValue>
          {/* The swatch takes an icon's slot, so it centres like the other
              triggers' leading glyphs. */}
          <span className="flex size-4 items-center justify-center max-sm:hidden">
            <PlanSwatch color={plan?.color ?? TOTAL_COLOR} />
          </span>
          <span className={CAP_BOX}>
            {plan?.name ?? (zh ? "全部品类" : "All Plans")}
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end" alignItemWithTrigger={false}>
        <SelectGroup>
          <SelectItem value="all">
            {/* The swatch stands in for an icon, centred in its slot. */}
            <span className="flex size-4 items-center justify-center">
              <PlanSwatch color={TOTAL_COLOR} />
            </span>
            {zh ? "全部品类" : "All Plans"}
          </SelectItem>
          {source.plans.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              <span className="flex size-4 items-center justify-center">
                <PlanSwatch color={item.color} />
              </span>
              {item.name}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

function MoreMenu({
  actions,
  canReset,
  source = DEMO_SOURCE,
}: {
  actions: ChartActions
  canReset: boolean
  source?: ChartSource
}) {
  const zh = source.locale === "zh"
  const [open, setOpen] = useState(false)
  const hint = useTriggerTooltip(open)
  return (
    <DropdownMenu open={open} onOpenChange={(next: boolean) => setOpen(next)}>
      <Tooltip {...hint.tooltip}>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label={zh ? "更多操作" : "More actions"}
                  {...hint.triggerProps}
                />
              }
            />
          }
        >
          {UI_ICONS.more}
        </TooltipTrigger>
        <TooltipContent>{zh ? "更多操作" : "More actions"}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{zh ? "导出" : "Export"}</DropdownMenuLabel>
          <DropdownMenuItem onClick={actions.downloadCsv}>
            {UI_ICONS.download}
            {zh ? "下载 CSV" : "Download CSV"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={actions.copyData}>
            {UI_ICONS.table}
            {zh ? "复制数据" : "Copy Data"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={actions.copySummary}>
            {UI_ICONS.summary}
            {zh ? "复制摘要" : "Copy Summary"}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem disabled={!canReset} onClick={actions.resetView}>
            {UI_ICONS.reset}
            {zh ? "重置视图" : "Reset View"}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
