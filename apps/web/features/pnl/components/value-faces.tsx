import type { ReactNode } from "react"
import { cn } from "cn"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"

import {
  CONFIDENCE_LABEL,
  OWNER_BY_ID,
  SECTION_BY_ID,
  type Better,
  type Confidence,
  type SectionId,
} from "./data"
import { formatPct } from "./format"
import { TONE_ICONS } from "./icons"
import { IsoMark } from "./iso-icons"
import type { Tone } from "./model"

/** Inputs read blue, the spreadsheet convention for a value you can change. */
export const INPUT_TONE = "text-blue-600 dark:text-blue-400"

/** Trims a label to its cap height, so it centres beside a glyph. */
export const CAP_BOX = "[text-box:trim-both_cap_alphabetic]"

/** CAP_BOX that still ellipsizes, clipping only sideways. */
export const CAP_TRUNCATE = `${CAP_BOX} overflow-x-clip text-ellipsis whitespace-nowrap`

/** Dark mode keeps the popup a dark slab with light ink, as in light mode,
 *  by swapping the two inks it reads, on the popup only. */
export const TIP_DARK =
  "dark:[--foreground:oklch(0.269_0_0)] dark:[--color-foreground:oklch(0.269_0_0)] dark:[--background:oklch(0.985_0_0)] dark:[--color-background:oklch(0.985_0_0)] dark:ring-1 dark:ring-white/10"

export const TONE_LABEL: Record<Tone, string> = {
  fav: "Favourable",
  unfav: "Adverse",
  within: "In Line",
}

/** Words in the variance hue, at 4.5:1 in both themes. */
export const TONE_TEXT: Record<Tone, string> = {
  fav: "text-success-foreground",
  unfav: "text-destructive",
  within: "text-muted-foreground",
}

/** The hue on glyphs and marks. */
const TONE_GLYPH: Record<Tone, string> = {
  fav: "text-success",
  unfav: "text-destructive",
  within: "text-muted-foreground",
}

// ── Chart series, one hue family so stacks read as parts of one whole ──

/** The charted value: a solid bar while closed. */
export const SERIES_BAR = "bg-blue-500 dark:bg-blue-400"

/** Forecast months take their own hue: the value is still open. */
export const SERIES_FORECAST = "bg-violet-500 dark:bg-violet-400"

/** The dot between meta items; never a typed glyph. */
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

export function ToneGlyph({
  tone,
  className,
}: {
  tone: Tone
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 [&_svg]:size-4",
        TONE_GLYPH[tone],
        className
      )}
    >
      {TONE_ICONS[tone]}
    </span>
  )
}

/** A variance share in its hue; an adverse one leads with the alert glyph,
 *  so the state never rests on colour alone. */
export function VarianceText({
  pct,
  tone,
  className,
}: {
  pct: number | null
  tone: Tone
  className?: string
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1 tabular-nums",
        TONE_TEXT[tone],
        className
      )}
    >
      {tone === "unfav" && (
        <ToneGlyph tone="unfav" className="[&_svg]:size-3" />
      )}
      <span className={CAP_BOX}>{formatPct(pct)}</span>
      <span className="sr-only">, {TONE_LABEL[tone]}</span>
    </span>
  )
}

/** The flag in a month cell's corner: one notch, red when adverse and green
 *  when favourable, nothing in line. */
export function CornerFlag({
  tone,
  inline = false,
}: {
  tone: Tone
  /** In a legend: the same mark in the text flow, not pinned to a corner. */
  inline?: boolean
}) {
  if (tone === "within") return null
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-0 shrink-0 border-s-[7px] border-t-[7px] border-s-transparent",
        tone === "unfav" ? "border-t-destructive" : "border-t-success",
        !inline && "absolute end-0 top-0"
      )}
    />
  )
}

// ── Owner ──

// With a photo coming, the initial waits: Base UI otherwise renders it on the
// server and swaps in the photo once it loads, so each load flashed initials
// first. An owner with no photo shows theirs at once.
const FALLBACK_DELAY = 600

export function OwnerAvatar({
  ownerId,
  size = "xs",
}: {
  ownerId: string
  size?: "xs" | "sm"
}) {
  const owner = OWNER_BY_ID.get(ownerId)
  if (!owner) return null
  return (
    // The avatar's small size sets its initials at 12px; its 24px box is
    // restated under the same variant, which outranks a plain size.
    <Avatar
      size="sm"
      className={cn(
        "shrink-0",
        size === "xs"
          ? "size-4 data-[size=sm]:size-4"
          : "size-5 data-[size=sm]:size-5"
      )}
    >
      {owner.avatar ? <AvatarImage src={owner.avatar} alt="" /> : null}
      <AvatarFallback delay={owner.avatar ? FALLBACK_DELAY : undefined}>
        {size === "xs" ? owner.initials[0] : owner.initials}
      </AvatarFallback>
    </Avatar>
  )
}

/** Avatar and name; a short face drops to the first name. */
export function OwnerFace({
  ownerId,
  short = false,
  size = "xs",
}: {
  ownerId: string
  short?: boolean
  size?: "xs" | "sm"
}) {
  const owner = OWNER_BY_ID.get(ownerId)
  if (!owner) return <span className="text-muted-foreground">Unassigned</span>
  return (
    <span className="flex min-w-0 items-center gap-1.5" title={owner.name}>
      <OwnerAvatar ownerId={ownerId} size={size} />
      <span className={cn(CAP_TRUNCATE, "min-w-0")}>
        {short ? owner.name.split(" ")[0] : owner.name}
      </span>
    </span>
  )
}

// ── Section ──

/** The section's isometric mark beside its name. */
export function SectionFace({
  section,
  surface,
}: {
  section: SectionId
  /** The fill the mark sits on, when it is not the grid. */
  surface?: string
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <IsoMark
        section={section}
        surface={surface}
        className="size-5 text-muted-foreground"
      />
      <span className={cn(CAP_TRUNCATE, "min-w-0")}>
        {SECTION_BY_ID.get(section)?.label}
      </span>
    </span>
  )
}

// ── Confidence ──

const CONFIDENCE_FILL: Record<Confidence, string> = {
  high: "bg-success",
  medium: "bg-warning",
  low: "bg-destructive",
}

const CONFIDENCE_TEXT: Record<Confidence, string> = {
  high: "text-success-foreground",
  medium: "text-warning-foreground",
  low: "text-destructive",
}

const CONFIDENCE_RANK: Record<Confidence, number> = {
  low: 1,
  medium: 2,
  high: 3,
}

/** Forecast confidence as bars and a word: a line's recent months with the
 *  open ones in the level's hue, or without months three steps to the level. */
export function ConfidenceFace({
  level,
  months,
}: {
  level: Confidence
  months?: { value: number; open: boolean }[]
}) {
  const peak = months
    ? Math.max(...months.map((month) => Math.abs(month.value)), 1)
    : 0
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span
        aria-hidden="true"
        className="flex h-3.5 shrink-0 items-end gap-0.5"
      >
        {months
          ? months.map((month, index) => (
              <span
                key={index}
                className={cn(
                  "w-0.5 rounded-full",
                  month.open ? CONFIDENCE_FILL[level] : "bg-muted-foreground/30"
                )}
                style={{
                  height: `${Math.max((Math.abs(month.value) / peak) * 100, 12)}%`,
                }}
              />
            ))
          : [1, 2, 3].map((step) => (
              <span
                key={step}
                className={cn(
                  "w-1 rounded-full",
                  step <= CONFIDENCE_RANK[level]
                    ? CONFIDENCE_FILL[level]
                    : "bg-muted-foreground/25"
                )}
                style={{ height: `${step * 33.3}%` }}
              />
            ))}
      </span>
      <span
        className={cn(
          CAP_BOX,
          "text-xs font-medium whitespace-nowrap",
          CONFIDENCE_TEXT[level]
        )}
      >
        {CONFIDENCE_LABEL[level]}
      </span>
    </span>
  )
}

// ── Bullet and gauge ──

/** The outlook as a share of its base on the house mini-bar, in its tone. */
export function ShareBar({
  value,
  base,
  tone,
}: {
  value: number
  base: number
  tone: Tone
}) {
  const share =
    base === 0 ? 0 : Math.min(100, (Math.abs(value) / Math.abs(base)) * 100)
  return (
    <Progress
      value={share}
      aria-hidden="true"
      className={cn(
        "gap-0 **:data-[slot=progress-track]:h-1.5",
        tone === "unfav"
          ? "**:data-[slot=progress-indicator]:bg-destructive"
          : tone === "fav"
            ? "**:data-[slot=progress-indicator]:bg-success"
            : "**:data-[slot=progress-indicator]:bg-foreground/55"
      )}
    />
  )
}

/** The gauge's reach either side of the base, in percent. */
const GAUGE_RANGE = 15

/** Where a variance lands on a notched scale: adverse, in line, favourable,
 *  each segment shading toward its extreme, the reading marked above. */
export function VarianceGauge({
  pct,
  tolerance,
  better,
}: {
  pct: number | null
  tolerance: number
  better: Better
}) {
  const span = GAUGE_RANGE * 2
  const tol = Math.min(tolerance, GAUGE_RANGE - 1)
  const share = (value: number) => ((value + GAUGE_RANGE) / span) * 100
  const sideways = (GAUGE_RANGE - tol) / span
  const low = better === "up" ? "unfav" : "fav"
  const high = better === "up" ? "fav" : "unfav"
  const ramp = (tone: Tone, toward: "start" | "end") =>
    tone === "unfav"
      ? toward === "start"
        ? "bg-linear-to-r from-destructive to-destructive/35"
        : "bg-linear-to-r from-destructive/35 to-destructive"
      : toward === "start"
        ? "bg-linear-to-r from-success to-success/35"
        : "bg-linear-to-r from-success/35 to-success"
  const marker =
    pct === null
      ? null
      : share(Math.min(GAUGE_RANGE, Math.max(-GAUGE_RANGE, pct)))
  const ticks = [-GAUGE_RANGE, -tol, tol, GAUGE_RANGE]
  return (
    <span aria-hidden="true" className="flex w-full flex-col gap-1">
      <span className="relative block h-4">
        <span className="absolute inset-x-0 bottom-0 flex h-2 gap-0.5">
          <span
            className={cn("h-full rounded-full", ramp(low, "start"))}
            style={{ width: `${sideways * 100}%` }}
          />
          <span className="h-full flex-1 rounded-full bg-muted-foreground/25" />
          <span
            className={cn("h-full rounded-full", ramp(high, "end"))}
            style={{ width: `${sideways * 100}%` }}
          />
        </span>
        {marker !== null && (
          <span
            className="absolute inset-y-0 flex w-2 -translate-x-1/2 flex-col items-center rtl:translate-x-1/2"
            style={{ insetInlineStart: `${marker}%` }}
          >
            <span className="size-0 border-x-4 border-t-[5px] border-x-transparent border-t-foreground" />
            <span className="w-px flex-1 bg-foreground" />
          </span>
        )}
      </span>
      <span className="relative block h-3 text-xs text-muted-foreground tabular-nums">
        {ticks.map((tick, index) => (
          <span
            key={tick}
            className={cn(
              "absolute top-0 leading-3",
              index === 0
                ? "start-0"
                : index === ticks.length - 1
                  ? "end-0"
                  : "-translate-x-1/2 rtl:translate-x-1/2"
            )}
            style={
              index === 0 || index === ticks.length - 1
                ? undefined
                : { insetInlineStart: `${share(tick)}%` }
            }
          >
            {tick > 0 ? `+${tick}%` : `${tick}%`}
          </span>
        ))}
      </span>
    </span>
  )
}

// ── Tooltip readout: monochrome on the inverted popup ──

export function TipHead({ title, meta }: { title: string; meta: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="flex h-4 min-w-0 items-center">
        <span className={cn(CAP_TRUNCATE, "min-w-0 font-medium")}>{title}</span>
      </span>
      <span className="flex h-4 items-center text-background/70">
        <span className={CAP_BOX}>{meta}</span>
      </span>
    </span>
  )
}

/** The readout's figures on a faint plate that closes the tooltip: 8px off
 *  its edges, its text 8px further in, so it lines up with the title. */
export function TipFacts({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    // A faint dashed rule between rows keeps each label on its value.
    <dl className="-mx-2 -mb-2 flex flex-col divide-y divide-dashed divide-background/15 rounded-[calc(var(--radius)*0.3)] bg-background/10 px-2 py-0.5 text-xs">
      {rows.map(([term, value], index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-6 py-1.5"
        >
          <dt className="flex items-center gap-1.5 text-background/70">
            {term}
          </dt>
          <dd className="text-end font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A legend swatch for a readout or the chart's key. */
export function Swatch({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("h-2.5 w-1.5 shrink-0 rounded-full", className)}
    />
  )
}
