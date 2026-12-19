import { useState, type RefObject } from "react"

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
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { AccentPicker } from "./accent-picker"
import {
  curveOptions,
  granularityOptions,
  layerOptions,
  trendOptions,
  type ViewState,
} from "./data"
import { CURVE_ICONS, LAYER_ICONS, TREND_ICONS, UI_ICONS } from "./icons"
import { useTriggerTooltip } from "./use-trigger-tooltip"
import { SeriesSwatch } from "./value-faces"

export interface ChartActions {
  refresh: () => void
  expand: () => void
  downloadCsv: () => void
  copyData: () => void
  copySummary: () => void
  resetView: () => void
}

/**
 * The widget toolbar: the period grain, the display menu and the trend, then
 * one attached group of icon actions. It wraps between groups, never inside.
 */
export function ChartToolbar({
  view,
  onViewChange,
  accent,
  onAccentChange,
  refreshing,
  expanded,
  expandRef,
  canReset,
  actions,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
  accent: string | null
  onAccentChange: (next: string | null) => void
  refreshing: boolean
  /** Whether the expanded view is open, so its trigger's hint can rest. */
  expanded: boolean
  expandRef: RefObject<HTMLButtonElement | null>
  canReset: boolean
  actions: ChartActions
}) {
  const expandHint = useTriggerTooltip(expanded)
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Re-clicking the pressed item sends an empty array; the guard keeps
          a grain selected. */}
      <ToggleGroup
        multiple={false}
        value={[view.granularity]}
        onValueChange={(value: string[]) => {
          const next = granularityOptions.find(
            (option) => option.value === value[0]
          )
          if (next) onViewChange({ granularity: next.value })
        }}
        variant="outline"
        size="sm"
        spacing={0}
        aria-label="统计粒度"
      >
        {granularityOptions.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            aria-label={`按${option.label}`}
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <DisplayMenu view={view} onViewChange={onViewChange} />
      <TrendMenu view={view} onViewChange={onViewChange} />
      <ButtonGroup aria-label="图表操作">
        <AccentPicker accent={accent} onAccentChange={onAccentChange} />
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={refreshing ? "正在刷新数据" : "刷新数据"}
                aria-busy={refreshing}
                disabled={refreshing}
                onClick={actions.refresh}
              />
            }
          >
            {refreshing ? <Spinner /> : UI_ICONS.refresh}
          </TooltipTrigger>
          <TooltipContent>刷新数据</TooltipContent>
        </Tooltip>
        <Tooltip {...expandHint.tooltip}>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                ref={expandRef}
                aria-label="展开图表"
                onClick={actions.expand}
                {...expandHint.triggerProps}
              />
            }
          >
            {UI_ICONS.expand}
          </TooltipTrigger>
          <TooltipContent>展开图表</TooltipContent>
        </Tooltip>
        <MoreMenu actions={actions} canReset={canReset} />
      </ButtonGroup>
    </div>
  )
}

// The display menu stays open while toggling, so several changes read at once.
function DisplayMenu({
  view,
  onViewChange,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button type="button" variant="outline" size="sm" />}
      >
        显示
        {UI_ICONS.chevron}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>对比</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={view.compare}
            onCheckedChange={(checked: boolean) =>
              onViewChange({ compare: checked })
            }
            closeOnClick={false}
          >
            {/* The series face stands in for an icon, centered in its slot. */}
            <span className="flex size-4 items-center justify-center">
              <SeriesSwatch series="prior" />
            </span>
            上一年
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>曲线</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={view.curve}
            onValueChange={(value: string) => {
              const next = curveOptions.find((option) => option.value === value)
              if (next) onViewChange({ curve: next.value })
            }}
          >
            {curveOptions.map((option) => (
              <DropdownMenuRadioItem
                key={option.value}
                value={option.value}
                closeOnClick={false}
              >
                {CURVE_ICONS[option.value]}
                {option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>图层</DropdownMenuLabel>
          {layerOptions.map((option) => (
            <DropdownMenuCheckboxItem
              key={option.value}
              checked={view.layers[option.value]}
              onCheckedChange={(checked: boolean) =>
                onViewChange({
                  layers: { ...view.layers, [option.value]: checked },
                })
              }
              closeOnClick={false}
            >
              {LAYER_ICONS[option.value]}
              {option.label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// A single choice, so a pick closes the menu.
function TrendMenu({
  view,
  onViewChange,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
}) {
  const current =
    trendOptions.find((option) => option.value === view.trend) ??
    trendOptions[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`趋势线：${current.label}`}
          />
        }
      >
        {current.label}
        {UI_ICONS.chevron}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>趋势线</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={view.trend}
            onValueChange={(value: string) => {
              const next = trendOptions.find((option) => option.value === value)
              if (next) onViewChange({ trend: next.value })
            }}
          >
            {trendOptions.map((option) => (
              <DropdownMenuRadioItem
                key={option.value}
                value={option.value}
                closeOnClick
              >
                {TREND_ICONS[option.value]}
                {option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MoreMenu({
  actions,
  canReset,
}: {
  actions: ChartActions
  canReset: boolean
}) {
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
                  aria-label="更多操作"
                  {...hint.triggerProps}
                />
              }
            />
          }
        >
          {UI_ICONS.more}
        </TooltipTrigger>
        <TooltipContent>更多操作</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>导出</DropdownMenuLabel>
          <DropdownMenuItem onClick={actions.downloadCsv}>
            {UI_ICONS.download}
            下载 CSV
          </DropdownMenuItem>
          <DropdownMenuItem onClick={actions.copyData}>
            {UI_ICONS.table}
            复制数据
          </DropdownMenuItem>
          <DropdownMenuItem onClick={actions.copySummary}>
            {UI_ICONS.summary}
            复制摘要
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>视图</DropdownMenuLabel>
          <DropdownMenuItem onClick={actions.expand}>
            {UI_ICONS.expand}
            展开图表
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!canReset} onClick={actions.resetView}>
            {UI_ICONS.reset}
            重置视图
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}