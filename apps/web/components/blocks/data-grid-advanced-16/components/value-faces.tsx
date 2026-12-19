import { useId, type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"

import {
  COUNTRY_NAME,
  COUNTRY_ORDER,
  COUNTRY_REGION,
  KPI_BY_ID,
  MANAGER_BY_ID,
  REGION_LABEL,
  type CountryCode,
  type KpiId,
  type Region,
  type StoreStatus,
} from "./data"
import { TREND_SWATCH } from "./dot-trend"
import type { Move, PaceBand, ReturnLevel } from "./model"

/** An unused cell: dense 45 degree hairlines, 1px on 1px off, at half the
 *  grid line's tone. */
export const HATCH =
  "bg-[repeating-linear-gradient(45deg,color-mix(in_oklab,var(--border)_50%,transparent)_0_1px,transparent_1px_2px)]"

/** Trims a label to its cap height, so it centres beside a glyph. */
export const CAP_BOX = "[text-box:trim-both_cap_alphabetic]"

/** CAP_BOX that still ellipsizes, clipping only sideways. */
export const CAP_TRUNCATE = `${CAP_BOX} overflow-x-clip text-ellipsis whitespace-nowrap`

/** Data marks slide to a new value; reduced motion snaps. */
const MOVE_MOTION =
  "transition-transform duration-[400ms] ease-out motion-reduce:transition-none"

/** The dot between meta items; never a typed glyph. */
export function DotSeparator({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-muted-foreground/40 size-1 shrink-0 rounded-full",
        className
      )}
    />
  )
}

/** A KPI's hue as a small disc beside its name. */
export function KpiSwatch({ id }: { id: KpiId }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-2 shrink-0 rounded-full", TREND_SWATCH[id])}
    />
  )
}

// ── Places and people ──

/** Decorative: the name or ISO code always sits beside it. */
export function CountryFlag({
  code,
  small = false,
}: {
  code: CountryCode
  /** 14px, beside 13px text. */
  small?: boolean
}) {
  const size = small ? 14 : 16
  return (
    <img
      src={`https://flagcdn.com/${code.toLowerCase()}.svg`}
      alt=""
      width={size}
      height={size}
      decoding="async"
      // A hairline edge, so white flags still read as a disc on a white panel.
      className={cn(
        "ring-border shrink-0 rounded-full object-cover ring-1",
        small ? "size-3.5" : "size-4"
      )}
    />
  )
}

export function CountryFace({ code }: { code: CountryCode }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <CountryFlag code={code} />
      <span className={cn(CAP_TRUNCATE, "min-w-0")}>{COUNTRY_NAME[code]}</span>
    </span>
  )
}

/** A region's markets as a short row of flags beside its name. */
export function RegionFace({ region }: { region: Region }) {
  const codes = COUNTRY_ORDER.filter((code) => COUNTRY_REGION[code] === region)
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span aria-hidden="true" className="flex shrink-0 -space-x-1">
        {codes.slice(0, 3).map((code) => (
          <CountryFlag key={code} code={code} />
        ))}
      </span>
      <span className={cn(CAP_TRUNCATE, "min-w-0")}>
        {REGION_LABEL[region]}
      </span>
    </span>
  )
}

export function ManagerAvatar({ managerId }: { managerId: string }) {
  const manager = MANAGER_BY_ID.get(managerId)
  if (!manager) return null
  return (
    <Avatar className="size-4 shrink-0">
      {manager.avatar ? <AvatarImage src={manager.avatar} alt="" /> : null}
      <AvatarFallback className="text-[8px]">{manager.initials}</AvatarFallback>
    </Avatar>
  )
}

export function ManagerFace({ managerId }: { managerId: string }) {
  const manager = MANAGER_BY_ID.get(managerId)
  if (!manager) return <span className="text-muted-foreground">Unassigned</span>
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <ManagerAvatar managerId={managerId} />
      <span className={cn(CAP_TRUNCATE, "min-w-0")}>{manager.name}</span>
    </span>
  )
}

const STATUS_VARIANT = {
  Trading: "success-light",
  Refit: "warning-light",
  "Pre-opening": "info-light",
} as const satisfies Record<StoreStatus, string>

export function StatusFace({ status }: { status: StoreStatus }) {
  return <Badge variant={STATUS_VARIANT[status]}>{status}</Badge>
}

// ── Tooltip readout: monochrome on the inverted popup ──

/** Dark mode keeps the popup a dark slab with light ink, as in light mode,
 *  by swapping the two inks it reads, on the popup only. */
export const TIP_DARK =
  "dark:[--foreground:oklch(0.269_0_0)] dark:[--color-foreground:oklch(0.269_0_0)] dark:[--background:oklch(0.985_0_0)] dark:[--color-background:oklch(0.985_0_0)] dark:ring-1 dark:ring-white/10"

export function TipHead({ title, meta }: { title: string; meta: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="flex h-4 min-w-0 items-center">
        <span className={cn(CAP_TRUNCATE, "min-w-0 font-medium")}>{title}</span>
      </span>
      <span className="text-background/70 flex h-4 items-center">
        <span className={CAP_BOX}>{meta}</span>
      </span>
    </span>
  )
}

export function TipFacts({
  rows,
  active = null,
}: {
  rows: [string, ReactNode][]
  /** The row the pointer is over: full ink, the rest a step back. */
  active?: number | null
}) {
  return (
    // The plate reaches to 8px off the popup's edges and insets 8px, so its
    // text keeps the title's 16px line; dashed rules keep labels on values.
    <dl className="divide-background/15 bg-background/8 dark:bg-background/5 -mx-2 -mb-2 flex flex-col divide-y divide-dashed rounded-(--radius-sm) px-2 py-0.5 text-xs">
      {rows.map(([term, value], index) => {
        const dim = active !== null && index !== active
        return (
          <div
            key={term}
            className="flex items-center justify-between gap-6 py-1.5"
          >
            <dt
              className={cn(
                "transition-colors duration-150",
                index === active
                  ? "text-background"
                  : dim
                    ? "text-background/45"
                    : "text-background/70"
              )}
            >
              {term}
            </dt>
            <dd
              className={cn(
                "text-end tabular-nums transition-colors duration-150",
                dim && "text-background/45"
              )}
            >
              {value}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

// ── Value bar: a grey bar to the column's largest value, the figure on it ──

export function ValueBar({
  share,
  strong = false,
  children,
}: {
  /** 0 to 1 of the column's largest value. */
  share: number
  /** The totals row reads one step deeper. */
  strong?: boolean
  children: ReactNode
}) {
  return (
    <span className="relative flex h-5 w-full items-center">
      <span
        aria-hidden="true"
        style={{ transform: `scaleX(${Math.min(Math.max(share, 0), 1)})` }}
        className={cn(
          "absolute inset-y-0 start-0 w-full ltr:origin-left rtl:origin-right",
          MOVE_MOTION,
          strong
            ? "bg-foreground/[0.16] dark:bg-foreground/[0.22]"
            : "bg-foreground/[0.08] dark:bg-foreground/[0.13]"
        )}
      />
      <span className="relative ps-1.5 tabular-nums">{children}</span>
    </span>
  )
}

// ── Change bar: the figure, then a small diverging bar beside it ──

const MOVE_BAR: Record<Move, string> = {
  up: "bg-sky-500/25 dark:bg-sky-400/25",
  down: "bg-orange-400/35 dark:bg-orange-400/30",
  steady: "bg-foreground/[0.08] dark:bg-foreground/[0.13]",
}

export const MOVE_LABEL: Record<Move, string> = {
  up: "Improving",
  steady: "Steady",
  down: "Slipping",
}

/** Where a change figure ends: clear of the bar and its gap, for a cell that
 *  shows a word instead of a figure. */
export const CHANGE_END = "pe-7.5"

export function ChangeBar({
  id,
  change,
  move,
  scale,
  children,
}: {
  id: KpiId
  change: number
  move: Move
  /** The change that fills one side; the KPI's own scale by default. */
  scale?: number
  children: ReactNode
}) {
  const kpi = KPI_BY_ID.get(id)
  const fill = Math.min(Math.abs(change) / (scale ?? kpi?.scale ?? 1), 1)
  const gain = change >= 0
  return (
    <span className="flex h-5 w-full items-center gap-1.5">
      {/* The figure takes the room left and ends beside a fixed bar. */}
      <span className="flex min-w-0 flex-1 justify-end tabular-nums">
        {children}
      </span>
      {/* Gains grow right of the axis, losses left; the figure never sits on a bar. */}
      <span aria-hidden="true" className="relative h-full w-6 shrink-0">
        <span
          style={{ transform: `scaleX(${fill})` }}
          className={cn(
            "absolute inset-y-0 w-1/2",
            MOVE_MOTION,
            MOVE_BAR[move],
            gain
              ? "start-1/2 ltr:origin-left rtl:origin-right"
              : "end-1/2 ltr:origin-right rtl:origin-left"
          )}
        />
        <span className="bg-foreground/25 absolute inset-y-0 start-1/2 w-px" />
      </span>
    </span>
  )
}

// ── Goal gauge: a ring filled to the pace, like a level in a glass ──

const PACE_TONE: Record<PaceBand, { ring: string; fill: string }> = {
  ahead: {
    ring: "stroke-emerald-600 dark:stroke-emerald-400",
    fill: "fill-emerald-600 dark:fill-emerald-400",
  },
  close: {
    ring: "stroke-amber-500 dark:stroke-amber-400",
    fill: "fill-amber-500 dark:fill-amber-400",
  },
  behind: {
    ring: "stroke-rose-600 dark:stroke-rose-400",
    fill: "fill-rose-600 dark:fill-rose-400",
  },
}

export const PACE_LABEL: Record<PaceBand, string> = {
  ahead: "Ahead of goal",
  close: "Close to goal",
  behind: "Behind goal",
}

/** The glass reads 85% pace as empty and 110% as full, so 100% sits a little
 *  over half and every store's level shows its own shape. */
const GAUGE_FLOOR = 85
const GAUGE_SPAN = 25
/** A sliver always shows, so an empty glass never reads as no data. */
const MIN_LEVEL = 0.08

export function GoalGauge({
  pace,
  band,
  className,
}: {
  pace: number
  band: PaceBand
  className?: string
}) {
  const clip = `dga16-gauge-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const level = Math.min(
    Math.max((pace - GAUGE_FLOOR) / GAUGE_SPAN, MIN_LEVEL),
    1
  )
  const tone = PACE_TONE[band]
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={cn("size-3.5 shrink-0", className)}
    >
      <defs>
        <clipPath id={clip}>
          <circle cx="8" cy="8" r="5" />
        </clipPath>
      </defs>
      <circle
        cx="8"
        cy="8"
        r="7"
        fill="none"
        strokeWidth="1.5"
        className={tone.ring}
      />
      <g clipPath={`url(#${clip})`}>
        <rect
          x="3"
          y="3"
          width="10"
          height="10"
          style={{ transform: `translateY(${(1 - level) * 100}%)` }}
          className={cn("[transform-box:fill-box]", MOVE_MOTION, tone.fill)}
        />
      </g>
    </svg>
  )
}

// ── Return steps: one level per month, ruled between months ──

export const LEVEL_LABEL: Record<ReturnLevel, string> = {
  healthy: "Healthy",
  watch: "Watch",
  high: "High",
}

const LEVEL_STEP: Record<ReturnLevel, string> = {
  healthy: "bg-lime-500 dark:bg-lime-400",
  watch: "bg-amber-400 dark:bg-yellow-300",
  high: "bg-rose-500 dark:bg-rose-400",
}

export const LEVEL_DOT = LEVEL_STEP

/** The plot spans 3% to 12% returned, so a two point move reads. */
const STEP_FLOOR = 0.03
const STEP_CEILING = 0.12

export function ReturnSteps({
  rates,
  levelOf,
  active = null,
  className,
}: {
  rates: (number | null)[]
  levelOf: (rate: number | null) => ReturnLevel | null
  /** The month the pointer is over, washed behind its step. */
  active?: number | null
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex h-5 w-full items-stretch", className)}
    >
      {rates.map((rate, index) => {
        const level = levelOf(rate)
        return (
          <span
            key={index}
            className={cn(
              "border-foreground/15 relative flex-1 border-s last:border-e",
              index === active && "bg-foreground/[0.06]"
            )}
          >
            {rate !== null && level ? (
              <span
                style={{
                  bottom: `calc(${Math.min(Math.max((rate - STEP_FLOOR) / (STEP_CEILING - STEP_FLOOR), 0), 1) * 100}% - 1px)`,
                }}
                className={cn(
                  "absolute inset-x-px h-0.5 rounded-full",
                  LEVEL_STEP[level]
                )}
              />
            ) : null}
          </span>
        )
      })}
    </span>
  )
}