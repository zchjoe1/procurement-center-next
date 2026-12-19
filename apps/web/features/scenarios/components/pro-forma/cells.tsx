import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridTableRowExpand } from "@/components/reui/data-grid/data-grid-table"
import { type Row } from "@tanstack/react-table"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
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
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import { BASIS_OPTIONS, INCOME_BASIS_OPTIONS, TERM_YEARS } from "./data"
import { formatAmount, formatPercent } from "./format"
import { useProFormaActions } from "./grid-context"
import { UI_ICONS } from "./icons"
import {
  isListTarget,
  SECTION_LIST,
  type GridRow,
  type SectionId,
} from "./rows"
import { INPUT_TONE } from "./value-faces"

type GridRowModel = Row<DataGridFeatures, GridRow>

/** Section titles and totals carry the section's hue, softened in dark. */
const SECTION_TEXT: Record<SectionId, string> = {
  growth: "text-muted-foreground",
  revenue: "text-emerald-700 dark:text-emerald-400/85",
  expense: "text-amber-700 dark:text-amber-400/85",
  noi: "text-sky-700 dark:text-sky-400/85",
  cash: "text-orange-700 dark:text-orange-400/85",
  returns: "text-violet-700 dark:text-violet-400/85",
}

/** Plain figures step back a little in dark, so the totals lead. */
const FIGURE = "tabular-nums dark:text-foreground/80"

/** The Basis Select owns the whole cell: no box, the chevron shows on hover. */
const CELL_TRIGGER =
  "h-6 w-full border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0 [&>svg]:opacity-40 hover:[&>svg]:opacity-100"

export const formatValue = (value: number, unit: GridRow["unit"]) =>
  unit === "percent" ? formatPercent(value) : formatAmount(value)

const negative = (value: number) => Math.round(value) < 0

/** The row's own toggle; the whole section row toggles it too. */
export function ExpandCell({ row }: { row: GridRowModel }) {
  if (row.original.level !== "section" || row.subRows.length === 0) return null
  return (
    <div className="flex justify-center">
      <DataGridTableRowExpand row={row} />
    </div>
  )
}

export function LabelCell({ row }: { row: GridRowModel }) {
  const line = row.original
  const actions = useProFormaActions()
  if (line.level === "filler") return null
  if (line.level === "section") {
    const addable = Boolean(SECTION_LIST[line.section])
    return (
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          className={cn(
            "truncate font-semibold uppercase",
            SECTION_TEXT[line.section]
          )}
        >
          {line.label}
        </span>
        {line.totalLabel && (
          <span className="truncate text-muted-foreground max-sm:hidden">
            {line.totalLabel}
          </span>
        )}
        {addable && (
          // A press here adds a line; it must not also toggle the section.
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Add line to ${line.label}`}
            // Only the glyph darkens on hover; the band shows through, no chip.
            className="-my-1 shrink-0 text-muted-foreground hover:bg-transparent! hover:text-foreground dark:hover:bg-transparent!"
            onClick={(event) => {
              event.stopPropagation()
              actions.onQuickAdd(line.section)
            }}
          >
            {UI_ICONS.plus}
          </Button>
        )}
      </div>
    )
  }
  return (
    <div
      className={cn("truncate ps-2", line.emphasis && "font-medium")}
      title={isListTarget(line.input) ? "Click to rename" : undefined}
    >
      {line.label}
    </div>
  )
}

type BasisOption = { value: string; label: string }

/** The picker a row offers in its Basis cell, or none for fixed rows. */
function basisChoice(
  line: GridRow
): { value: string; options: BasisOption[] } | null {
  if (line.expenseBasis)
    return { value: line.expenseBasis, options: BASIS_OPTIONS }
  if (line.incomeBasis)
    return { value: line.incomeBasis, options: INCOME_BASIS_OPTIONS }
  if (line.loanTerm !== undefined) {
    // A custom term typed in the toolbar joins the common ones.
    const years = [...new Set([...TERM_YEARS, line.loanTerm])].sort(
      (a, b) => a - b
    )
    return {
      value: String(line.loanTerm),
      options: years.map((y) => ({ value: String(y), label: `${y} yr Loan` })),
    }
  }
  return null
}

export function BasisCell({ row }: { row: GridRowModel }) {
  const line = row.original
  const actions = useProFormaActions()
  const choice = basisChoice(line)
  if (!choice) {
    // One tone with the pickers beside it; only the quiet growth rows mute.
    return (
      <span
        className={cn(
          "truncate",
          line.section === "growth" && "text-muted-foreground"
        )}
      >
        {line.basis}
      </span>
    )
  }
  return (
    <Select
      value={choice.value}
      items={choice.options}
      onValueChange={(next) => {
        if (next && next !== choice.value) actions.onChangeBasis(line, next)
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label={`${line.label} basis`}
        className={CELL_TRIGGER}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        <SelectGroup>
          {choice.options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

export function MonthlyCell({ row }: { row: GridRowModel }) {
  const line = row.original
  if (line.monthly === null) return null
  const text = formatValue(line.monthly, line.monthlyUnit)
  if (line.input) {
    return (
      <span className={cn("tabular-nums", INPUT_TONE)}>
        {text}
        {(line.expenseBasis === "annual" || line.incomeBasis === "annual") && (
          <span className="ms-0.5 text-muted-foreground">/yr</span>
        )}
      </span>
    )
  }
  return (
    <span
      className={cn(
        FIGURE,
        line.level === "section" && "font-semibold",
        line.level === "section" && SECTION_TEXT[line.section],
        line.signed && negative(line.monthly) && "text-destructive"
      )}
    >
      {text}
    </span>
  )
}

export function YearCell({ row, year }: { row: GridRowModel; year: number }) {
  const line = row.original
  const value = line.years[year]
  if (value === undefined) return null
  return (
    <span
      className={cn(
        FIGURE,
        // Growth rates are settings, not results: they stay quiet.
        line.section === "growth" &&
          "text-muted-foreground dark:text-muted-foreground",
        line.emphasis && "font-medium",
        line.level === "section" && "font-semibold",
        line.level === "section" && SECTION_TEXT[line.section],
        line.signed && negative(value) && "text-destructive"
      )}
    >
      {formatValue(value, line.unit)}
    </span>
  )
}

/** The whole header cell is the target, so hover fills it edge to edge. */
export function YearHeader({ year }: { year: number }) {
  const actions = useProFormaActions()
  return (
    <button
      type="button"
      aria-pressed={actions.focusYear === year}
      aria-label={`Focus Year ${year + 1}`}
      className="absolute inset-0 flex items-center justify-end px-2 tabular-nums transition-colors outline-none hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
      onClick={() => actions.onFocusYear(year)}
    >
      Year {year + 1}
    </button>
  )
}

export function RowActionsCell({ row }: { row: GridRowModel }) {
  const line = row.original
  const actions = useProFormaActions()
  const editable = Boolean(line.input)
  const removable = isListTarget(line.input)
  const canExpand = line.level === "section" && row.subRows.length > 0
  if (line.level === "filler") return null

  return (
    // A press here must not also toggle the section row it sits in.
    <div
      className="flex justify-center"
      onClick={(event) => event.stopPropagation()}
    >
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              data-row-actions=""
              aria-label={`Actions for ${line.totalLabel ?? line.label}`}
            />
          }
        >
          {UI_ICONS.more}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-44">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{line.label}</DropdownMenuLabel>
            {line.level === "section" && SECTION_LIST[line.section] && (
              <DropdownMenuItem onClick={() => actions.onAddLine(line.section)}>
                {UI_ICONS.plus}
                Add Line
              </DropdownMenuItem>
            )}
            {canExpand && (
              <DropdownMenuItem onClick={() => row.toggleExpanded()}>
                {row.getIsExpanded() ? UI_ICONS.collapse : UI_ICONS.expand}
                {row.getIsExpanded() ? "Collapse" : "Expand"}
              </DropdownMenuItem>
            )}
            {line.level === "line" && (
              <DropdownMenuItem onClick={() => actions.onViewLine(line)}>
                {UI_ICONS.view}
                View Line
              </DropdownMenuItem>
            )}
            {editable && (
              <DropdownMenuItem onClick={() => actions.onEditLine(line)}>
                {UI_ICONS.edit}
                Edit Line
              </DropdownMenuItem>
            )}
            {removable && (
              <DropdownMenuItem onClick={() => actions.onDuplicateLine(line)}>
                {UI_ICONS.copy}
                Duplicate
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => actions.onCopyRow(line)}>
              {UI_ICONS.columns}
              Copy Values
            </DropdownMenuItem>
          </DropdownMenuGroup>
          {editable && !line.custom && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => actions.onResetLine(line)}>
                {UI_ICONS.reset}
                Reset Value
              </DropdownMenuItem>
            </>
          )}
          {removable && (
            <>
              {line.custom && <DropdownMenuSeparator />}
              <DropdownMenuItem
                variant="destructive"
                onClick={() => actions.onRemoveLine(line)}
              >
                {UI_ICONS.trash}
                Remove Line
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
