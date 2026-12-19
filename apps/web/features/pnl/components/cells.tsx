import { memo, useEffect, useId, useRef, useState, type ReactNode } from "react"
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
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import {
  COMPARE_LABEL,
  CONFIDENCE_LABEL,
  CONFIDENCE_LEVELS,
  isConfidence,
  isForecastMonth,
  MONTH_NAMES,
  OWNER_BY_ID,
  REPORT_YEAR,
} from "./data"
import { lineName } from "./form-schemas"
import { formatK, formatMoneyChange, formatPct, formatShare } from "./format"
import { useStatementActions } from "./grid-context"
import { UI_ICONS } from "./icons"
import { isResettable } from "./inputs"
import { IsoMark } from "./iso-icons"
import type { AnyFigures, Tone } from "./model"
import type { GridRow } from "./rows"
import {
  CAP_BOX,
  CAP_TRUNCATE,
  ConfidenceFace,
  CornerFlag,
  DotSeparator,
  INPUT_TONE,
  OwnerFace,
  TONE_LABEL,
  TONE_TEXT,
  VarianceText,
} from "./value-faces"

type GridRowModel = Row<DataGridFeatures, GridRow>

/** Plain figures step back a little in dark, so the flagged cells lead. */
const FIGURE = "tabular-nums dark:text-foreground/85"

/** The month a forecast column writes, from its column id. */
export const monthOfColumn = (columnId: string) =>
  /^m\d+$/.test(columnId) ? Number(columnId.slice(1)) : null

/** Only a line's open months take writes; every rollup is derived. */
export function isWritable(row: GridRow | undefined, columnId: string) {
  const month = monthOfColumn(columnId)
  return row?.level === "line" && month !== null && isForecastMonth(month)
}

const isRollup = (row: GridRow) =>
  row.level === "section" || row.level === "margin"

/** A line row holds one line; only section and margin rows hold two. */
/** A figure wider than its cell stays inside it: it overflows to the start,
 *  fades across the cell's start padding and is cut at the cell's edge. */
const FIGURE_CLIP =
  "-ms-(--grid-cell-px) ps-(--grid-cell-px) overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_calc(var(--grid-cell-px)-2px))]"

function OneLine({ children }: { children: ReactNode }) {
  return (
    <span
      className={cn(
        "flex h-full min-w-0 items-center justify-end",
        FIGURE_CLIP
      )}
    >
      {children}
    </span>
  )
}

/** Two lines in one cell: the figure, then what it means in muted xs. */
export function TwoLines({
  top,
  bottom,
  align = "end",
}: {
  top: ReactNode
  bottom: ReactNode
  align?: "start" | "end"
}) {
  return (
    <div
      className={cn(
        "flex h-full min-w-0 flex-col justify-center gap-1",
        align === "end" ? cn("items-end", FIGURE_CLIP) : "items-start"
      )}
    >
      <span
        className={cn(
          "flex h-4 max-w-full min-w-0 items-center",
          align === "end" && "w-full justify-end whitespace-nowrap"
        )}
      >
        {top}
      </span>
      <span
        className={cn(
          "flex h-4 max-w-full min-w-0 items-center text-xs text-muted-foreground",
          align === "end" && "w-full justify-end whitespace-nowrap"
        )}
      >
        {bottom}
      </span>
    </div>
  )
}

/** A variance share under a figure: in its hue when flagged, quiet in line. */
export function ShareLine({ pct, tone }: { pct: number | null; tone: Tone }) {
  return (
    <span
      className={cn(
        CAP_BOX,
        "tabular-nums",
        tone === "within" ? "text-muted-foreground/80" : TONE_TEXT[tone]
      )}
    >
      {formatPct(pct, 0)}
    </span>
  )
}

/** The grid's own cell editor look: the page fill and a blue hairline inside
 *  the cell edge, so naming a line reads like typing a forecast. A refused
 *  name turns the hairline destructive, as a refused Input's border does. */
const CELL_EDITOR =
  "text-foreground bg-background outline-primary placeholder:text-muted-foreground h-full w-full min-w-0 outline-1 -outline-offset-1 outline-solid aria-invalid:outline-destructive"

/** Why the schema refuses a typed name; a blank one is no refusal, it drops
 *  the line. */
function nameError(raw: string) {
  if (!raw.trim()) return null
  const result = lineName.safeParse(raw)
  return result.success ? null : (result.error.issues[0]?.message ?? null)
}

/** A new line's name, typed in its own row: Enter or leaving keeps it, Escape
 *  or no name drops the line. Keys stay here, away from the grid. A name the
 *  schema refuses keeps the editor open and says why in a tooltip, which
 *  takes no room in the row; from then on each change checks it again. */
function NameInput({
  id,
  indent,
  onName,
  onDiscard,
}: {
  id: string
  /** Where the line names start, so the caret starts there too. */
  indent: number
  onName: (id: string, label: string) => void
  onDiscard: (id: string) => void
}) {
  const [value, setValue] = useState("")
  const [error, setError] = useState<string | null>(null)
  // The last refusal stays worded while its tooltip fades out.
  const [message, setMessage] = useState("")
  if (error !== null && error !== message) setMessage(error)
  const errorId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const settled = useRef(false)
  const settle = (keep: boolean) => {
    if (settled.current) return
    const raw = inputRef.current?.value ?? ""
    const refused = nameError(raw)
    if (keep && refused) {
      setError(refused)
      return
    }
    settled.current = true
    if (keep && raw.trim()) onName(id, raw.trim())
    else onDiscard(id)
  }
  const settleRef = useRef(settle)
  useEffect(() => {
    settleRef.current = settle
  })
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.focus()
    // A native listener on the input itself: the grid's key handler sits
    // between it and React's, and would take Escape and the focus first.
    const onKey = (event: KeyboardEvent) => {
      event.stopPropagation()
      if (event.key !== "Enter" && event.key !== "Escape") return
      event.preventDefault()
      settleRef.current(event.key === "Enter")
    }
    input.addEventListener("keydown", onKey)
    return () => input.removeEventListener("keydown", onKey)
  }, [])
  return (
    <Tooltip open={error !== null}>
      <TooltipTrigger
        render={
          <input
            ref={inputRef}
            type="text"
            value={value}
            placeholder="Line name"
            aria-label="New line name"
            aria-invalid={error !== null || undefined}
            aria-describedby={error === null ? undefined : errorId}
            autoComplete="off"
            className={CELL_EDITOR}
            // The cell's own inset plus the line indent.
            style={{
              paddingInlineStart: `calc(var(--grid-lead-px) + ${indent}px)`,
            }}
            onChange={(event) => {
              setValue(event.target.value)
              if (error !== null) setError(nameError(event.target.value))
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            onBlur={() => settle(true)}
          />
        }
      />
      <TooltipContent id={errorId} side="bottom" align="start">
        {message}
      </TooltipContent>
    </Tooltip>
  )
}

export function LabelCell({ row }: { row: GridRowModel }) {
  const line = row.original
  const actions = useStatementActions()
  if (line.level === "filler") return null

  if (
    line.level === "section" &&
    line.section &&
    line.figures?.kind === "section"
  ) {
    const section = line.section
    const count = row.subRows.length
    const owner = OWNER_BY_ID.get(line.figures.section.ownerId)
    const charted = actions.focus === line.id
    return (
      // The mark leads, the name follows and the toggle closes the cell.
      <div className="flex h-full min-w-0 items-center gap-2">
        <IsoMark
          section={section}
          className={cn(
            "size-7 shrink-0 transition-colors duration-150",
            charted
              ? "text-blue-600 dark:text-blue-400"
              : "text-muted-foreground"
          )}
        />
        <TwoLines
          align="start"
          top={
            <span className="flex min-w-0 items-center gap-1">
              <span
                className={cn(
                  CAP_TRUNCATE,
                  "min-w-0 font-semibold text-foreground"
                )}
              >
                {line.label}
              </span>
              {/* A press here adds a line; it must not also chart the section. */}
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Add line to ${line.label}`}
                // Only the glyph darkens on hover; the band shows through, no chip.
                className="-my-1 shrink-0 text-muted-foreground hover:bg-transparent! hover:text-foreground dark:hover:bg-transparent!"
                onClick={(event) => {
                  event.stopPropagation()
                  actions.onAddLine(section)
                }}
              >
                {UI_ICONS.plus}
              </Button>
            </span>
          }
          bottom={
            <span className="flex min-w-0 items-center gap-1.5">
              <span className={cn(CAP_BOX, "shrink-0 tabular-nums")}>
                {count} {count === 1 ? "line" : "lines"}
              </span>
              <DotSeparator />
              <span className={cn(CAP_TRUNCATE, "min-w-0")}>{owner?.name}</span>
            </span>
          }
        />
        <DataGridTableRowExpand row={row} indent={16} className="ms-auto" />
      </div>
    )
  }

  if (line.level === "margin" && line.figures?.kind === "margin") {
    return (
      <div className="h-full">
        <TwoLines
          align="start"
          top={
            <span
              className={cn(
                CAP_TRUNCATE,
                "font-semibold text-foreground uppercase"
              )}
            >
              {line.label}
            </span>
          }
          bottom={
            <span className={cn(CAP_BOX, "tabular-nums")}>
              {formatShare(line.figures.marginPctFy)} of net revenue
            </span>
          }
        />
      </div>
    )
  }

  const notes =
    line.figures?.kind === "line" ? line.figures.line.notes.length : 0
  const indent = (row.depth - 1) * 16 + 36
  if (actions.naming === line.id)
    return (
      // Out to the cell's edges, as the grid's editor sits; a line row is h-9.
      <div className="-ms-(--grid-lead-px) -me-(--grid-cell-px) h-9">
        <NameInput
          id={line.id}
          indent={indent}
          onName={actions.onNameLine}
          onDiscard={actions.onDiscardLine}
        />
      </div>
    )
  return (
    <div
      className="flex h-full min-w-0 items-center gap-1.5"
      // A line starts under its section's name, past the mark.
      style={{ paddingInlineStart: indent }}
    >
      <button
        type="button"
        className="min-w-0 truncate rounded-sm text-start outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
        onClick={(event) => {
          event.stopPropagation()
          actions.onViewLine(line.id)
        }}
      >
        {line.label}
      </button>
      {notes > 0 && (
        <span
          className="flex shrink-0 items-center gap-0.5 text-muted-foreground/80 [&_svg]:size-3"
          title={`${notes} variance ${notes === 1 ? "note" : "notes"}`}
        >
          {UI_ICONS.note}
          <span className={cn(CAP_BOX, "tabular-nums")}>{notes}</span>
          <span className="sr-only"> {notes === 1 ? "note" : "notes"}</span>
        </span>
      )}
    </div>
  )
}

/**
 * Figure cells read only their row's own data and the shared context, so a
 * section toggle, which rebuilds every row model, leaves them unrendered.
 */
function sameRowData<P extends { row: GridRowModel }>(prev: P, next: P) {
  for (const key in next) {
    const same =
      key === "row"
        ? prev.row.original === next.row.original
        : prev[key] === next[key]
    if (!same) return false
  }
  return true
}

/** A month's figure over its variance, the pinned month's wash behind. */
export const MonthCell = memo(function MonthCell({
  row,
  month,
}: {
  row: GridRowModel
  month: number
}) {
  const line = row.original
  const actions = useStatementActions()
  const figures = line.figures
  if (!figures) return null
  const value = figures.values[month] ?? 0
  const tone = actions.flags
    ? (figures.monthTones[month] ?? "within")
    : "within"
  const writable = line.level === "line" && isForecastMonth(month)
  // The figure alone, so a typed key can tell the editor opened on it.
  const figure = <span data-cell-value="">{formatK(value)}</span>
  const verdict = (
    <span className="sr-only">
      {" "}
      vs {COMPARE_LABEL[actions.compare]}, {TONE_LABEL[tone]}
    </span>
  )
  return (
    <>
      {actions.pinnedMonth === month && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-blue-500/8 dark:bg-blue-400/10"
        />
      )}
      {/* A line row flags its month in the corner; a rollup spells it out. */}
      {!isRollup(line) && <CornerFlag tone={tone} />}
      <span className="relative block h-full">
        {isRollup(line) ? (
          <TwoLines
            top={<span className={cn(FIGURE, "font-semibold")}>{figure}</span>}
            bottom={
              <>
                <ShareLine pct={figures.monthPct[month] ?? null} tone={tone} />
                {verdict}
              </>
            }
          />
        ) : (
          <OneLine>
            <span
              className={cn(
                FIGURE,
                writable && INPUT_TONE,
                value < -0.5 && !writable && "text-muted-foreground"
              )}
            >
              {figure}
              {tone !== "within" && verdict}
            </span>
          </OneLine>
        )}
      </span>
    </>
  )
}, sameRowData)

/** A quarter's sum over its variance, washed as a subtotal column. */
export const QuarterCell = memo(function QuarterCell({
  row,
  quarter,
}: {
  row: GridRowModel
  quarter: number
}) {
  const actions = useStatementActions()
  const figures = row.original.figures
  if (!figures) return null
  const value = figures.quarters[quarter] ?? 0
  const base = figures.quarterBase[quarter] ?? 0
  const tone = actions.flags
    ? (figures.quarterTones[quarter] ?? "within")
    : "within"
  if (!isRollup(row.original))
    return (
      <>
        <CornerFlag tone={tone} />
        <OneLine>
          <span className={cn(FIGURE, "font-semibold")}>
            {formatK(value)}
            {tone !== "within" && (
              <span className="sr-only">, {TONE_LABEL[tone]}</span>
            )}
          </span>
        </OneLine>
      </>
    )
  return (
    <TwoLines
      top={
        <span className={cn(FIGURE, "font-semibold")}>{formatK(value)}</span>
      }
      bottom={
        <ShareLine
          pct={base === 0 ? null : ((value - base) / Math.abs(base)) * 100}
          tone={tone}
        />
      }
    />
  )
}, sameRowData)

export const OutlookCell = memo(function OutlookCell({
  row,
}: {
  row: GridRowModel
}) {
  const figures = row.original.figures
  if (!figures) return null
  const outlook = (
    <span className={cn(FIGURE, "font-semibold")}>
      {formatK(figures.outlook)}
    </span>
  )
  if (!isRollup(row.original)) return <OneLine>{outlook}</OneLine>
  return (
    <TwoLines
      top={outlook}
      bottom={
        <span className={cn(CAP_BOX, "tabular-nums")}>
          {figures.outlook === 0
            ? "None closed"
            : `${Math.round((figures.closed / figures.outlook) * 100)}% closed`}
        </span>
      }
    />
  )
}, sameRowData)

/** The full year base, budget or prior year as picked. */
export const BaseCell = memo(function BaseCell({
  row,
  which,
}: {
  row: GridRowModel
  which: "budget" | "prior"
}) {
  const figures = row.original.figures
  if (!figures) return null
  return (
    <span className={cn(FIGURE, "text-muted-foreground")}>
      {formatK(which === "budget" ? figures.budgetFy : figures.priorFy)}
    </span>
  )
}, sameRowData)

export const VarianceCell = memo(function VarianceCell({
  row,
}: {
  row: GridRowModel
}) {
  const figures = row.original.figures
  if (!figures) return null
  return (
    <span className={cn(FIGURE, "text-muted-foreground")}>
      {Math.round(figures.variance) > 0 ? "+" : ""}
      {formatK(figures.variance)}
    </span>
  )
}, sameRowData)

/** The full year variance: its share in the tone, the money under it. */
export const VsCell = memo(function VsCell({ row }: { row: GridRowModel }) {
  const figures = row.original.figures
  if (!figures) return null
  if (!isRollup(row.original))
    return (
      <OneLine>
        <VarianceText pct={figures.variancePct} tone={figures.tone} />
      </OneLine>
    )
  return (
    <TwoLines
      top={
        <VarianceText
          pct={figures.variancePct}
          tone={figures.tone}
          className={cn(isRollup(row.original) && "font-semibold")}
        />
      }
      bottom={
        <span className={cn(CAP_BOX, "tabular-nums")}>
          {formatMoneyChange(figures.variance)}
        </span>
      }
    />
  )
}, sameRowData)

/** A cell Select owns the whole cell: no box, no chevron, a press anywhere
 *  opens it; keyboard focus rings the cell. The height is restated under the
 *  installed select's size variant, which outranks a plain one. */
const CELL_TRIGGER =
  "h-full data-[size=sm]:h-full w-full justify-start border-0 bg-transparent px-0 text-xs shadow-none after:absolute after:inset-0 focus-visible:ring-0 focus-visible:after:ring-2 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset dark:bg-transparent dark:hover:bg-transparent [&>svg]:hidden"

const CONFIDENCE_ITEMS = CONFIDENCE_LEVELS.map((level) => ({
  value: level,
  label: CONFIDENCE_LABEL[level],
}))

/** A line's confidence over its year, picked in place; a section counts
 *  its low ones. */
export const ConfidenceCell = memo(function ConfidenceCell({
  row,
}: {
  row: GridRowModel
}) {
  const line = row.original
  const actions = useStatementActions()
  const figures = line.figures
  if (figures?.kind === "line") {
    // The last eight months: five closed, then the three in forecast.
    const months = figures.values.slice(-8).map((value, index) => ({
      value,
      open: isForecastMonth(index + 4),
    }))
    return (
      <Select
        value={figures.line.confidence}
        items={CONFIDENCE_ITEMS}
        onValueChange={(next) => {
          if (next !== null && isConfidence(next))
            actions.onConfidenceChange(figures.line.id, next)
        }}
      >
        <SelectTrigger
          size="sm"
          aria-label={`${figures.line.label} forecast confidence`}
          className={CELL_TRIGGER}
          // The press must not also chart the line.
          onClick={(event) => event.stopPropagation()}
        >
          <SelectValue>
            {(value: string) =>
              isConfidence(value) ? (
                <ConfidenceFace level={value} months={months} />
              ) : null
            }
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          <SelectGroup>
            <SelectLabel>Forecast Confidence</SelectLabel>
            {CONFIDENCE_ITEMS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                <ConfidenceFace level={item.value} />
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    )
  }
  if (figures?.kind === "section")
    return (
      <span className="flex h-full items-center text-xs text-muted-foreground">
        <span className={CAP_BOX}>
          {figures.lowConfidence === 0
            ? "None low"
            : `${figures.lowConfidence} low`}
        </span>
      </span>
    )
  return null
}, sameRowData)

export const OwnerCell = memo(function OwnerCell({
  row,
}: {
  row: GridRowModel
}) {
  const figures = row.original.figures
  const ownerId =
    figures?.kind === "line"
      ? figures.line.ownerId
      : figures?.kind === "section"
        ? figures.section.ownerId
        : null
  if (!ownerId) return null
  return <OwnerFace ownerId={ownerId} short />
}, sameRowData)

export const RowActionsCell = memo(function RowActionsCell({
  row,
  expanded,
}: {
  row: GridRowModel
  expanded: boolean
}) {
  const line = row.original
  const actions = useStatementActions()
  if (line.level === "filler" || !line.figures) return null
  const figures = line.figures
  const isLine = figures.kind === "line"
  const charted = actions.focus === line.id
  const kind = isLine
    ? "Line"
    : figures.kind === "section"
      ? "Section"
      : "Margin"

  return (
    // A press here must not also chart the row it sits in.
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
              aria-label={`Actions for ${line.label}`}
              // The cell takes the hover tint, so the chip itself stays clear.
              className="hover:bg-transparent! aria-expanded:bg-transparent! dark:hover:bg-transparent!"
            />
          }
        >
          {UI_ICONS.more}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto min-w-48">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{line.label}</DropdownMenuLabel>
            {isLine && (
              <>
                <DropdownMenuItem onClick={() => actions.onViewLine(line.id)}>
                  {UI_ICONS.view}
                  View Line
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => actions.onEditLine(line.id)}>
                  {UI_ICONS.edit}
                  Edit Line
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => actions.onDuplicateLine(line.id)}
                >
                  {UI_ICONS.copy}
                  Duplicate
                </DropdownMenuItem>
              </>
            )}
            {figures.kind === "section" && (
              <>
                <DropdownMenuItem
                  onClick={() => actions.onAddLine(figures.section.id)}
                >
                  {UI_ICONS.plus}
                  Add Line
                </DropdownMenuItem>
                {row.subRows.length > 0 && (
                  <DropdownMenuItem onClick={() => row.toggleExpanded()}>
                    {expanded ? UI_ICONS.collapse : UI_ICONS.expand}
                    {expanded ? "Collapse" : "Expand"}
                  </DropdownMenuItem>
                )}
              </>
            )}
            <DropdownMenuItem
              disabled={charted}
              onClick={() => actions.onFocus(line.id)}
            >
              {UI_ICONS.chart}
              {charted ? "In the Chart" : `Chart ${kind}`}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => actions.onCopyRow(line)}>
              {UI_ICONS.table}
              Copy Values
            </DropdownMenuItem>
          </DropdownMenuGroup>
          {isLine && (
            <>
              <DropdownMenuSeparator />
              {isResettable(figures.line) && (
                <DropdownMenuItem onClick={() => actions.onResetLine(line.id)}>
                  {UI_ICONS.reset}
                  Reset Line
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                variant="destructive"
                onClick={() => actions.onRemoveLine(line.id)}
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
}, sameRowData)

/** One line per row as shown, for the CSV and the clipboard. */
export function rowValues(figures: AnyFigures, section: string) {
  return [
    section,
    figures.kind === "line"
      ? figures.line.label
      : figures.kind === "section"
        ? `${figures.section.label} total`
        : figures.margin.label,
    ...figures.values.map((value) => String(Math.round(value))),
    String(Math.round(figures.outlook)),
    String(Math.round(figures.budgetFy)),
    String(Math.round(figures.priorFy)),
    formatPct(figures.variancePct),
  ]
}

export const CSV_HEAD = [
  "Section",
  "Line",
  ...MONTH_NAMES.map((name) => `${name.slice(0, 3)} ${REPORT_YEAR}`),
  "Outlook",
  "Budget",
  "Prior Year",
  "Variance",
]
