import type { CSSProperties, ReactNode } from "react"
import { cn } from "cn"

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { shareOf, type ChartModel } from "./chart-model"
import {
  COMPARE_LABEL,
  isCompareBase,
  isForecastMonth,
  MONTH_NAMES,
  MONTHS,
  QUARTERS,
  REPORT_YEAR,
  type Quarter,
} from "./data"
import { formatMoney, formatMoneyChange, formatPct } from "./format"
import { useStatementActions } from "./grid-context"
import { labelOf } from "./model"
import { marginRowId, sectionRowId } from "./rows"
import {
  CAP_BOX,
  CAP_TRUNCATE,
  INPUT_TONE,
  SERIES_BAR,
  SERIES_FORECAST,
  Swatch,
  TIP_DARK,
  TipFacts,
  TipHead,
  TONE_LABEL,
  TONE_TEXT,
  VarianceGauge,
} from "./value-faces"

/** Room over the plot; the bars stand on the cell's floor. Marks never take
 *  a press: the cell's own button does. */
const PLOT = "pointer-events-none absolute inset-x-0 top-3 bottom-0"

const MOVE =
  "transition-transform duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"

/** A bar's free end is softly rounded, the theme radius scaled down. */
const BAR_END = "rounded-[calc(var(--radius)*0.3)]"

/** The base behind every bar: wide and pale, so the value reads against it. */
const BASE_BAR = "bg-muted-foreground/15 dark:bg-muted-foreground/25"

/** Header pickers own their whole cell: no box, the value fills the cell so
 *  the chevron sits at its end, and the overlay makes the cell the button. */
// The installed select sets a trigger's height under its size variant, which
// outranks a plain height, so the block's 28px is restated there.
const CELL_PICKER =
  "h-7 data-[size=sm]:h-7 gap-1.5 border-0 bg-transparent text-xs font-semibold shadow-none after:absolute after:inset-0 focus-visible:ring-0 dark:bg-transparent dark:hover:bg-transparent [&>svg]:opacity-60 hover:[&>svg]:opacity-100 *:data-[slot=select-value]:flex-1 *:data-[slot=select-value]:text-start"

const shift = (share: number): CSSProperties => ({
  transform: `translateY(${share}%)`,
})

/** A bar spanning two shares: a clipping window slides to one, the bar to the
 *  other, by translate only, so the rounded end never squashes. */
function Bar({
  from,
  to,
  width,
  fill,
  square = false,
}: {
  from: number
  to: number
  width: string
  fill: string
  /** The lower part of a stack: no rounded end under the part above. */
  square?: boolean
}) {
  const up = to >= from
  const low = Math.min(from, to)
  const high = Math.max(from, to)
  const window = up ? -low : 100 - high
  const bar = (up ? 100 - high : -low) - window
  return (
    <span
      className={cn(
        "absolute inset-y-0 start-1/2 -translate-x-1/2 overflow-hidden rtl:translate-x-1/2",
        MOVE,
        width
      )}
      style={shift(window)}
    >
      <span
        className={cn("absolute inset-0", MOVE, !square && BAR_END, fill)}
        style={shift(bar)}
      />
    </span>
  )
}

function Gridlines({ chart }: { chart: ChartModel }) {
  return (
    <span aria-hidden="true" className={PLOT}>
      {chart.ticks.map((tick) => (
        <span
          key={tick}
          className={cn(
            "absolute inset-x-0 h-px",
            tick === 0 ? "bg-foreground/20" : "bg-border/60"
          )}
          style={{ bottom: `${shareOf(tick, chart.domain)}%` }}
        />
      ))}
    </span>
  )
}

const monthText = (month: number) => `${MONTH_NAMES[month]} ${REPORT_YEAR}`

// ── Top row: the controls that drive the band ──

/** Every row the band can chart, grouped as the statement reads. */
function useFocusOptions() {
  const { statement } = useStatementActions()
  const groups = statement.sections.map((section) => ({
    label: section.section.label,
    items: [
      { value: sectionRowId(section.section.id), label: section.section.label },
      ...section.lines.map((line) => ({
        value: line.line.id,
        label: line.line.label,
      })),
    ],
  }))
  const margins = statement.margins.map((margin) => ({
    value: marginRowId(margin.margin.id),
    label: margin.margin.label,
  }))
  return {
    groups,
    margins,
    items: [...groups.flatMap((group) => group.items), ...margins],
  }
}

/** The chart's subject, picked from the whole cell over the line column. */
export function FocusHeader() {
  const { focus, onFocus, chart } = useStatementActions()
  const { groups, margins, items } = useFocusOptions()
  return (
    <Select
      value={focus}
      items={items}
      onValueChange={(value) => {
        if (value !== null && items.some((item) => item.value === value))
          onFocus(value)
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label="Charted row"
        className={cn(
          CELL_PICKER,
          "w-full min-w-0 justify-start ps-(--grid-lead-px) pe-2"
        )}
      >
        <SelectValue className="min-w-0 truncate">
          {() => chart?.label ?? "None"}
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        align="start"
        alignItemWithTrigger={false}
        className="max-h-80 min-w-52"
      >
        {groups.map((group) => (
          <SelectGroup key={group.label}>
            <SelectLabel>{group.label}</SelectLabel>
            {group.items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
        <SelectSeparator />
        <SelectGroup>
          <SelectLabel>Margins</SelectLabel>
          {margins.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

/** The full year group: the base every variance reads against. */
export function CompareHeader() {
  const { compare, onCompareChange } = useStatementActions()
  const items = (["budget", "prior"] as const).map((value) => ({
    value,
    label: `vs ${COMPARE_LABEL[value]}`,
  }))
  return (
    <Select
      value={compare}
      items={items}
      onValueChange={(value) => {
        if (value !== null && isCompareBase(value)) onCompareChange(value)
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label="Compare against"
        className={cn(CELL_PICKER, "w-full min-w-0 justify-start px-2")}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="center" alignItemWithTrigger={false}>
        <SelectGroup>
          <SelectLabel>Full Year Against</SelectLabel>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

/** A quarter over its three months; the open quarter says so. */
export function QuarterHeader({ quarter }: { quarter: Quarter }) {
  const open = quarter.months.some(isForecastMonth)
  return (
    <span className="flex h-full items-center justify-center gap-1.5">
      <span className={CAP_BOX}>
        {quarter.label} {REPORT_YEAR}
      </span>
      <span
        className={cn(
          CAP_BOX,
          "font-normal",
          open ? INPUT_TONE : "text-muted-foreground"
        )}
      >
        {open ? "Forecast" : "Closed"}
      </span>
    </span>
  )
}

/** A month's own label; open months read blue, as their cells take writes. */
export function MonthLabel({ month }: { month: number }) {
  const open = isForecastMonth(month)
  return (
    <span className={cn(CAP_BOX, "block text-end", open && INPUT_TONE)}>
      {MONTHS[month]}
      <span className="sr-only">{open ? ", forecast" : ", closed"}</span>
    </span>
  )
}

/** The variance column names the base it reads against. */
export function VsLabel() {
  const { compare } = useStatementActions()
  return (
    <span className={cn(CAP_BOX, "block text-end")}>
      vs {COMPARE_LABEL[compare]}
    </span>
  )
}

// ── The key cell over the line column ──

function KeyItem({
  swatch,
  children,
}: {
  swatch: ReactNode
  children: ReactNode
}) {
  return (
    <span className="flex h-4 min-w-0 items-center justify-end gap-1.5">
      <span className={cn(CAP_TRUNCATE, "min-w-0")}>{children}</span>
      {swatch}
    </span>
  )
}

export function AxisChart() {
  const { chart, compare } = useStatementActions()
  if (!chart) return null
  return (
    <span className="absolute inset-0 flex">
      {/* The key reads into the bars: right aligned, swatches last. */}
      <span className="flex min-w-0 flex-1 flex-col items-end justify-center gap-3 overflow-hidden px-3 text-xs font-normal text-muted-foreground">
        <KeyItem swatch={<Swatch className={SERIES_BAR} />}>
          {chart.label}
        </KeyItem>
        <KeyItem swatch={<Swatch className={SERIES_FORECAST} />}>
          Forecast
        </KeyItem>
        <KeyItem swatch={<Swatch className={BASE_BAR} />}>
          {COMPARE_LABEL[compare]}
        </KeyItem>
      </span>
    </span>
  )
}

/** The value bar: blue while closed, violet while open, red below zero. */
function valueTone(value: number, open: boolean) {
  if (value < 0) return open ? "bg-destructive/45" : "bg-destructive/70"
  return open ? SERIES_FORECAST : SERIES_BAR
}

// ── A month's bar ──

export function MonthChart({ month }: { month: number }) {
  const { chart, compare, pinnedMonth, onPinMonth } = useStatementActions()
  if (!chart) return null
  const bar = chart.months[month]
  if (!bar) return null
  const open = isForecastMonth(month)
  const zero = shareOf(0, chart.domain)
  const pinned = pinnedMonth === month
  const base = COMPARE_LABEL[compare]

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-pressed={pinned}
            aria-label={`${monthText(month)}, ${chart.label} ${formatMoney(bar.value)}, ${formatPct(bar.pct)} vs ${base}, ${TONE_LABEL[bar.tone]}. ${pinned ? "Unpin" : "Pin"} the month`}
            className={cn(
              // Clipped, so the lifted layers never reach into the rows below.
              "absolute inset-0 cursor-pointer overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
              pinned
                ? "bg-blue-500/10 dark:bg-blue-400/15"
                : "hover:bg-muted/60 dark:hover:bg-muted/40"
            )}
            onClick={() => onPinMonth(pinned ? null : month)}
          />
        }
      >
        <Gridlines chart={chart} />
        <span aria-hidden="true" className={PLOT}>
          <Bar
            from={zero}
            to={shareOf(bar.base, chart.domain)}
            width="w-7"
            fill={BASE_BAR}
          />
          <Bar
            from={zero}
            to={shareOf(bar.value, chart.domain)}
            width="w-3"
            fill={valueTone(bar.value, open)}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        sideOffset={6}
        className={cn(
          "flex min-w-56 flex-col items-stretch gap-1.5 p-4",
          TIP_DARK
        )}
      >
        <TipHead
          title={chart.label}
          meta={`${monthText(month)}, ${open ? "forecast" : "closed"}`}
        />
        <TipFacts
          rows={[
            [chart.label, formatMoney(bar.value)],
            [base, formatMoney(bar.base)],
            [
              "Variance",
              `${formatMoneyChange(bar.value - bar.base)} (${formatPct(bar.pct)})`,
            ],
          ]}
        />
      </TooltipContent>
    </Tooltip>
  )
}

// ── The quarter sums ──

/** A quarter's sum against its base on the quarters' own scale. */
export function QuarterChart({ index }: { index: number }) {
  const { chart, compare } = useStatementActions()
  if (!chart) return null
  const { figures, quarterDomain } = chart
  const value = figures.quarters[index] ?? 0
  const base = figures.quarterBase[index] ?? 0
  const quarter = QUARTERS[index]
  const zero = shareOf(0, quarterDomain)
  const open = quarter ? quarter.months.some(isForecastMonth) : false
  const tone = figures.quarterTones[index] ?? "within"
  const pct = base === 0 ? null : ((value - base) / Math.abs(base)) * 100
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div className="absolute inset-0 overflow-hidden bg-muted/40" />
        }
      >
        <span aria-hidden="true" className={PLOT}>
          <Bar
            from={zero}
            to={shareOf(base, quarterDomain)}
            width="w-8"
            fill={BASE_BAR}
          />
          <Bar
            from={zero}
            to={shareOf(value, quarterDomain)}
            width="w-3.5"
            fill={valueTone(value, open)}
          />
        </span>
        <span
          className={cn(
            "absolute inset-x-0 top-1 text-center text-xs font-semibold tabular-nums",
            TONE_TEXT[tone]
          )}
        >
          {formatPct(pct, 0)}
        </span>
        <span className="sr-only">, {TONE_LABEL[tone]}</span>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        sideOffset={6}
        className={cn(
          "flex min-w-56 flex-col items-stretch gap-1.5 p-4",
          TIP_DARK
        )}
      >
        <TipHead
          title={chart.label}
          meta={`${quarter?.label ?? ""} ${REPORT_YEAR}, ${open ? "forecast" : "closed"}`}
        />
        <TipFacts
          rows={[
            ["Quarter", formatMoney(value)],
            [COMPARE_LABEL[compare], formatMoney(base)],
            [
              "Variance",
              `${formatMoneyChange(value - base)} (${formatPct(pct)})`,
            ],
          ]}
        />
      </TooltipContent>
    </Tooltip>
  )
}

// ── The full year cells ──

/** The outlook in front of its base, on its own scale; the outlook stacks
 *  the closed months under the open ones. */
export function FyChart() {
  const { chart, compare } = useStatementActions()
  if (!chart) return null
  const { figures, fyDomain } = chart
  const zero = shareOf(0, fyDomain)
  const at = (value: number) => shareOf(value, fyDomain)
  const base = COMPARE_LABEL[compare]
  return (
    <Tooltip>
      <TooltipTrigger
        render={<div className="absolute inset-0 overflow-hidden" />}
      >
        <span aria-hidden="true" className={PLOT}>
          <span
            className="absolute inset-x-0 h-px bg-foreground/20"
            style={{ bottom: `${zero}%` }}
          />
          <Bar
            from={zero}
            to={at(figures.baseFy)}
            width="w-10"
            fill={BASE_BAR}
          />
          <Bar
            from={zero}
            to={at(figures.closed)}
            width="w-4"
            fill={SERIES_BAR}
            square={Math.abs(figures.open) > 0.5}
          />
          <Bar
            from={at(figures.closed)}
            to={at(figures.outlook)}
            width="w-4"
            fill={SERIES_FORECAST}
          />
        </span>
        <span className="sr-only">
          Outlook {formatMoney(figures.outlook)}, {base}{" "}
          {formatMoney(figures.baseFy)}
        </span>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        sideOffset={6}
        className={cn(
          "flex min-w-56 flex-col items-stretch gap-1.5 p-4",
          TIP_DARK
        )}
      >
        <TipHead title={chart.label} meta={`Full year ${REPORT_YEAR}`} />
        <TipFacts
          rows={[
            ["Closed, Jan to Sep", formatMoney(figures.closed)],
            ["Forecast, Oct to Dec", formatMoney(figures.open)],
            ["Outlook", formatMoney(figures.outlook)],
            [base, formatMoney(figures.baseFy)],
          ]}
        />
      </TooltipContent>
    </Tooltip>
  )
}

// The readout sits at the cell's foot, placed by its own height. On a slow
// device the gauge's scale arrived after the bar, 16px and then 32, and the
// headline above it stepped up 16px (8x CPU, 2026-11-17). It shows once its
// last node, the marker after the gauge, is in the document, as the header's
// tools do (statement-header.tsx).
const READOUT_AWAIT_WHOLE = "[&:not(:has(>[data-readout-end]))]:invisible"

/** The headline: the full year variance and where it lands on the gauge. */
export function ReadoutChart() {
  const { chart, compare, tolerance } = useStatementActions()
  if (!chart) return null
  const { figures } = chart
  return (
    <span
      className={cn(
        "absolute inset-0 flex flex-col justify-end gap-2 px-(--grid-cell-px) pt-3 pb-2.5 text-start font-normal",
        READOUT_AWAIT_WHOLE
      )}
    >
      <span className="flex min-w-0 flex-col gap-1.5">
        <span className="flex h-4 items-center text-xs text-muted-foreground">
          <span className={CAP_TRUNCATE}>
            {labelOf(figures)} vs {COMPARE_LABEL[compare]}
          </span>
        </span>
        <span className="flex h-6 items-baseline gap-2">
          <span
            className={cn(
              // The Dashboard's figure size, on the row's own 24px line.
              "text-2xl/6 font-semibold tracking-tight tabular-nums",
              TONE_TEXT[figures.tone]
            )}
          >
            {formatPct(figures.variancePct)}
          </span>
          <span className="truncate text-xs text-muted-foreground tabular-nums">
            {formatMoneyChange(figures.variance)}
          </span>
        </span>
        <span className="sr-only">, {TONE_LABEL[figures.tone]}</span>
      </span>
      <VarianceGauge
        pct={figures.variancePct}
        tolerance={tolerance}
        better={figures.better}
      />
      <span data-readout-end hidden />
    </span>
  )
}
