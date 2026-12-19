import { useState } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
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

import {
  compareMeta,
  COMPARES,
  rangeOf,
  RANGES,
  type CompareKey,
  type RangeKey,
} from "./data"
import { formatUsdCompact, formatWindow } from "./format"
import { COMPARE_ICONS, UI_ICONS } from "./icons"
import { pointsOf, summaryOf } from "./revenue-view"
import { useTriggerTooltip } from "./use-trigger-tooltip"
import { CAP_BOX } from "./value-faces"

export interface ChartActions {
  refresh: () => void
  exportCsv: () => void
  copySummary: () => void
  resetView: () => void
}

/** The header toolbar: the range and its baseline, then one attached group
 *  of refresh and more. It wraps between groups, never inside one. */
export function ChartToolbar({
  range,
  onRangeChange,
  compare,
  onCompareChange,
  refreshing,
  canReset,
  actions,
}: {
  range: RangeKey
  onRangeChange: (next: RangeKey) => void
  /** The baseline in effect, which 12 months pins to the previous period. */
  compare: CompareKey
  onCompareChange: (next: CompareKey) => void
  refreshing: boolean
  canReset: boolean
  actions: ChartActions
}) {
  const monthly = rangeOf(range).unit === "month"
  // Each baseline's dates and net for this range, so a choice reads before
  // it is made.
  const baselines = COMPARES.map((item) => {
    const points = pointsOf(range, item.value)
    const last = points[points.length - 1]
    return {
      ...item,
      // Over 12 months, last year is the previous period.
      disabled: monthly && item.value === "lastYear",
      window: formatWindow(
        points[0].compareStart,
        last.compareStart,
        last.unit
      ),
      net: formatUsdCompact(summaryOf(points).baseline.net),
    }
  })

  return (
    // Narrow, the range spans the band and the baseline fills the row under it.
    <div className="flex w-full flex-wrap items-center gap-2 @md:w-auto">
      {/* Re-clicking the pressed item clears the value; the guard keeps a
          range selected. */}
      <ToggleGroup
        multiple={false}
        value={[range]}
        onValueChange={(value: string[]) => {
          const next = RANGES.find((item) => item.key === value[0])
          if (next) onRangeChange(next.key)
        }}
        variant="outline"
        spacing={0}
        aria-label="Range"
        className="@max-md:w-full"
      >
        {RANGES.map((item) => (
          <ToggleGroupItem
            key={item.key}
            value={item.key}
            // Pressed lifts to the card: the stock muted fill is the header
            // band's own tone and would vanish on it.
            className="text-muted-foreground data-pressed:bg-card data-pressed:text-foreground dark:data-pressed:bg-muted tabular-nums @max-md:flex-1"
          >
            <span className={CAP_BOX}>{item.label}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Select
        value={compare}
        onValueChange={(value: string | null) => {
          const next = COMPARES.find((item) => item.value === value)
          if (next) onCompareChange(next.value)
        }}
        items={COMPARES}
      >
        {/* One width for either baseline, so a pick never shifts the range;
            the chevron pins to the end, beside a stretched label */}
        <SelectTrigger
          aria-label="Compare with"
          className="min-w-0 justify-start @max-md:flex-1 @md:min-w-48 [&>svg:last-child]:ms-auto"
        >
          {UI_ICONS.compare}
          <SelectValue>
            {/* A fixed line box: the value clips its overflow, which would
                cut the descenders off the cap-trimmed labels */}
            <span className="flex h-5 items-center gap-1.5">
              <span
                className={cn("text-muted-foreground @max-md:sr-only", CAP_BOX)}
              >
                vs
              </span>
              <span className={CAP_BOX}>{compareMeta(compare).label}</span>
            </span>
          </SelectValue>
        </SelectTrigger>
        {/* Sized by its rows, never narrower than the trigger */}
        <SelectContent
          align="start"
          alignItemWithTrigger={false}
          className="w-auto min-w-(--anchor-width)"
        >
          <SelectGroup>
            <SelectLabel>Compare with</SelectLabel>
            {baselines.map((item) => (
              <SelectItem
                key={item.value}
                value={item.value}
                disabled={item.disabled}
              >
                {/* One width for every row, so the totals share a column */}
                <span className="flex min-w-64 flex-1 items-start gap-2 whitespace-nowrap">
                  <span className="text-muted-foreground flex h-5 items-center">
                    {COMPARE_ICONS[item.value]}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-px">
                    <span className="font-medium">{item.label}</span>
                    <small className="text-muted-foreground text-xs tabular-nums">
                      {item.disabled
                        ? "Same as previous period at 12M"
                        : item.window}
                    </small>
                  </span>
                  {item.disabled ? null : (
                    <span className="text-muted-foreground flex h-5 items-center text-xs tabular-nums">
                      {item.net}
                    </span>
                  )}
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <ButtonGroup aria-label="Chart actions">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={
                  refreshing ? "Refreshing revenue" : "Refresh revenue"
                }
                aria-busy={refreshing}
                // Stays focusable, so focus is not lost while the refresh lands.
                disabled={refreshing}
                focusableWhenDisabled
                className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
                onClick={actions.refresh}
              />
            }
          >
            {refreshing ? <Spinner /> : UI_ICONS.refresh}
          </TooltipTrigger>
          <TooltipContent>Refresh revenue</TooltipContent>
        </Tooltip>
        <MoreMenu actions={actions} canReset={canReset} />
      </ButtonGroup>
    </div>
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
                  size="icon"
                  aria-label="More actions"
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
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Data</DropdownMenuLabel>
          <DropdownMenuItem onClick={actions.exportCsv}>
            {UI_ICONS.download}
            Export CSV
          </DropdownMenuItem>
          <DropdownMenuItem onClick={actions.copySummary}>
            {UI_ICONS.copy}
            Copy summary
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>View</DropdownMenuLabel>
          <DropdownMenuItem disabled={!canReset} onClick={actions.resetView}>
            {UI_ICONS.reset}
            Reset view
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}