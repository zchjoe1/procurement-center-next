import { useState, type ReactNode } from "react"

import { useIsMobile } from "@/hooks/use-mobile"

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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { Toggle } from "@/components/ui/toggle"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { LINES, RANGES, VIEWS, type RangeKey, type ViewState } from "./data"
import { UI_ICONS, VIEW_ICONS } from "./icons"
import { useTriggerTooltip } from "./use-trigger-tooltip"
import { CAP_BOX, LineFace } from "./value-faces"

export interface ChartActions {
  downloadCsv: () => void
  copyData: () => void
  copySummary: () => void
  resetView: () => void
}

/** Pressed lifts to the card surface: the stock muted fill is the header
 *  band's own tone and would vanish on it. */
const PRESSED_LIFT =
  "text-muted-foreground data-pressed:bg-card dark:data-pressed:bg-muted data-pressed:text-foreground"

/** The header toolbar: the range, the comparison, then the display and more
 *  menus. It wraps between groups, never inside one. */
export function ChartToolbar({
  view,
  onViewChange,
  periods,
  period,
  onPeriodChange,
  canExport,
  canReset,
  showViewMenu = true,
  actions,
  compact = false,
  compareLabel = "对比上期",
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
  /** 接真数据时替换 7天/30天/90天；不传则保留原 demo 选项。 */
  periods?: readonly { value: string; label: string }[]
  period?: string
  onPeriodChange?: (value: string) => void
  /** False while a state stands in for the counts. */
  canExport: boolean
  canReset: boolean
  /** 真数据没有分组方式/支持线/其他品类，隐藏整个菜单按钮。 */
  showViewMenu?: boolean
  actions: ChartActions
  compact?: boolean
  /** 计划模式把「对比上期」换成「对比实际」，避免沿用采购口径文案。 */
  compareLabel?: string
}) {
  const isMobile = useIsMobile(640)
  const ranges = periods ?? RANGES
  const active = period ?? view.range
  const choosePeriod = (value: string | null | undefined) => {
    const next = ranges.find((range) => range.value === value)
    if (!next) return
    if (onPeriodChange) onPeriodChange(next.value)
    else onViewChange({ range: next.value as RangeKey })
  }
  return (
    <div
      className={`flex flex-wrap items-center gap-2${compact ? " max-sm:min-[360px]:flex-nowrap max-sm:min-[360px]:shrink-0" : ""}`}
    >
      {/* 手机端（<sm）月份选择收成下拉框，避免三枚按钮把工具条撑宽；桌面保持平铺按钮。 */}
      {isMobile ? (
        <Select value={active} onValueChange={choosePeriod}>
          <SelectTrigger
            aria-label="期间"
            className="h-7 min-w-24 text-xs"
          >
            <span>{ranges.find((range) => range.value === active)?.label ?? active}</span>
          </SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>
            <SelectGroup>
              {ranges.map((range) => (
                <SelectItem key={range.value} value={range.value}>
                  {range.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      ) : (
        /* Re-clicking the pressed item sends an empty array; the guard keeps
            a range selected. */
        <ToggleGroup
          multiple={false}
          value={[active]}
          onValueChange={(value: string[]) => choosePeriod(value[0])}
          variant="outline"
          spacing={0}
          aria-label="期间"
        >
          {ranges.map((range) => (
            <ToggleGroupItem
              key={range.value}
              value={range.value}
              className={PRESSED_LIFT}
            >
              <span className={CAP_BOX}>{range.label}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      {/* Versions carry no previous period, so a drill holds it off. */}
      <Toggle
        variant="outline"
        pressed={view.compare && view.drill === null}
        disabled={view.drill !== null}
        onPressedChange={(pressed: boolean) =>
          onViewChange({ compare: pressed })
        }
        className={PRESSED_LIFT}
      >
        {UI_ICONS.compare}
        <span className={CAP_BOX}>{compareLabel}</span>
      </Toggle>
      <ButtonGroup aria-label="图表菜单">
        {showViewMenu ? (
          <DisplayMenu view={view} onViewChange={onViewChange} />
        ) : null}
        <MoreMenu actions={actions} canExport={canExport} canReset={canReset} />
      </ButtonGroup>
    </div>
  )
}

/** An icon button that opens a menu; its hint rests while the menu is up. */
function ToolbarMenu({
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
                  size="icon"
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

// The display menu stays open while choosing, so several changes read at once.
function DisplayMenu({
  view,
  onViewChange,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
}) {
  return (
    <ToolbarMenu label="显示选项" icon={UI_ICONS.display}>
      <DropdownMenuGroup>
        <DropdownMenuLabel>分组方式</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={view.view}
          onValueChange={(value: string) => {
            const next = VIEWS.find((option) => option.value === value)
            // A new grouping starts from the top, outside any browser.
            if (next) onViewChange({ view: next.value, drill: null })
          }}
        >
          {VIEWS.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              closeOnClick={false}
            >
              {VIEW_ICONS[option.value]}
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>支持线</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={view.line}
          onValueChange={(value: string) => {
            const next = LINES.find((option) => option.value === value)
            if (next) onViewChange({ line: next.value })
          }}
        >
          {LINES.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              closeOnClick={false}
            >
              <LineFace line={option.value} />
              {`低于 ${option.label}`}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>显示</DropdownMenuLabel>
        <DropdownMenuCheckboxItem
          checked={view.includeOther}
          onCheckedChange={(checked: boolean) =>
            onViewChange({ includeOther: checked })
          }
          closeOnClick={false}
        >
          {UI_ICONS.other}
          其他品类
        </DropdownMenuCheckboxItem>
      </DropdownMenuGroup>
    </ToolbarMenu>
  )
}

function MoreMenu({
  actions,
  canExport,
  canReset,
}: {
  actions: ChartActions
  canExport: boolean
  canReset: boolean
}) {
  return (
    <ToolbarMenu label="更多操作" icon={UI_ICONS.more}>
      <DropdownMenuGroup>
        <DropdownMenuLabel>导出</DropdownMenuLabel>
        <DropdownMenuItem disabled={!canExport} onClick={actions.downloadCsv}>
          {UI_ICONS.download}
          下载 CSV
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!canExport} onClick={actions.copyData}>
          {UI_ICONS.table}
          复制数据
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!canExport} onClick={actions.copySummary}>
          {UI_ICONS.summary}
          复制摘要
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>视图</DropdownMenuLabel>
        <DropdownMenuItem disabled={!canReset} onClick={actions.resetView}>
          {UI_ICONS.reset}
          重置视图
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </ToolbarMenu>
  )
}
