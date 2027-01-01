import { useRef } from "react"
import { Badge, type BadgeProps } from "@/components/reui/badge"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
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
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { useBudgetActions } from "./budget-context"
import { basisOf, shortfallOf, type Figures } from "./budget-math"
import { type GridRow } from "./budget-rows"
import {
  forecastEndOf,
  groupSummaryOf,
  HEALTH_LABEL,
  lineHealthOf,
  percentOf,
  timeUsedOf,
  type Health,
  type Window,
} from "./burn-math"
import { TODAY, WORKSTREAMS, type Line } from "./data"
import { formatMoney, formatMonthShort, formatShort } from "./format"
import { type InvFields } from "./inventory-lines-stub"
import { UI_ICONS } from "./icons"
import {
  CAP_BOX,
  CAP_TRUNCATE,
  DotSeparator,
  HEALTH_FILL,
  LineMark,
  OverUnder,
  TipRow,
  VendorMark,
  whoOf,
  WorkstreamMark,
} from "./value-faces"

type BudgetRow = Row<DataGridFeatures, GridRow>

/** 库存假数据下的显示：吨数、6 档状态。版型/色板沿用 ReUI 原版，只换文案。 */
const TON = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 })
const tons = (value: number) => `${TON.format(value)} 吨`

const INV_STATUS: Record<
  InvFields["status"],
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  out: { label: "缺货", variant: "destructive-light" },
  low: { label: "低于安全", variant: "destructive-light" },
  warn: { label: "接近安全", variant: "warning-light" },
  watch: { label: "偏低关注", variant: "info-light" },
  ok: { label: "充足", variant: "success-light" },
  na: { label: "未设安全", variant: "secondary" },
}

/** One row height for every row; -ms-2 sets the chevron's ink on the Line
 *  title's spine, the marks below moving with it. */
export const ROW_LINE = "-ms-2 flex h-7 min-w-0 items-center gap-2"

/** A bare chevron: the row's own wash already marks the hover. */
function Chevron({
  expanded,
  label,
  onToggle,
}: {
  expanded: boolean
  label: string
  onToggle: () => void
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-expanded={expanded}
      aria-label={label}
      onClick={onToggle}
      className={cn(
        "size-6 shrink-0 text-muted-foreground hover:bg-transparent hover:text-foreground aria-expanded:bg-transparent dark:hover:bg-transparent dark:aria-expanded:bg-transparent [&_svg]:transition-transform [&_svg]:duration-200 motion-reduce:[&_svg]:transition-none",
        expanded && "[&_svg]:rotate-90"
      )}
    >
      {UI_ICONS.chevron}
    </Button>
  )
}

export function LineCell({ row }: { row: BudgetRow }) {
  const { onView } = useBudgetActions()
  const item = row.original
  const expanded = row.getIsExpanded()

  if (item.kind === "group") {
    return (
      <span className={ROW_LINE}>
        <Chevron
          expanded={expanded}
          label={`${expanded ? "Collapse" : "Expand"} ${item.label}`}
          onToggle={() => row.toggleExpanded()}
        />
        <span className="flex min-w-0 items-center gap-1.5">
          {item.vendorId ? (
            <VendorMark vendorId={item.vendorId} />
          ) : item.workstream ? (
            <WorkstreamMark workstream={item.workstream} />
          ) : null}
          <span
            className={cn("min-w-0 font-medium text-foreground", CAP_TRUNCATE)}
          >
            {item.label}
          </span>
        </span>
        <span
          className={cn("shrink-0 text-muted-foreground tabular-nums", CAP_BOX)}
        >
          {item.count}
        </span>
      </span>
    )
  }

  const line = item.line!
  const inv = item.inv ?? null

  // 库存行：老版名称列是「首字圆 + 名称」，不用财务 demo 的头像+Tooltip
  // 那套嵌套（它会把中文名压到 0 宽）。结构与样式类沿用 ROW_LINE 的规格。
  if (inv) {
    return (
      <span className={ROW_LINE}>
        <span aria-hidden="true" className="size-6 shrink-0" />
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
            {(inv.category || line.name).slice(0, 1)}
          </span>
          <span className="min-w-0 flex-1 truncate text-start text-foreground">
            {line.name}
          </span>
        </span>
      </span>
    )
  }

  return (
    <span className={ROW_LINE}>
      {/* The chevron's room: the line's mark sits under its group's name. */}
      <span aria-hidden="true" className="size-6 shrink-0" />
      {/* The mark sits closer to its name than to the chevron. */}
      <span className="flex min-w-0 items-center gap-1.5">
        <Tooltip>
          <TooltipTrigger
            render={
              <span
                role="img"
                tabIndex={0}
                aria-label={whoOf(line)}
                className="flex shrink-0 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              />
            }
          >
            <LineMark line={line} />
          </TooltipTrigger>
          <TooltipContent>{whoOf(line)}</TooltipContent>
        </Tooltip>
        <Button
          variant="ghost"
          type="button"
          onClick={(event) => onView(line.id, event.currentTarget)}
          className={cn(
            "inline-block h-auto min-w-0 shrink cursor-pointer rounded-sm border-0 bg-transparent p-0 text-start text-xs font-normal text-foreground underline-offset-4 outline-none hover:bg-transparent hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-0",
            CAP_TRUNCATE
          )}
        >
          {line.name}
        </Button>
      </span>
    </span>
  )
}

/** "420 h × $165": the plan the budget is priced from. */
export function BasisCell({ row }: { row: GridRow }) {
  if (!row.line) return null
  const inv = row.inv
  return (
    <span className={cn("block text-muted-foreground", CAP_TRUNCATE)}>
      {inv ? inv.spec : basisOf(row.line)}
    </span>
  )
}

// ── Schedule ──

/** Month names over the schedule column, each over its month's cell. */
export function ScheduleHeader() {
  const { schedule, inventory } = useBudgetActions()
  if (inventory)
    return (
      <span className="block w-full text-start text-xs font-normal text-muted-foreground">
        状态
      </span>
    )
  return (
    // Under 256px the names would touch, so every other month is named.
    <span className="@container relative block h-4 w-full">
      <span className="sr-only">月度分布 / 状态</span>
      {schedule.months.map((month, index) => (
        <span
          key={month}
          aria-hidden="true"
          className={cn(
            "absolute top-0 -translate-x-1/2 text-xs font-normal text-muted-foreground",
            index % 2 === 1 && "@max-3xs:hidden"
          )}
          style={{ left: `${monthMiddleOf(schedule, month)}%` }}
        >
          {formatMonthShort(month)}
        </span>
      ))}
    </span>
  )
}

/** The middle of a month inside the window, in percent. */
function monthMiddleOf(schedule: Window, month: string) {
  const index = schedule.months.indexOf(month)
  const next = schedule.months[index + 1] ?? schedule.end
  return (percentOf(schedule, month) + percentOf(schedule, next)) / 2
}

/** The plan as a track, the part behind today filled by health, any slip
 *  past the plan hatched, and today as a tick. */
function ScheduleBar({
  start,
  end,
  finish,
  health,
  label,
}: {
  start: string
  end: string
  finish: string
  health: Health
  label: string
}) {
  const { schedule } = useBudgetActions()
  const from = percentOf(schedule, start)
  const to = percentOf(schedule, end)
  const slip = percentOf(schedule, finish)
  const today = percentOf(schedule, TODAY)
  const filled = health === "done" ? to : Math.min(Math.max(today, from), to)

  return (
    <span className="relative block h-7 w-full">
      {/* A soft cell under each month's name, behind the bar. */}
      {schedule.months.map((month) => (
        <span
          key={month}
          aria-hidden="true"
          className="absolute top-1/2 h-3.5 w-4 -translate-x-1/2 -translate-y-1/2 rounded-xs bg-muted"
          style={{ left: `${monthMiddleOf(schedule, month)}%` }}
        />
      ))}
      <span
        aria-hidden="true"
        className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-muted-foreground/20"
        style={{ left: `${from}%`, width: `${to - from}%` }}
      />
      {filled > from ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-1/2 h-2 -translate-y-1/2 rounded-full",
            HEALTH_FILL[health]
          )}
          style={{ left: `${from}%`, width: `${filled - from}%` }}
        />
      ) : null}
      {slip > to ? (
        <span
          aria-hidden="true"
          className="absolute top-1/2 h-2 -translate-y-1/2 rounded-e-full border border-destructive bg-[repeating-linear-gradient(135deg,var(--destructive)_0_1px,transparent_1px_4px)]"
          style={{ left: `${to}%`, width: `${slip - to}%` }}
        />
      ) : null}
      <span
        aria-hidden="true"
        className="absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
        style={{ left: `${today}%` }}
      />
      <span className="sr-only">{label}</span>
    </span>
  )
}

const scheduleLabel = (
  start: string,
  end: string,
  finish: string,
  health: Health
) =>
  `${formatShort(start)} to ${formatShort(end)}${finish > end ? `, forecast to ${formatShort(finish)}` : ""}, ${HEALTH_LABEL[health].toLowerCase()}`

export function ScheduleCell({ row }: { row: GridRow }) {
  const { inventory } = useBudgetActions()
  if (inventory && row.inv) {
    const s = INV_STATUS[row.inv.status]
    return (
      <span className="flex h-7 items-center">
        <Badge variant={s.variant} className="tabular-nums">
          {s.label}
        </Badge>
      </span>
    )
  }
  if (row.kind === "group") {
    const lines = (row.subRows ?? []).flatMap((sub) =>
      sub.line ? [sub.line] : []
    )
    const summary = groupSummaryOf(lines)
    if (!summary) return null
    const end = lines
      .map((line: Line) => line.end)
      .sort()
      .reverse()[0]
    return (
      <ScheduleBar
        start={summary.start}
        end={end}
        finish={summary.end}
        health={summary.health}
        label={scheduleLabel(summary.start, end, summary.end, summary.health)}
      />
    )
  }
  const line = row.line!
  const finish = forecastEndOf(line)
  const health = lineHealthOf(line)
  return (
    <ScheduleBar
      start={line.start}
      end={line.end}
      finish={finish}
      health={health}
      label={scheduleLabel(line.start, line.end, finish, health)}
    />
  )
}

// ── Money ──

export function MoneyCell({ row, value }: { row: GridRow; value: number }) {
  const inv = row.inv ?? null
  return (
    <span
      className={cn(
        "tabular-nums",
        CAP_BOX,
        row.kind === "group" && "font-medium",
        // Nothing spent yet reads quieter than a real figure.
        value === 0 && "text-muted-foreground"
      )}
    >
      {inv ? tons(value) : formatMoney(value)}
    </span>
  )
}

// ── Spent ──

/** The share's badge in its health's tone, as the schedule bars are. */
const HEALTH_BADGE: Record<Health, NonNullable<BadgeProps["variant"]>> = {
  over: "destructive-light",
  ahead: "warning-light",
  ok: "info-light",
  done: "success-light",
  idle: "outline",
}

export const spentShareOf = (figures: Figures) =>
  figures.budget === 0 ? 0 : figures.actual / figures.budget

const percentText = (share: number) => `${Math.round(share * 100)}%`

function NotStarted() {
  return (
    <Badge variant="outline" className="text-muted-foreground">
      <span aria-hidden="true">n/a</span>
      <span className="sr-only">Not started</span>
    </Badge>
  )
}

/** A group's or the project's share spent, in its health's tone; the
 *  project's own is over or on track. */
export function SpentChip({
  figures,
  health,
}: {
  figures: Figures
  health?: Health
}) {
  const tone = health ?? (figures.forecast > figures.budget ? "over" : "ok")
  // Nothing started under it: the same n/a its lines show.
  if (tone === "idle" && figures.actual === 0) return <NotStarted />
  return (
    <Badge variant={HEALTH_BADGE[tone]} className="tabular-nums">
      {percentText(spentShareOf(figures))}
    </Badge>
  )
}

/** 覆盖率：库存口径 = 现存量 / 安全库存；安全线为 0 时显示 —。 */
function coverageShare(figures: Figures) {
  return figures.budget === 0 ? 0 : figures.actual / figures.budget
}

function InvCoverage({ inv }: { inv: InvFields }) {
  if (inv.safety <= 0)
    return <span className="text-muted-foreground">—</span>
  return (
    <Badge
      variant={
        inv.status === "out" || inv.status === "low"
          ? "destructive-light"
          : inv.status === "warn" || inv.status === "watch"
            ? "warning-light"
            : "success-light"
      }
      className="tabular-nums"
    >
      {percentText(coverageShare({ budget: inv.safety, actual: inv.qty, forecast: 0 }))}
    </Badge>
  )
}

/** A line's share spent; the chip opens the line, its tooltip sets the
 *  share against the time gone and what is left. */
export function SpentCell({ row }: { row: GridRow }) {
  const { onView } = useBudgetActions()
  const line = row.line
  if (row.inv) {
    return <InvCoverage inv={row.inv} />
  }
  if (!line)
    return (
      <SpentChip
        figures={row.figures}
        health={
          groupSummaryOf(
            (row.subRows ?? []).flatMap((sub) => (sub.line ? [sub.line] : []))
          )?.health
        }
      />
    )
  if (line.status === "notStarted") return <NotStarted />

  const share = spentShareOf(row.figures)
  const timeUsed = percentText(timeUsedOf(line))
  const health = lineHealthOf(line)
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Badge
            variant={HEALTH_BADGE[health]}
            render={<button type="button" />}
            aria-label={`${line.name}: ${percentText(share)} of the budget spent, ${timeUsed} of its time gone`}
            onClick={(event) => onView(line.id, event.currentTarget)}
            className="tabular-nums outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
        }
      >
        {percentText(share)}
      </TooltipTrigger>
      <TooltipContent>
        <span className="flex min-w-44 flex-col gap-1.5 py-0.5">
          <span className="flex items-center gap-1.5 font-medium">
            {line.name}
            <DotSeparator className="bg-current opacity-50" />
            {WORKSTREAMS[line.workstream].label}
          </span>
          <TipRow
            dot={HEALTH_FILL[health]}
            label="Spent"
            value={percentText(share)}
          />
          <TipRow
            dot={health === "ahead" ? "bg-warning" : "bg-current opacity-40"}
            label="Time used"
            value={timeUsed}
          />
          <TipRow
            dot="bg-current opacity-40"
            label="Left to spend"
            value={formatMoney(row.figures.forecast - row.figures.actual)}
          />
          <span className="flex items-center gap-1 opacity-60 [&_svg]:size-3">
            Click to open the line
            {UI_ICONS.chevron}
          </span>
        </span>
      </TooltipContent>
    </Tooltip>
  )
}

/** The figure over a soft fill in its own tone, edge to edge under the
 *  column line, so a problem reads from across the grid. */
export function OverUnderCell({ row }: { row: GridRow }) {
  const inv = row.inv ?? null
  if (inv) {
    return (
      <>
        {inv.gap > 0 ? (
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-destructive/8 dark:bg-destructive/15"
          />
        ) : null}
        <div
          className={cn(
            "relative flex items-center",
            row.kind === "group" && "font-medium"
          )}
        >
          {inv.safety <= 0 ? (
            <span className="text-muted-foreground">—</span>
          ) : (
            <>
              <strong className={cn("tabular-nums", inv.gap > 0 && "text-destructive-foreground")}>
                {inv.gap > 0 ? TON.format(inv.gap) : "0"}
              </strong>
              <span className="ms-1 text-xs text-muted-foreground tabular-nums">
                / {TON.format(inv.batch)}
              </span>
            </>
          )}
        </div>
      </>
    )
  }
  return (
    <>
      {row.overUnder !== 0 ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-0",
            row.overUnder < 0
              ? "bg-destructive/8 dark:bg-destructive/15"
              : "bg-success/8 dark:bg-success/12"
          )}
        />
      ) : null}
      <div className={cn("relative", row.kind === "group" && "font-medium")}>
        <OverUnder value={row.overUnder} driver={row.driver} line={row.line} />
      </div>
    </>
  )
}

// ── Row menu ──

/** A group's menu: a new line already in the group, or its lines as CSV. */
function GroupActions({ row }: { row: GridRow }) {
  const { onAddLine, onExport } = useBudgetActions()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const lines = (row.subRows ?? []).flatMap((sub) =>
    sub.line ? [sub.line] : []
  )
  const preset = row.vendorId
    ? { vendorId: row.vendorId }
    : { workstream: row.workstream }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            ref={triggerRef}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${row.label}`}
            className="text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
          />
        }
      >
        {UI_ICONS.more}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{row.label}</DropdownMenuLabel>
          <DropdownMenuItem
            onClick={() => onAddLine(preset, triggerRef.current as HTMLElement)}
          >
            {UI_ICONS.plus}
            Add Line
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onExport(lines)}>
            {UI_ICONS.export}
            Export Lines
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function ActionsCell({ row }: { row: GridRow }) {
  const { onView, onActivity, onEdit, onMove, onRemove, forecast } =
    useBudgetActions()
  // Flows return focus to the button, not the menu item that closed.
  const triggerRef = useRef<HTMLButtonElement>(null)
  const line = row.line
  if (!line) return <GroupActions row={row} />
  const shortfall = shortfallOf(line)
  const origin = () => triggerRef.current as HTMLElement

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            ref={triggerRef}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${line.name}`}
            className="text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
          />
        }
      >
        {UI_ICONS.more}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Line</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => onView(line.id, origin())}>
            {UI_ICONS.view}
            View Line
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onActivity(line.id, origin())}>
            {UI_ICONS.hours}
            View Activity
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onEdit(line.id, origin())}>
            {UI_ICONS.edit}
            Edit Line
          </DropdownMenuItem>
        </DropdownMenuGroup>
        {line.status !== "done" || shortfall !== 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Budget</DropdownMenuLabel>
              {line.status !== "done" ? (
                <DropdownMenuItem onClick={() => forecast.set({ id: line.id })}>
                  {UI_ICONS.forecast}
                  Update Forecast
                </DropdownMenuItem>
              ) : null}
              {shortfall !== 0 ? (
                <DropdownMenuItem onClick={() => onMove(line.id, origin())}>
                  {UI_ICONS.reserve}
                  {shortfall > 0 ? "Cover Overrun" : "Release Savings"}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuGroup>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem
            variant="destructive"
            onClick={() => onRemove(line.id, origin())}
          >
            {UI_ICONS.trash}
            Delete Line
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
