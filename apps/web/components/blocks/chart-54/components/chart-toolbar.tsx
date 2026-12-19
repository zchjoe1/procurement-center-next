import { useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  DropdownMenu,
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
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { RANGES, SORTS, type ViewState } from "./data"
import { formatSince } from "./format"
import { SORT_ICONS, UI_ICONS } from "./icons"
import { useTriggerTooltip } from "./use-trigger-tooltip"
import { CAP_BOX } from "./value-faces"

export interface ChartActions {
  downloadCsv: () => void
  copyData: () => void
  copySummary: () => void
  resetView: () => void
}

/** The header toolbar: the period, then the sort and more menus. It wraps
 *  between groups, never inside one. */
export function ChartToolbar({
  view,
  onViewChange,
  hasData,
  canReset,
  actions,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
  /** False while a state stands in for the costs: nothing to range, sort
   *  or export. */
  hasData: boolean
  canReset: boolean
  actions: ChartActions
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <PeriodSelect
        value={view.range}
        onChange={(range) => onViewChange({ range })}
        disabled={!hasData}
      />
      <ButtonGroup aria-label="Chart menus">
        <SortMenu
          view={view}
          onViewChange={onViewChange}
          disabled={!hasData || view.focus !== null}
        />
        <MoreMenu actions={actions} canExport={hasData} canReset={canReset} />
      </ButtonGroup>
    </div>
  )
}

/** The period in view: each option says where it starts, so the choice is
 *  plain before it is made. */
function PeriodSelect({
  value,
  onChange,
  disabled,
}: {
  value: ViewState["range"]
  onChange: (range: ViewState["range"]) => void
  disabled: boolean
}) {
  const current = RANGES.find((range) => range.value === value) ?? RANGES[0]
  return (
    <Select
      value={value}
      items={RANGES}
      onValueChange={(next) => {
        const match = RANGES.find((range) => range.value === next)
        if (match) onChange(match.value)
      }}
      disabled={disabled}
    >
      <SelectTrigger aria-label="Period" className="w-44">
        <SelectValue>
          <span className="text-muted-foreground flex [&_svg]:size-4">
            {UI_ICONS.period}
          </span>
          <span className={CAP_BOX}>{current.label}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        align="end"
        alignItemWithTrigger={false}
        className="w-auto min-w-(--anchor-width)"
      >
        <SelectGroup>
          <SelectLabel>Period</SelectLabel>
          {RANGES.map((range) => (
            <SelectItem key={range.value} value={range.value}>
              <span className="flex w-full items-center gap-6">
                {range.label}
                <span className="text-muted-foreground ms-auto text-xs tabular-nums">
                  {formatSince(range.value)}
                </span>
              </span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

/** An icon button that opens a menu; its hint rests while the menu is up. */
function ToolbarMenu({
  label,
  icon,
  disabled,
  children,
}: {
  label: string
  icon: ReactNode
  disabled?: boolean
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
                  disabled={disabled}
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

// The sort menu stays open while choosing, so a change reads at once. It
// orders the categories only, so it rests while one is open.
function SortMenu({
  view,
  onViewChange,
  disabled,
}: {
  view: ViewState
  onViewChange: (patch: Partial<ViewState>) => void
  disabled: boolean
}) {
  return (
    <ToolbarMenu
      label="Sort categories"
      icon={UI_ICONS.display}
      disabled={disabled}
    >
      <DropdownMenuGroup>
        <DropdownMenuLabel>Sort Categories By</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={view.sort}
          onValueChange={(value: string) => {
            const next = SORTS.find((option) => option.value === value)
            if (next) onViewChange({ sort: next.value })
          }}
        >
          {SORTS.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              closeOnClick={false}
            >
              {SORT_ICONS[option.value]}
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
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
    <ToolbarMenu label="More actions" icon={UI_ICONS.more}>
      <DropdownMenuGroup>
        <DropdownMenuLabel>Export</DropdownMenuLabel>
        <DropdownMenuItem disabled={!canExport} onClick={actions.downloadCsv}>
          {UI_ICONS.download}
          Download CSV
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!canExport} onClick={actions.copyData}>
          {UI_ICONS.table}
          Copy Data
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!canExport} onClick={actions.copySummary}>
          {UI_ICONS.summary}
          Copy Summary
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>View</DropdownMenuLabel>
        <DropdownMenuItem disabled={!canReset} onClick={actions.resetView}>
          {UI_ICONS.reset}
          Reset View
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </ToolbarMenu>
  )
}