import { useId, type RefObject } from "react"
import { Filters } from "@/components/reui/filters/filters"
import { countFilterRules } from "@/components/reui/filters/filters-query"
import type { FilterQuery } from "@/components/reui/filters/filters-types"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import {
  COMPARE_LABEL,
  DEFAULT_TOLERANCE,
  isCompareBase,
  type CompareBase,
} from "./data"
import { UI_ICONS } from "./icons"
import { COMPACT_OPERATORS, LINE_FILTER_FIELDS } from "./line-filters"
import { FLAG_FLOOR, type ToneCount } from "./model"
import { CAP_BOX, TONE_LABEL, ToneGlyph } from "./value-faces"

/** A dot on a tool that holds a change, so the header shows it at rest. */
function ChangeDot() {
  return (
    <span
      aria-hidden="true"
      className="absolute end-1 top-1 size-1.5 rounded-full bg-primary"
    />
  )
}

/** Always open at the head of the tool group, so nothing shifts on use;
 *  "/" focuses it and Escape clears it. */
export function HeaderSearch({
  searchRef,
  value,
  onChange,
}: {
  searchRef: RefObject<HTMLInputElement | null>
  value: string
  onChange: (value: string) => void
}) {
  return (
    // Lifted while focused, so its ring draws over the joined buttons.
    <InputGroup className="relative w-44 bg-background focus-within:z-10 max-sm:flex-1">
      <InputGroupAddon align="inline-start">{UI_ICONS.search}</InputGroupAddon>
      <InputGroupInput
        ref={searchRef}
        placeholder="Search lines"
        aria-label="Search lines"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return
          onChange("")
          event.currentTarget.blur()
        }}
      />
      {value.length === 0 ? (
        <InputGroupAddon align="inline-end">
          <Kbd>/</Kbd>
        </InputGroupAddon>
      ) : (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            aria-label="Clear search"
            size="icon-xs"
            onClick={() => {
              onChange("")
              searchRef.current?.focus()
            }}
          >
            {UI_ICONS.close}
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}

/** The dropdown builder: rules and AND/OR groups in one popover. */
export function FilterButton({
  query,
  onQueryChange,
}: {
  query: FilterQuery
  onQueryChange: (query: FilterQuery) => void
}) {
  const ruleCount = countFilterRules(query)
  return (
    <Filters
      variant="advanced"
      advancedMode="popover"
      advancedAlign="end"
      size="sm"
      fields={LINE_FILTER_FIELDS}
      operatorLabels={COMPACT_OPERATORS}
      className="w-lg [--filter-field-width:7.5rem] [--filter-operator-width:6.5rem] [--filter-value-width:8rem]"
      query={query}
      onQueryChange={onQueryChange}
      trigger={
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="relative"
          aria-label={
            ruleCount > 0
              ? `Filter, ${ruleCount} ${ruleCount === 1 ? "rule" : "rules"}`
              : "Filter"
          }
        >
          {UI_ICONS.filter}
          {ruleCount > 0 ? <ChangeDot /> : null}
        </Button>
      }
    />
  )
}

/** The variance dials: the base, how far off counts, and the cell flags. */
export function VarianceMenu({
  compare,
  tolerance,
  flags,
  counts,
  onCompareChange,
  onToleranceChange,
  onFlagsChange,
}: {
  compare: CompareBase
  tolerance: number
  flags: boolean
  /** Full year tones over every line at the current dials. */
  counts: ToneCount
  onCompareChange: (compare: CompareBase) => void
  onToleranceChange: (tolerance: number) => void
  onFlagsChange: (flags: boolean) => void
}) {
  const labelId = useId()
  const flagsId = useId()
  const changed =
    Number(compare !== "budget") +
    Number(tolerance !== DEFAULT_TOLERANCE) +
    Number(!flags)
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="relative"
            aria-label={
              changed > 0 ? `Variance, ${changed} changed` : "Variance"
            }
          />
        }
      >
        {UI_ICONS.sliders}
        {changed > 0 ? <ChangeDot /> : null}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <PopoverHeader>
          <PopoverTitle>Variance</PopoverTitle>
          <PopoverDescription>
            What every flag reads against.
          </PopoverDescription>
        </PopoverHeader>
        <div className="flex flex-col gap-4 py-1">
          <ToggleGroup
            multiple={false}
            variant="outline"
            spacing={0}
            value={[compare]}
            onValueChange={(next: string[]) => {
              const [picked] = next
              if (picked !== undefined && isCompareBase(picked))
                onCompareChange(picked)
            }}
            aria-label="Compare against"
            className="w-full"
          >
            {(["budget", "prior"] as const).map((base) => (
              <ToggleGroupItem key={base} value={base} className="flex-1">
                vs {COMPARE_LABEL[base]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="flex flex-col gap-2.5">
            <div className="flex h-5 items-center justify-between gap-3">
              <span id={labelId} className={CAP_BOX}>
                Flag Beyond
              </span>
              <span className={cn(CAP_BOX, "font-medium tabular-nums")}>
                {tolerance}%, ${FLAG_FLOOR}K or more
              </span>
            </div>
            <Slider
              aria-labelledby={labelId}
              value={[tolerance]}
              min={1}
              max={12}
              step={1}
              onValueChange={(next) => {
                const position = Array.isArray(next) ? (next[0] ?? 1) : next
                onToleranceChange(position)
              }}
            />
            <span
              aria-live="polite"
              className="flex h-4 items-center gap-3 text-xs text-muted-foreground tabular-nums [&_svg]:size-3.5!"
            >
              {(["unfav", "fav", "within"] as const).map((tone) => (
                <span key={tone} className="flex items-center gap-1">
                  <ToneGlyph tone={tone} />
                  <span className={CAP_BOX}>
                    {counts[tone]} {TONE_LABEL[tone].toLowerCase()}
                  </span>
                </span>
              ))}
            </span>
          </div>
        </div>
        <div className="flex h-9 items-center justify-between gap-3 border-t pt-3">
          <label htmlFor={flagsId} className={CAP_BOX}>
            Flag Month Cells
          </label>
          <Switch
            id={flagsId}
            checked={flags}
            onCheckedChange={onFlagsChange}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          disabled={changed === 0}
          onClick={() => {
            onCompareChange("budget")
            onToleranceChange(DEFAULT_TOLERANCE)
            onFlagsChange(true)
          }}
        >
          {UI_ICONS.reset}
          Reset
        </Button>
      </PopoverContent>
    </Popover>
  )
}
