/**
 * The column filter row: each header cell grows a second line holding its
 * column's filter, text for the store name, a select per enum drawn with the
 * column's own face and a range popover per number. One state owns them all.
 */
import {
  createContext,
  useContext,
  useId,
  useRef,
  type ReactNode,
  type RefObject,
} from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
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
  FORMAT_ORDER,
  MANAGERS,
  REGION_LABEL,
  REGION_ORDER,
  STATUS_ORDER,
  type Region,
  type StoreFormat,
  type StoreStatus,
} from "./data"
import { UI_ICONS } from "./icons"
import { storesLabel } from "./store-metrics"
import {
  isRangeActive,
  RANGE_SPECS,
  type GridFilters,
  type Range,
  type RangeContext,
  type RangeId,
  type RangeSpec,
  type RegionFilter,
} from "./store-query"
import { FormatFace, ManagerFace, RegionFace, StatusFace } from "./value-faces"

interface FilterRowContextValue {
  open: boolean
  dense: boolean
  filters: GridFilters
  /** The scorecards' region, which the Region column filters too. */
  region: RegionFilter
  /** Rows the whole query keeps, read live inside the range popovers. */
  resultCount: number
  activeCount: number
  rangeContext: RangeContext
  setFilters: (patch: Partial<Omit<GridFilters, "ranges">>) => void
  setRange: (id: RangeId, range: Range | null) => void
  setRegion: (region: RegionFilter) => void
  clearAll: () => void
  /** The name filter, where focus lands after a clear disables its button. */
  nameInputRef: RefObject<HTMLInputElement | null>
}

export const FilterRowContext = createContext<FilterRowContextValue | null>(
  null
)

function useFilterRow() {
  const context = useContext(FilterRowContext)
  if (!context) throw new Error("Filter row controls need FilterRowContext")
  return context
}

// Borderless at rest like the header labels; -mx-2 seats the resting text on
// the column's text spine, the same pull the header title takes.
const FIELD_CHROME =
  "-mx-2 h-7 flex-1 border-transparent bg-transparent shadow-none hover:border-input dark:bg-transparent has-[[data-slot=input-group-control]:focus-visible]:border-ring"

const TRIGGER_CHROME =
  "-mx-2 h-7 w-full min-w-0 flex-1 border-transparent bg-transparent px-2 shadow-none hover:border-input focus-visible:border-ring dark:bg-transparent"

const ANY = "__any"

/**
 * The header's two lines: the title keeps its row height and the filter line
 * opens under a hairline drawn across the whole header cell.
 */
export function HeaderStack({
  title,
  filter,
}: {
  title: ReactNode
  filter?: ReactNode
}) {
  const { open, dense } = useFilterRow()
  if (!open) return title
  return (
    <div className="flex flex-col">
      <div className={cn("flex items-center", dense ? "h-8" : "h-10")}>
        {title}
      </div>
      <div className="before:bg-border before:absolute before:inset-x-0 before:h-px">
        <div className={cn("flex items-center", dense ? "h-9" : "h-10")}>
          {filter}
        </div>
      </div>
    </div>
  )
}

export function StoreNameFilter() {
  const { filters, setFilters, nameInputRef } = useFilterRow()
  const value = filters.store
  return (
    <InputGroup className={FIELD_CHROME}>
      <InputGroupAddon>{UI_ICONS.search}</InputGroupAddon>
      <InputGroupInput
        ref={nameInputRef}
        value={value}
        placeholder="Filter names"
        aria-label="Filter stores by name"
        onChange={(event) => setFilters({ store: event.target.value })}
      />
      {value ? (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label="Clear the name filter"
            onClick={() => {
              setFilters({ store: "" })
              // The button leaves with the text; the field keeps focus.
              nameInputRef.current?.focus()
            }}
          >
            {UI_ICONS.close}
          </InputGroupButton>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  )
}

/** A select over one enum: "Any" first, then each value in its own face. */
function EnumFilter<V extends string>({
  label,
  value,
  options,
  face,
  triggerFace = face,
  onChange,
}: {
  label: string
  value: V | null
  options: { value: V; label: string }[]
  face: (value: V) => ReactNode
  /** A narrower face for the trigger where the column is tight. */
  triggerFace?: (value: V) => ReactNode
  onChange: (value: V | null) => void
}) {
  const anyLabel = `Any ${label.toLowerCase()}`
  const items = [{ value: ANY, label: anyLabel }, ...options]
  return (
    <Select
      items={items}
      value={value ?? ANY}
      onValueChange={(next) =>
        onChange(options.find((option) => option.value === next)?.value ?? null)
      }
    >
      <SelectTrigger
        size="sm"
        className={TRIGGER_CHROME}
        aria-label={`Filter by ${label.toLowerCase()}`}
      >
        <SelectValue>
          {value ? (
            triggerFace(value)
          ) : (
            <span className="text-muted-foreground truncate">Any</span>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        className="w-auto min-w-(--anchor-width)"
      >
        <SelectItem value={ANY}>
          <span className="text-muted-foreground">{anyLabel}</span>
        </SelectItem>
        <SelectSeparator />
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {face(option.value)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

const STATUS_OPTIONS = STATUS_ORDER.map((value) => ({ value, label: value }))
const MANAGER_OPTIONS = MANAGERS.map((manager) => ({
  value: manager.id,
  label: manager.name,
}))
const REGION_OPTIONS = REGION_ORDER.map((value) => ({
  value,
  label: REGION_LABEL[value],
}))
const FORMAT_OPTIONS = FORMAT_ORDER.map((value) => ({ value, label: value }))

const statusFace = (value: StoreStatus) => <StatusFace status={value} />
const managerFace = (value: string) => <ManagerFace managerId={value} />
const regionFace = (value: Region) => <RegionFace region={value} />
const formatFace = (value: StoreFormat) => <FormatFace format={value} />
// The region and format columns are narrow: the trigger keeps the name only.
const labelFace = (label: string) => <span className="truncate">{label}</span>

export function StatusFilter() {
  const { filters, setFilters } = useFilterRow()
  return (
    <EnumFilter
      label="Status"
      value={filters.status}
      options={STATUS_OPTIONS}
      face={statusFace}
      onChange={(status) => setFilters({ status })}
    />
  )
}

export function ManagerFilter() {
  const { filters, setFilters } = useFilterRow()
  return (
    <EnumFilter
      label="Manager"
      value={filters.manager}
      options={MANAGER_OPTIONS}
      face={managerFace}
      onChange={(manager) => setFilters({ manager })}
    />
  )
}

export function RegionFilter() {
  const { region, setRegion } = useFilterRow()
  return (
    <EnumFilter
      label="Region"
      value={region === "all" ? null : region}
      options={REGION_OPTIONS}
      face={regionFace}
      triggerFace={(value) => labelFace(REGION_LABEL[value])}
      onChange={(next) => setRegion(next ?? "all")}
    />
  )
}

export function FormatFilter() {
  const { filters, setFilters } = useFilterRow()
  return (
    <EnumFilter
      label="Format"
      value={filters.format}
      options={FORMAT_OPTIONS}
      face={formatFace}
      triggerFace={labelFace}
      onChange={(format) => setFilters({ format })}
    />
  )
}

/**
 * "$1M to $5M", or one bound with a sign when the other rests on its stop.
 * Short is the narrow trigger's read: "1M to $5M", "≥ 10%".
 */
function describeRange(
  spec: RangeSpec,
  [low, high]: Range,
  short = false
): string {
  const lowSet = low > spec.min
  const highSet = high < spec.max
  const read = (value: number, bare = false) =>
    short ? spec.short(value, bare) : spec.format(value)
  if (lowSet && highSet) return `${read(low, true)} to ${read(high)}`
  if (lowSet) return `≥ ${read(low)}`
  if (highSet) return `≤ ${read(high)}`
  return "Any"
}

function samePair(a: Range, b: Range) {
  return Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9
}

const ALIGN_TRIGGER = {
  end: "justify-end",
  // vs FY25: against the axis over the loss half, centred once it spans both.
  axis: "justify-end in-[th[colspan='2']]:justify-center",
} as const

export function RangeFilter({
  id,
  align = "end",
}: {
  id: RangeId
  align?: keyof typeof ALIGN_TRIGGER
}) {
  const { filters, setRange, resultCount, rangeContext } = useFilterRow()
  const titleId = useId()
  const sliderRef = useRef<HTMLDivElement>(null)
  const spec = RANGE_SPECS[id]
  const stored = filters.ranges[id]
  const value: Range = stored ?? [spec.min, spec.max]
  const active = isRangeActive(id, stored)
  const summary = describeRange(spec, value)
  const presets = spec.presets
  const preset = presets?.find((option) =>
    samePair(value, option.range(rangeContext))
  )

  function reset() {
    setRange(id, null)
    // Reset disables itself, so focus moves to the first thumb, not the body.
    sliderRef.current
      ?.querySelector<HTMLElement>('input[type="range"], [role="slider"]')
      ?.focus()
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className={cn(
              TRIGGER_CHROME,
              "gap-1.5 font-normal hover:bg-transparent",
              ALIGN_TRIGGER[align]
            )}
            aria-label={`Filter ${spec.label}, ${active ? summary : "any value"}`}
          />
        }
      >
        {/* A blank chevron leads a centred resting read, so "Any" sits on the axis. */}
        {align === "axis" && !active ? (
          <span
            aria-hidden="true"
            className="invisible hidden shrink-0 in-[th[colspan='2']]:flex"
          >
            {UI_ICONS.chevron}
          </span>
        ) : null}
        <span
          className={cn(
            "min-w-0 truncate tabular-nums",
            active ? "text-foreground" : "text-muted-foreground"
          )}
        >
          {active ? describeRange(spec, value, true) : summary}
        </span>
        {/* Set, the bound takes the chevron's room; its weight marks it. */}
        {active ? null : (
          <span className="text-muted-foreground flex shrink-0">
            {UI_ICONS.chevron}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align={align === "axis" ? "center" : "end"}>
        <PopoverHeader>
          <div className="flex items-baseline justify-between gap-3">
            <PopoverTitle id={titleId}>{spec.label}</PopoverTitle>
            <span
              className={cn(
                "text-sm tabular-nums",
                active ? "text-foreground font-medium" : "text-muted-foreground"
              )}
            >
              {summary}
            </span>
          </div>
        </PopoverHeader>
        <div ref={sliderRef} className="flex flex-col gap-2 py-1">
          <Slider
            value={value}
            min={spec.min}
            max={spec.max}
            step={spec.step}
            largeStep={spec.step * 10}
            format={spec.ariaFormat}
            minStepsBetweenValues={1}
            aria-labelledby={titleId}
            onValueChange={(next) => {
              if (typeof next === "number") return
              setRange(id, [next[0], next[1]])
            }}
          />
          <div className="text-muted-foreground flex justify-between text-xs tabular-nums">
            <span>{spec.format(spec.min)}</span>
            <span>{spec.format(spec.max)}</span>
          </div>
        </div>
        {presets ? (
          <ToggleGroup
            multiple={false}
            value={preset ? [preset.value] : []}
            onValueChange={(next: string[]) => {
              const picked = presets.find((option) => option.value === next[0])
              setRange(id, picked ? picked.range(rangeContext) : null)
            }}
            variant="outline"
            size="sm"
            spacing={0}
            aria-label={`${spec.label} presets`}
            className="w-full"
          >
            {presets.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="flex-1"
              >
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <span
            aria-live="polite"
            className="text-muted-foreground text-xs tabular-nums"
          >
            {storesLabel(resultCount)} in view
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!active}
            onClick={reset}
          >
            {UI_ICONS.reset}
            Reset
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Sits in the select column's filter slot, centred on the checkbox line. */
export function ClearFiltersButton() {
  const { activeCount, clearAll, nameInputRef } = useFilterRow()
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="-ms-1"
            disabled={activeCount === 0}
            aria-label="Clear all column filters"
            onClick={() => {
              clearAll()
              // The button disables itself, so focus moves to the first filter.
              nameInputRef.current?.focus()
            }}
          />
        }
      >
        {UI_ICONS.clearAll}
      </TooltipTrigger>
      <TooltipContent>Clear Filters</TooltipContent>
    </Tooltip>
  )
}