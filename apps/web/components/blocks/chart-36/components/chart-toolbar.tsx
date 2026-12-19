import { useState } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { GRANULARITIES, type ViewState } from "./data"
import { UI_ICONS } from "./icons"
import { delayStyle, REVEAL } from "./plot-motion"
import { useTriggerTooltip } from "./use-trigger-tooltip"
import { CAP_BOX, LiveDot } from "./value-faces"

export interface ChartActions {
  toggleLive: () => void
  sync: () => void
  downloadCsv: () => void
  copyData: () => void
  copySummary: () => void
}

/** The toolbar's controls join the reveal one step apart, after the title. */
const enter = (step: number) => ({
  "data-chart-36-enter": "",
  style: delayStyle(REVEAL.toolbar + step * REVEAL.toolbarStep),
})

/** Single-key shortcuts, live while focus is inside the chart. */
export const SHORTCUTS = {
  live: "P",
  sync: "R",
  forecast: "F",
  target: "T",
} as const

/**
 * The feed's Live switch, the grouping, then the sync and a menu for layers
 * and export. Every control is one height; it wraps between groups only.
 */
export function ChartToolbar({
  view,
  onViewChange,
  live,
  pulse,
  syncing,
  hasData,
  actions,
  showLive = true,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
  /** Whether entries post as they land. */
  live: boolean
  /** Whether the Live dot sends its ring out. */
  pulse: boolean
  syncing: boolean
  /** A designed empty, loading or error state holds the feed and exports. */
  hasData: boolean
  actions: ChartActions
  /** 真数据为时点快照，没有逐笔动画可播，隐藏这个 demo 专用开关。 */
  showLive?: boolean
}) {
  // demo 的 view 不带选项，仍读模块常量，行为逐字不变。
  const granularities = view.granularities ?? GRANULARITIES
  return (
    <div className="flex flex-wrap items-center gap-2 max-sm:flex-nowrap max-sm:shrink-0">
      {showLive ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                {...enter(0)}
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasData}
                aria-label={live ? "实时，点击暂停" : "已暂停，点击恢复"}
                onClick={actions.toggleLive}
              />
            }
          >
            <LiveDot live={live && hasData} pulse={pulse} />
            {/* Both words hold the width, so the toolbar never shifts. */}
            <span className="grid">
              <span
                className={cn(
                  "[grid-area:1/1]",
                  CAP_BOX,
                  live ? "visible" : "invisible"
                )}
              >
                实时
              </span>
              <span
                className={cn(
                  "[grid-area:1/1]",
                  CAP_BOX,
                  live ? "invisible" : "visible"
                )}
              >
                已暂停
              </span>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {live ? "暂停更新" : "恢复更新"}
            <Kbd>{SHORTCUTS.live}</Kbd>
          </TooltipContent>
        </Tooltip>
      ) : null}
      {/* Re-clicking the pressed item clears it; the guard keeps a
          grouping selected. */}
      <ToggleGroup
        multiple={false}
        value={[view.granularity]}
        onValueChange={(value: string[]) => {
          const next = granularities.find((item) => item.value === value[0])
          if (next) onViewChange({ granularity: next.value })
        }}
        variant="outline"
        size="sm"
        spacing={0}
        aria-label="统计粒度"
        className="bg-muted"
        {...enter(1)}
      >
        {granularities.map((item) => (
          <ToggleGroupItem
            key={item.value}
            value={item.value}
            // The pressed pill lifts off the muted track, which the band's
            // own tone would swallow.
            className="text-foreground/80 data-pressed:bg-background data-pressed:text-foreground dark:data-pressed:bg-input/50"
          >
            <span className={CAP_BOX}>{item.label}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <ButtonGroup aria-label="图表操作" {...enter(2)}>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={syncing ? "正在同步" : "立即同步"}
                aria-busy={syncing}
                disabled={syncing || !hasData}
                onClick={actions.sync}
              />
            }
          >
            {syncing ? (
              // Decorative: aria-busy and the label carry the state.
              <Spinner
                role="presentation"
                aria-hidden="true"
                aria-label={undefined}
              />
            ) : (
              UI_ICONS.sync
            )}
          </TooltipTrigger>
          <TooltipContent>
            Sync now
            <Kbd>{SHORTCUTS.sync}</Kbd>
          </TooltipContent>
        </Tooltip>
        <MoreMenu
          view={view}
          onViewChange={onViewChange}
          hasData={hasData}
          actions={actions}
        />
      </ButtonGroup>
    </div>
  )
}

// Layer toggles keep the menu open, so both can change in one visit.
function MoreMenu({
  view,
  onViewChange,
  hasData,
  actions,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
  hasData: boolean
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
        <TooltipContent>More actions</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-auto min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Show</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={view.forecast}
            onCheckedChange={(next: boolean) =>
              onViewChange({ forecast: next })
            }
            closeOnClick={false}
          >
            {UI_ICONS.forecast}
            Forecast
            <DropdownMenuShortcut>{SHORTCUTS.forecast}</DropdownMenuShortcut>
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={view.target}
            onCheckedChange={(next: boolean) => onViewChange({ target: next })}
            closeOnClick={false}
          >
            {UI_ICONS.target}
            Margin Target
            <DropdownMenuShortcut>{SHORTCUTS.target}</DropdownMenuShortcut>
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Export</DropdownMenuLabel>
          <DropdownMenuItem disabled={!hasData} onClick={actions.downloadCsv}>
            {UI_ICONS.download}
            Download CSV
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!hasData} onClick={actions.copyData}>
            {UI_ICONS.table}
            Copy Data
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!hasData} onClick={actions.copySummary}>
            {UI_ICONS.summary}
            Copy Summary
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
