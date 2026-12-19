import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { TIME_RANGE_ORDER, TIME_RANGES, type TimeRange } from "./data"
import { ExportMenu } from "./export-menu"
import { UI_ICONS } from "./icons"
import { type RangeControls } from "./range-controls"

const isRange = (value: unknown): value is TimeRange =>
  typeof value === "string" && value in TIME_RANGES

/** The range as a menu, for a phone's app header: the same four ranges, in
 *  the radio rows Export's Scope uses, behind a trigger that names the one
 *  shown. */
function RangeMenu({
  range,
  onRangeChange,
  className,
}: Pick<RangeControls, "range" | "onRangeChange"> & { className?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            aria-label={`Time range, ${TIME_RANGES[range].label}`}
            className={cn("tabular-nums", className)}
          />
        }
      >
        {range}
        {UI_ICONS.chevronDown}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuRadioGroup
          aria-label="Time range"
          value={range}
          onValueChange={(next) => {
            if (isRange(next)) onRangeChange(next)
          }}
        >
          <DropdownMenuLabel>Time range</DropdownMenuLabel>
          {TIME_RANGE_ORDER.map((option) => (
            <DropdownMenuRadioItem key={option} value={option} closeOnClick>
              {TIME_RANGES[option].label}
              <span className="ms-auto text-xs text-muted-foreground tabular-nums">
                {option}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The log's range and Export, in the app header at every width (2026-11-15,
 * the developer's request; header-actions.tsx renders it). From lg they are
 * the block's toggle group and Export, unchanged. Below lg the header has
 * about 97px beside the trail, search and notifications on a 375px phone, so
 * the same two controls take their compact form: the range as a menu and
 * Export as its icon, together about 96px.
 */
export function AuditHeaderControls({
  range,
  appliedRange,
  onRangeChange,
  filtered,
  selected,
  className,
}: RangeControls & { className?: string }) {
  return (
    <div className={cn("flex shrink-0 items-center gap-2", className)}>
      {/* Re-clicking the pressed item sends an empty array; the guard keeps
          a range selected. */}
      <ToggleGroup
        multiple={false}
        value={[range]}
        onValueChange={(value) => {
          const next = value[0]
          if (isRange(next)) onRangeChange(next)
        }}
        variant="outline"
        spacing={0}
        aria-label="Time range"
        className="max-lg:hidden"
      >
        {TIME_RANGE_ORDER.map((option) => (
          <ToggleGroupItem
            key={option}
            value={option}
            title={TIME_RANGES[option].label}
            className="tabular-nums"
          >
            {option}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <RangeMenu
        range={range}
        onRangeChange={onRangeChange}
        className="lg:hidden"
      />
      <ExportMenu
        filtered={filtered}
        selected={selected}
        range={appliedRange}
        className="max-lg:hidden"
      />
      <ExportMenu
        filtered={filtered}
        selected={selected}
        range={appliedRange}
        compact
        className="lg:hidden"
      />
    </div>
  )
}
