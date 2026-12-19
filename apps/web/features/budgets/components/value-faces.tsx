import { type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"

import { driverLabel, driverSpoken, type Driver } from "./budget-math"
import { type Health } from "./burn-math"
import {
  LINE_STATUSES,
  PEOPLE,
  VENDORS,
  type Line,
  type LineStatus,
  type Person,
  type VendorId,
  type WorkstreamId,
} from "./data"
import { formatMoney, formatSigned } from "./format"
import { LINE_ICONS, MARK_ICONS, UI_ICONS, WORKSTREAM_ICONS } from "./icons"

/** Trims a label to its cap height, so items-center centres the letters. */
export const CAP_BOX = "[text-box:trim-both_cap_alphabetic]"
/** CAP_BOX that still ellipsizes, clipping only sideways. */
export const CAP_TRUNCATE = `${CAP_BOX} overflow-x-clip text-ellipsis whitespace-nowrap`

/** Field labels one line tall, 12px, as reui.io draws the block. The
 *  installed FieldLabel passes `leading-snug` to its Label, and through cn()
 *  that outranks the Label's own `leading-none`, so every label came out
 *  17px and each field 5px taller than the block's. Set on the container of
 *  a form: the line sheet and the forecast popover. */
export const FIELD_LABEL_LINE = "[&_[data-slot=field-label]]:leading-none"

/** A number field's figure at the Input's size: 14px on a phone, 12px from
 *  md (2026-11-17, standard type). The CLI's NumberField sets 14px at every
 *  width, so beside the form's inputs and selects its figures stood larger. */
export const NUMBER_TEXT = "tabular-nums md:text-xs/relaxed"

/** Column names as every other grid in Margin draws them: 12px, regular,
 *  the sortable headers' colour (2026-11-17, standard type). Line and Basis
 *  sort by nothing, so their names are plain strings, which the table sets
 *  at 14px medium; the sorting headers' buttons set their own 12px. */
export const HEADER_ROW =
  "[&>th]:text-xs [&>th]:font-normal [&>th]:text-secondary-foreground/80"

// ── People ──

const initialsOf = (name: string) =>
  name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)

// With a photo coming, the initials wait: Base UI otherwise renders them on
// the server and swaps in the photo once it loads, so each load flashed
// initials first. A person with no photo shows them at once.
const FALLBACK_DELAY = 600

export function PersonAvatar({
  person,
  size = "sm",
}: {
  person: Person
  size?: "sm" | "default"
}) {
  return (
    <Avatar size={size} className="shrink-0">
      {person.avatar ? <AvatarImage src={person.avatar} alt="" /> : null}
      <AvatarFallback delay={person.avatar ? FALLBACK_DELAY : undefined}>
        {initialsOf(person.name)}
      </AvatarFallback>
    </Avatar>
  )
}

/** Avatar and name. */
export function PersonFace({
  person,
  plain = false,
}: {
  person: Person
  /** Untrimmed text, for select items that size by their line. */
  plain?: boolean
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <PersonAvatar person={person} />
      <span
        className={cn(
          "min-w-0 text-sm text-foreground",
          plain ? "truncate" : CAP_TRUNCATE
        )}
      >
        {person.name}
      </span>
    </span>
  )
}

// ── Workstreams ──

/** A row's glyph tile: the Dashboard's raised tile, as Controls' are, at the
 *  rows' 24px (2026-11-17, the developer's request "на странице Budgets
 *  сделай icon-tile"). The block drew the plain `outline` tile. */
const ROW_TILE = { variant: "elevated", size: "xs" } as const

export function WorkstreamMark({ workstream }: { workstream: WorkstreamId }) {
  return (
    <IconTile {...ROW_TILE} aria-hidden="true">
      {WORKSTREAM_ICONS[workstream]}
    </IconTile>
  )
}

// ── Vendors ──

/** A company on its glyph tile, a freelancer by their face, the in-house
 *  team on the team glyph. */
export function VendorMark({ vendorId }: { vendorId: VendorId }) {
  const vendor = VENDORS[vendorId]
  if (vendor.personId) return <PersonAvatar person={PEOPLE[vendor.personId]} />
  return (
    <IconTile {...ROW_TILE} aria-hidden="true">
      {vendor.mark ? MARK_ICONS[vendor.mark] : UI_ICONS.team}
    </IconTile>
  )
}

/** An in-house line shows its owner's face, any other line its own glyph,
 *  and a line added later its vendor's. */
export function LineMark({ line }: { line: Line }) {
  if (line.ownerId) return <PersonAvatar person={PEOPLE[line.ownerId]} />
  const icon = LINE_ICONS[line.id]
  return icon ? (
    <IconTile {...ROW_TILE} aria-hidden="true">
      {icon}
    </IconTile>
  ) : (
    <VendorMark vendorId={line.vendorId} />
  )
}

/** "Kestrel & Vale, Implementation agency" or "Anika Rao, in-house". */
export const whoOf = (line: Line) =>
  line.ownerId
    ? `${PEOPLE[line.ownerId].name}, in-house`
    : `${VENDORS[line.vendorId].name}, ${VENDORS[line.vendorId].kind.toLowerCase()}`

export function VendorFace({
  vendorId,
  plain = false,
}: {
  vendorId: VendorId
  plain?: boolean
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <VendorMark vendorId={vendorId} />
      <span className={plain ? "truncate" : CAP_TRUNCATE}>
        {VENDORS[vendorId].name}
      </span>
    </span>
  )
}

// ── Status ──

export function StatusBadge({ status }: { status: LineStatus }) {
  return (
    <Badge variant={LINE_STATUSES[status].badge} className="shrink-0">
      {LINE_STATUSES[status].label}
    </Badge>
  )
}

// ── Money ──

/** Over budget reads red, under budget green, on budget muted. */
export const toneOf = (overUnder: number) =>
  overUnder < 0
    ? // The darker red holds its contrast on the light over-budget tint.
      "text-destructive-foreground dark:text-destructive"
    : overUnder > 0
      ? // The darker green loses contrast on the dark under-budget tint.
        "text-success-foreground dark:text-success"
      : "text-muted-foreground"

export const spokenOverUnder = (overUnder: number) =>
  overUnder === 0
    ? "on budget"
    : `${formatMoney(overUnder)} ${overUnder < 0 ? "over" : "under"} budget`

/** The signed figure, and the part that drives it when there is one. */
export function OverUnder({
  value,
  driver,
  line,
}: {
  value: number
  driver?: Driver | null
  line?: Line
}) {
  return (
    <span className="flex min-w-0 items-center justify-end gap-2 tabular-nums">
      {driver && line ? (
        <span
          aria-hidden="true"
          className={cn("truncate text-xs text-foreground/70", CAP_BOX)}
        >
          {driverLabel(driver, line)}
        </span>
      ) : null}
      <span
        aria-hidden="true"
        className={cn("whitespace-nowrap", toneOf(value), CAP_BOX)}
      >
        {formatSigned(value)}
      </span>
      <span className="sr-only">
        {spokenOverUnder(value)}
        {driver && line ? `, ${driverSpoken(driver, line)}` : ""}
      </span>
    </span>
  )
}

// ── Health ──

/** A health as a plain fill, for the schedule bars. */
export const HEALTH_FILL: Record<Health, string> = {
  over: "bg-destructive",
  ahead: "bg-warning",
  ok: "bg-info",
  done: "bg-success",
  idle: "bg-muted-foreground/60",
}

/** One row of a dark tooltip: a tone dot, what it is, the figure. */
export function TipRow({
  dot,
  label,
  value,
}: {
  dot: string
  label: string
  value: string
}) {
  return (
    <span className="flex items-center gap-2">
      <span className={cn("size-2 shrink-0 rounded-full", dot)} />
      <span className="flex-1 opacity-70">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </span>
  )
}

/** A y-axis label set flush with the chart's start edge, so it lines up
 *  with the legend under it. */
export function StartTick({
  y = 0,
  payload,
  format,
}: {
  y?: number
  payload?: { value: number }
  format: (value: number) => string
}) {
  return (
    <text x={0} y={y} dy="0.355em" textAnchor="start">
      {payload ? format(Number(payload.value)) : null}
    </text>
  )
}

/** A small dot between rendered segments, never a typed glyph. */
export function DotSeparator({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-1 shrink-0 rounded-full bg-muted-foreground/40",
        className
      )}
    />
  )
}

/** The grid's empty, no-results and failed states share one shape. */
export function StateMessage({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action: ReactNode
}) {
  return (
    <Empty className="py-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        {/* The grid's empty cell mutes its text; the title takes its weight back. */}
        <EmptyTitle className="text-foreground">{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>{action}</EmptyContent>
    </Empty>
  )
}
