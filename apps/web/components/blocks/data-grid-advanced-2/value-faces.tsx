/**
 * One face per value. Grid cells, tree rows, the totals row, the KPI band,
 * the detail sheet and the form pickers all render through these, so a status,
 * market, manager, margin or bar reads the same everywhere.
 */
import {
  memo,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"

import {
  COUNTRY_NAME,
  COUNTRY_ORDER,
  COUNTRY_REGION,
  FORMAT_DETAIL,
  MANAGER_BY_ID,
  REGION_LABEL,
  statusBadgeVariant,
  type CountryCode,
  type Region,
  type Store,
  type StoreFormat,
  type StoreStatus,
} from "./data"
import { TREND_ICONS, UI_ICONS } from "./icons"
import {
  attainmentToneOf,
  formatPercent,
  formatSignedPercent,
  formatWholePercent,
  marginToneOf,
  type AttainmentTone,
  type ChangeTone,
  type MarginTone,
} from "./store-metrics"

/** Gains read in the blue accent, losses in destructive red; the sign and
 *  glyph carry direction too, so tone is never the only cue. */
export const DIRECTION_TEXT = {
  up: "text-blue-600 dark:text-blue-400",
  down: "text-destructive",
  flat: "text-muted-foreground",
} as const

/** Bar accents, set once on each surface root (the sheet portals). Gains keep
 *  the blue the heat column climbs in, losses the destructive red. */
export const BAR_TOKENS =
  "[--color-gain:var(--color-blue-500)] [--color-loss:var(--destructive)]"

/** Every bar's tone: status tokens for state, primary for magnitude, muted for
 *  a quiet series, gain and loss for polarity. Raw bars take `fill`. */
export const BAR_TONE = {
  success: {
    fill: "bg-success",
    indicator: "**:data-[slot=progress-indicator]:bg-success",
  },
  warning: {
    fill: "bg-warning",
    indicator: "**:data-[slot=progress-indicator]:bg-warning",
  },
  destructive: {
    fill: "bg-destructive",
    indicator: "**:data-[slot=progress-indicator]:bg-destructive",
  },
  magnitude: {
    fill: "bg-primary",
    indicator: "**:data-[slot=progress-indicator]:bg-primary",
  },
  muted: {
    fill: "bg-muted-foreground/60",
    indicator: "**:data-[slot=progress-indicator]:bg-muted-foreground/60",
  },
  gain: {
    fill: "bg-(--color-gain)",
    indicator: "**:data-[slot=progress-indicator]:bg-(--color-gain)",
  },
  loss: {
    fill: "bg-(--color-loss)",
    indicator: "**:data-[slot=progress-indicator]:bg-(--color-loss)",
  },
} as const

export type BarTone = keyof typeof BAR_TONE

/** A margin's state as a bar tone: the MarginFace pill's warm tones when thin
 *  or negative, success when healthy. */
export const MARGIN_BAR_TONE: Record<MarginTone, BarTone> = {
  healthy: "success",
  thin: "warning",
  loss: "destructive",
  none: "muted",
}

/** Plan attainment: met, within five points, or short of it. */
export const ATTAINMENT_BAR_TONE: Record<AttainmentTone, BarTone> = {
  met: "success",
  near: "warning",
  below: "destructive",
  none: "muted",
}

/** Profit against FY25 by severity: growth, a mild or a deep decline. */
export const CHANGE_BAR_TONE: Record<ChangeTone, BarTone> = {
  growth: "success",
  mild: "warning",
  deep: "destructive",
  flat: "muted",
  none: "muted",
}

/** The change label's text token beside its bar. */
export const CHANGE_TEXT: Record<ChangeTone, string> = {
  growth: "text-foreground",
  mild: "text-warning-foreground",
  deep: "text-destructive",
  flat: "text-muted-foreground",
  none: "text-muted-foreground",
}

// Base styles the track slot inside the root. A pill on every style, and
// muted-foreground/15 keeps it visible on muted bands and hovered rows.
const MINI_BAR =
  "min-w-0 flex-1 gap-0 **:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-track]:rounded-full **:data-[slot=progress-track]:bg-muted-foreground/15 **:data-[slot=progress-indicator]:rounded-full **:data-[slot=progress-indicator]:-translate-x-(--mini-bar-drain) **:data-[slot=progress-indicator]:transition-[translate] **:data-[slot=progress-indicator]:motion-reduce:transition-none"

/** How far the fill slides out: the empty share on a whole pixel, stopping
 *  6px short of the start so any share keeps a full round end. */
function drainOf(share: number) {
  if (share <= 0) return "100%"
  const empty = (Math.max(0, 1 - share) * 100).toFixed(2)
  return `round(min(${empty}%, 100% - 0.375rem), 1px)`
}

/** The block's one mini bar; the fill slides in by translate so both twins
 *  draw alike, and the figure beside it is the reading. */
export function MiniBar({
  share,
  tone,
  className,
}: {
  /** 0 to 1 of the bar's scale; callers divide by the real maximum. */
  share: number
  tone: BarTone
  className?: string
}) {
  return (
    <Progress
      value={100}
      aria-hidden="true"
      style={{ "--mini-bar-drain": drainOf(share) } as CSSProperties}
      className={cn(MINI_BAR, BAR_TONE[tone].indicator, className)}
    />
  )
}

export const StatusFace = memo(function StatusFace({
  status,
}: {
  status: StoreStatus
}) {
  return <Badge variant={statusBadgeVariant[status]}>{status}</Badge>
})

/** Decorative: the name or ISO code always sits beside it. */
export function CountryFlag({ code }: { code: CountryCode }) {
  return (
    <img
      src={`https://flagcdn.com/${code.toLowerCase()}.svg`}
      alt=""
      width={16}
      height={16}
      loading="lazy"
      decoding="async"
      // A hairline edge, so white flags still read as a disc on a white card.
      className="ring-border size-4 shrink-0 rounded-full object-cover ring-1"
    />
  )
}

export function CountryFace({
  code,
  named = true,
}: {
  code: CountryCode
  named?: boolean
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <CountryFlag code={code} />
      {named ? (
        <span className="truncate">{COUNTRY_NAME[code]}</span>
      ) : (
        <>
          <span aria-hidden="true" className="font-mono text-xs">
            {code}
          </span>
          <span className="sr-only">{COUNTRY_NAME[code]}</span>
        </>
      )}
    </span>
  )
}

/** The chevron between two places of a path; screen readers hear a comma. */
function PathStep() {
  return (
    <>
      <span
        aria-hidden="true"
        className="text-muted-foreground/70 flex shrink-0 rtl:rotate-180 [&_svg]:size-3"
      >
        {UI_ICONS.expand}
      </span>
      <span className="sr-only">,</span>
    </>
  )
}

/** A store's place from its market down, as the tree nests it. */
export function GeoPathFace({
  place,
}: {
  place: Pick<Store, "market" | "subregion" | "state">
}) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5">
      <CountryFace code={place.market} />
      <PathStep />
      <span className="truncate">{place.subregion}</span>
      <PathStep />
      <span className="truncate">{place.state}</span>
    </span>
  )
}

/** A region's markets as a row of flags; a label always names the region. */
export function RegionFlags({ region }: { region: Region }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 gap-0.5">
      {COUNTRY_ORDER.filter((code) => COUNTRY_REGION[code] === region).map(
        (code) => (
          <CountryFlag key={code} code={code} />
        )
      )}
    </span>
  )
}

export function RegionFace({ region }: { region: Region }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <RegionFlags region={region} />
      <span className="truncate">{REGION_LABEL[region]}</span>
    </span>
  )
}

/** The format's glyph from the form's cards, beside its name. */
export function FormatFace({ format }: { format: StoreFormat }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="text-muted-foreground flex shrink-0 [&_svg]:size-4">
        {FORMAT_DETAIL[format].icon}
      </span>
      <span className="truncate">{format}</span>
    </span>
  )
}

/** The small stock avatar sits at text height beside text-sm. */
function ManagerAvatar({ managerId }: { managerId: string }) {
  const manager = MANAGER_BY_ID.get(managerId)
  if (!manager) return null
  return (
    <Avatar size="sm" className="shrink-0">
      {manager.avatar ? <AvatarImage src={manager.avatar} alt="" /> : null}
      <AvatarFallback>{manager.initials}</AvatarFallback>
    </Avatar>
  )
}

export function ManagerFace({ managerId }: { managerId: string }) {
  const manager = MANAGER_BY_ID.get(managerId)
  if (!manager) return <span className="text-muted-foreground">Unassigned</span>

  return (
    <span className="flex min-w-0 items-center gap-2">
      <ManagerAvatar managerId={managerId} />
      <span className="truncate">{manager.name}</span>
    </span>
  )
}

/** Rank as a round chip; the label spells out what it ranks. */
export function RankChip({
  rank,
  of,
  by,
}: {
  rank: number
  of: number
  by: string
}) {
  return (
    <Badge
      variant="outline"
      radius="full"
      className="min-w-7 justify-center tabular-nums"
    >
      <span aria-hidden="true">{rank}</span>
      <span className="sr-only">
        Ranked {rank} of {of} by {by}
      </span>
    </Badge>
  )
}

/** Direction glyph plus signed percent; "New" when there is no FY25 base. */
export function TrendFace({
  change,
  className,
}: {
  change: number | null
  className?: string
}) {
  if (change === null) {
    return (
      <span className={cn("text-muted-foreground text-xs", className)}>
        New
      </span>
    )
  }
  const direction = change > 0 ? "up" : change < 0 ? "down" : "flat"
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 tabular-nums",
        DIRECTION_TEXT[direction],
        className
      )}
    >
      {direction === "up" ? TREND_ICONS.up : null}
      {direction === "down" ? TREND_ICONS.down : null}
      {formatSignedPercent(change)}
    </span>
  )
}

/** "104% of plan", the percent in destructive when short of it; "No plan". */
export function AttainmentCaption({
  attainment,
  className,
}: {
  attainment: number | null
  className?: string
}) {
  const below = attainmentToneOf(attainment) === "below"
  return (
    <span
      className={cn(
        "text-muted-foreground text-xs whitespace-nowrap tabular-nums",
        className
      )}
    >
      {attainment === null ? (
        "No plan"
      ) : (
        <>
          <span className={cn(below && "text-destructive")}>
            {formatWholePercent(attainment)}
          </span>{" "}
          of plan
        </>
      )}
    </span>
  )
}

const MARGIN_VARIANT: Record<
  Exclude<MarginTone, "none">,
  ComponentProps<typeof Badge>["variant"]
> = {
  healthy: "outline",
  thin: "warning-light",
  loss: "destructive-light",
}

/** Operating margin as a pill: outline when healthy, warm when thin or negative. */
export function MarginFace({ margin }: { margin: number | null }) {
  const tone = marginToneOf(margin)
  if (margin === null || tone === "none") {
    return <span className="text-muted-foreground text-xs">No sales</span>
  }
  return (
    <Badge variant={MARGIN_VARIANT[tone]} className="tabular-nums">
      {formatPercent(margin)}
    </Badge>
  )
}

/** A small dot between rendered segments, never a typed glyph. */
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

/** A store as its grid row reads; the grid passes a button as the name and
 *  the form preview passes text, so both draw one face. */
export function StoreRowFace({
  name,
  status,
  market,
  format,
}: {
  name: ReactNode
  status: StoreStatus
  market: CountryCode
  format: StoreFormat
}) {
  return (
    <span className="flex min-w-0 flex-col">
      {/* A fixed line height, so a status badge never grows the row. */}
      <span className="flex h-5 min-w-0 items-center gap-1.5">
        {name}
        {status === "Trading" ? null : (
          <span className="shrink-0">
            <StatusFace status={status} />
          </span>
        )}
      </span>
      <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs leading-4">
        <span className="shrink-0">
          <CountryFace code={market} named={false} />
        </span>
        <DotSeparator />
        <span className="truncate">{format}</span>
      </span>
    </span>
  )
}