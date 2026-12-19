import { useState, type ReactNode } from "react"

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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { windowCaption } from "./cashflow"
import {
  GRANULARITIES,
  LAYERS,
  RANGES,
  SERIES_KEYS,
  VIEWS,
  WATERFALL_LAYERS,
  type Granularity,
  type Layers,
  type RangeKey,
  type SeriesKey,
  type ViewKey,
} from "./data"
import {
  GRANULARITY_ICONS,
  LAYER_ICONS,
  RANGE_ICONS,
  UI_ICONS,
  VIEW_ICONS,
} from "./icons"
import { useTriggerTooltip } from "./use-trigger-tooltip"
import { CAP_BOX } from "./value-faces"

export type CashflowActions = {
  downloadCsv: () => void
  copyTable: () => void
  copySummary: () => void
  resetView: () => void
}

const isSeries = (key: string): key is SeriesKey =>
  SERIES_KEYS.some((series) => series === key)

export function CashflowToolbar({
  range,
  onRangeChange,
  granularity,
  onGranularityChange,
  view,
  onViewChange,
  layers,
  onLayersChange,
  canReset,
  actions,
}: {
  range: RangeKey
  onRangeChange: (range: RangeKey) => void
  granularity: Granularity
  onGranularityChange: (granularity: Granularity) => void
  view: ViewKey
  onViewChange: (view: ViewKey) => void
  layers: Layers
  onLayersChange: (layers: Layers) => void
  canReset: boolean
  actions: CashflowActions
}) {
  // The last series on show stays on, so the Flows plot is never empty.
  const seriesOn = SERIES_KEYS.filter((key) => layers[key]).length
  const waterfall = view === "waterfall"

  return (
    <div className="flex flex-wrap items-center gap-2 max-sm:flex-nowrap max-sm:shrink-0 max-sm:gap-1">
      <ButtonGroup aria-label="统计范围">
        <ChoiceMenu
          title="时间范围"
          value={range}
          options={RANGES}
          icons={RANGE_ICONS}
          detailOf={windowCaption}
          onChange={onRangeChange}
        />
        <ChoiceMenu
          title="统计粒度"
          value={granularity}
          options={GRANULARITIES}
          icons={GRANULARITY_ICONS}
          onChange={onGranularityChange}
        />
      </ButtonGroup>
      {/* Its own group, so a phone wraps it beside the actions. */}
      <ButtonGroup aria-label="图表视图">
        <ChoiceMenu
          title="视图"
          value={view}
          options={VIEWS}
          icons={VIEW_ICONS}
          detailOf={(value) =>
            VIEWS.find((option) => option.value === value)?.detail ?? ""
          }
          onChange={onViewChange}
        />
      </ButtonGroup>
      <ButtonGroup aria-label="图表操作">
        <IconMenu label="显示选项" icon={UI_ICONS.display}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>图层</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {LAYERS.map((layer) => {
              const flowsOnly =
                waterfall && !WATERFALL_LAYERS.includes(layer.key)
              return (
                <DropdownMenuCheckboxItem
                  key={layer.key}
                  checked={layers[layer.key]}
                  disabled={
                    flowsOnly ||
                    (isSeries(layer.key) && layers[layer.key] && seriesOn === 1)
                  }
                  onCheckedChange={(checked: boolean) =>
                    onLayersChange({ ...layers, [layer.key]: checked })
                  }
                  closeOnClick={false}
                >
                  {LAYER_ICONS[layer.key]}
                  {layer.label}
                  {flowsOnly && (
                    <span className="text-muted-foreground ms-auto ps-6 text-xs">
                      仅趋势图
                    </span>
                  )}
                </DropdownMenuCheckboxItem>
              )
            })}
          </DropdownMenuGroup>
        </IconMenu>
        <IconMenu label="更多操作" icon={UI_ICONS.more}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>导出</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={actions.downloadCsv}>
              {UI_ICONS.download}
              下载 CSV
            </DropdownMenuItem>
            <DropdownMenuItem onClick={actions.copyTable}>
              {UI_ICONS.table}
              复制为表格
            </DropdownMenuItem>
            <DropdownMenuItem onClick={actions.copySummary}>
              {UI_ICONS.summary}
              复制摘要
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuGroup>
            <DropdownMenuLabel>视图</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={!canReset} onClick={actions.resetView}>
              {UI_ICONS.reset}
              重置视图
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </IconMenu>
      </ButtonGroup>
    </div>
  )
}

/** A labelled trigger naming its value, over one radio group; a pick closes it. */
function ChoiceMenu<T extends string>({
  title,
  value,
  options,
  icons,
  detailOf,
  onChange,
}: {
  title: string
  value: T
  options: readonly { value: T; label: string; trigger?: string }[]
  icons: Record<T, ReactNode>
  detailOf?: (value: T) => string
  onChange: (value: T) => void
}) {
  const current = options.find((option) => option.value === value) ?? options[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`${title}: ${current.label}`}
          />
        }
      >
        <span className="inline-flex max-sm:hidden">{icons[current.value]}</span>
        <span className={CAP_BOX}>{current.trigger ?? current.label}</span>
        {UI_ICONS.chevron}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{title}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup
            value={value}
            onValueChange={(next: string) => {
              const picked = options.find((option) => option.value === next)
              if (picked) onChange(picked.value)
            }}
          >
            {options.map((option) => (
              <DropdownMenuRadioItem
                key={option.value}
                value={option.value}
                closeOnClick
              >
                {icons[option.value]}
                {option.label}
                {detailOf && (
                  <span className="text-muted-foreground ms-auto ps-6 text-xs tabular-nums">
                    {detailOf(option.value)}
                  </span>
                )}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** An icon button that opens a menu; its hint rests while the menu is up. */
function IconMenu({
  label,
  icon,
  children,
}: {
  label: string
  icon: ReactNode
  children: ReactNode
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
                  aria-label={label}
                  {...hint.triggerProps}
                />
              }
            />
          }
        >
          {icon}
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-auto">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
