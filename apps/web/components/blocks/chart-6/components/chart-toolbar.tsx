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
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { RANGES, type LayerKey, type RangeKey, type ViewState } from "./data"
import { UI_ICONS } from "./icons"
import { useTriggerTooltip } from "./use-trigger-tooltip"
import { CAP_BOX } from "./value-faces"

export interface ChartActions {
  downloadCsv: () => void
  copyData: () => void
  copySummary: () => void
  resetView: () => void
}

const LAYERS = [
  { key: "previous", label: "上期", icon: UI_ICONS.previous },
  { key: "annotations", label: "标注", icon: UI_ICONS.annotations },
  { key: "average", label: "均值线", icon: UI_ICONS.average },
  { key: "grid", label: "网格线", icon: UI_ICONS.grid },
] as const satisfies readonly {
  key: LayerKey
  label: string
  icon: ReactNode
}[]

const layersShown = (view: ViewState) => {
  const shown = LAYERS.filter((layer) => view[layer.key]).length
  return `${shown}/${LAYERS.length}`
}

/** 顶部工具条：期间，然后是显示内容与更多操作。 */
export function ChartToolbar({
  view,
  onViewChange,
  periods,
  period,
  onPeriodChange,
  hideAnnotations = false,
  canReset,
  actions,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
  /** 接真数据时替换「7天/30天/90天」；不传则保留原 demo 选项。 */
  periods?: readonly { value: string; label: string }[]
  period?: string
  onPeriodChange?: (value: string) => void
  /** 真数据没有 demo 的促销事件，标注开关随之禁用。 */
  hideAnnotations?: boolean
  canReset: boolean
  actions: ChartActions
}) {
  const ranges = periods ?? RANGES
  const active = period ?? view.range
  const activeLabel = ranges.find((range) => range.value === active)?.label ?? active
  const pick = (value: string) => {
    const next = ranges.find((range) => range.value === value)
    if (!next) return
    if (onPeriodChange) onPeriodChange(next.value)
    else onViewChange({ range: next.value as RangeKey })
  }
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      {/* 再点一次已选中的项会给出空数组；这里守住必有一个期间。
          卡片宽度 <420px 时三段折成一个下拉，否则会把标题挤到上一行。 */}
      <div className="flex @max-[420px]/hd:hidden">
        <ToggleGroup
          multiple={false}
          value={[active]}
          onValueChange={(value: string[]) => pick(value[0])}
          variant="outline"
          spacing={0}
          aria-label="期间"
        >
          {ranges.map((range) => (
            <ToggleGroupItem
              key={range.value}
              value={range.value}
              // 按下时浮到卡片面上：原灰色填充和页头同色，会看不见。
              className="text-muted-foreground data-pressed:bg-card dark:data-pressed:bg-muted data-pressed:text-foreground tabular-nums"
            >
              <span className={CAP_BOX}>{range.label}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              className="hidden @max-[420px]/hd:inline-flex"
              aria-label={`期间，${activeLabel}`}
            />
          }
        >
          <span className={CAP_BOX}>{activeLabel}</span>
          {UI_ICONS.chevron}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto">
          <DropdownMenuRadioGroup value={active} onValueChange={(value) => pick(value as string)}>
            <DropdownMenuLabel>期间</DropdownMenuLabel>
            {ranges.map((range) => (
              <DropdownMenuRadioItem key={range.value} value={range.value}>
                {range.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <ButtonGroup aria-label="图表操作">
        <DisplayMenu
          view={view}
          onViewChange={onViewChange}
          hideAnnotations={hideAnnotations}
        />
        <MoreMenu canReset={canReset} actions={actions} />
      </ButtonGroup>
    </div>
  )
}

// 勾选时保持展开，一次能看清楚多个图层。
function DisplayMenu({
  view,
  onViewChange,
  hideAnnotations,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
  hideAnnotations: boolean
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            aria-label={`显示，${layersShown(view)} 项已显示`}
          />
        }
      >
        {UI_ICONS.display}
        {/* 极窄卡（手机）只留图标，把宽度让给标题，避免标题被截成省略号。 */}
        <span className={`${CAP_BOX} @max-[420px]/hd:hidden`}>显示</span>
        {UI_ICONS.chevron}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>显示</DropdownMenuLabel>
          {LAYERS.map((layer) => (
            <DropdownMenuCheckboxItem
              key={layer.key}
              checked={view[layer.key]}
              disabled={hideAnnotations && layer.key === "annotations"}
              onCheckedChange={(next: boolean) => {
                const patch: Partial<ViewState> = {}
                patch[layer.key] = next
                onViewChange(patch)
              }}
              closeOnClick={false}
            >
              {layer.icon}
              {layer.label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MoreMenu({
  canReset,
  actions,
}: {
  canReset: boolean
  actions: ChartActions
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
                  size="icon"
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
          <DropdownMenuItem disabled={!canReset} onClick={actions.resetView}>
            {UI_ICONS.reset}
            重置视图
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
