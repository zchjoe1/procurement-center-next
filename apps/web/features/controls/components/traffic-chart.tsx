import { useState, type KeyboardEvent } from "react"
import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { cn } from "cn"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { type HourBucket } from "./data"
import {
  formatCompact,
  formatCount,
  formatHourMinute,
  formatShare,
} from "./firewall-format"
import { UI_ICONS } from "./icons"

type Mode = "all" | "threats"
type Tone = "blocked" | "challenged" | "allowed" | "empty"

const MODES: { value: Mode; label: string }[] = [
  { value: "all", label: "All" },
  { value: "threats", label: "Flagged" },
]

const ROWS = 14

/** State tokens, never --chart-N: those flip hue between themes. */
const TONE: Record<Tone, string> = {
  blocked: "bg-destructive",
  challenged: "bg-warning",
  allowed: "bg-success/45",
  empty: "bg-muted",
}

const SERIES: { key: Exclude<Tone, "empty">; label: string }[] = [
  { key: "blocked", label: "Blocked" },
  { key: "challenged", label: "Held" },
  { key: "allowed", label: "Allowed" },
]

/** Ticks sit on their hour's column: the first and last hug the edges. */
const AXIS: { label: string; className: string }[] = [
  { label: "24h ago", className: "col-start-1 justify-self-start" },
  { label: "18h", className: "col-start-6 justify-self-center" },
  { label: "12h", className: "col-start-12 justify-self-center" },
  { label: "6h", className: "col-start-18 justify-self-center" },
  { label: "Now", className: "col-start-24 justify-self-end" },
]

const totalOf = (bucket: HourBucket, mode: Mode) =>
  bucket.blocked + bucket.challenged + (mode === "all" ? bucket.allowed : 0)

/** Plain rounding: a series shows only where it is a real share of the
 *  scale, so the incident hours stand out instead of a uniform baseline. */
const segments = (value: number, max: number) =>
  Math.round((value / max) * ROWS)

/** Bottom to top: blocked, challenged, allowed, then empty. */
function stackOf(bucket: HourBucket, mode: Mode, max: number): Tone[] {
  const total = totalOf(bucket, mode)
  const filled = Math.min(ROWS, Math.round((total / max) * ROWS))
  const blocked = Math.min(filled, segments(bucket.blocked, max))
  const challenged =
    mode === "threats"
      ? filled - blocked
      : Math.min(filled - blocked, segments(bucket.challenged, max))
  const allowed = filled - blocked - challenged
  return [
    ...Array<Tone>(blocked).fill("blocked"),
    ...Array<Tone>(challenged).fill("challenged"),
    ...Array<Tone>(allowed).fill("allowed"),
    ...Array<Tone>(ROWS - filled).fill("empty"),
  ]
}

const rangeOf = (bucket: HourBucket) =>
  `${formatHourMinute(bucket.start)} to ${bucket.partial ? "now" : formatHourMinute(bucket.start + 3_600_000)}`

function columnLabel(bucket: HourBucket) {
  const total = bucket.allowed + bucket.challenged + bucket.blocked
  const counts = `${formatCount(total)} actions, ${formatCount(bucket.blocked)} blocked, ${formatCount(bucket.challenged)} held`
  return `${rangeOf(bucket)}: ${counts}${bucket.note ? `. ${bucket.note}` : ""}`
}

function Stat({
  label,
  value,
  detail,
}: {
  label: string
  value: string
  detail: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-2xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
        {value}
      </span>
      <span className="truncate text-xs text-muted-foreground tabular-nums">
        {detail}
      </span>
    </div>
  )
}

/** A badge in the readout's last line, on a phone: 2px into the gap above
 *  and below, so the line stays the key's height. */
const BADGE_LINE = "max-sm:-my-0.5"

export function TrafficFrame({ buckets }: { buckets: HourBucket[] }) {
  const [mode, setMode] = useState<Mode>("all")
  const [hovered, setHovered] = useState<number | null>(null)
  const [pinned, setPinned] = useState<number | null>(null)
  const [focusIndex, setFocusIndex] = useState(buckets.length - 1)

  const active = hovered ?? pinned
  const max = Math.max(...buckets.map((bucket) => totalOf(bucket, mode)))
  const totals = buckets.reduce(
    (sum, bucket) => ({
      allowed: sum.allowed + bucket.allowed,
      challenged: sum.challenged + bucket.challenged,
      blocked: sum.blocked + bucket.blocked,
    }),
    { allowed: 0, challenged: 0, blocked: 0 }
  )
  const scope = active === null ? totals : buckets[active]
  const requests = scope.allowed + scope.challenged + scope.blocked
  const focused = active === null ? null : buckets[active]

  function move(index: number) {
    const next = Math.max(0, Math.min(buckets.length - 1, index))
    setFocusIndex(next)
    document
      .getElementById(`devops-4-hour-${next}`)
      ?.focus({ preventScroll: true })
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    const steps: Record<string, number> = {
      ArrowLeft: focusIndex - 1,
      ArrowRight: focusIndex + 1,
      Home: 0,
      End: buckets.length - 1,
    }
    if (event.key in steps) {
      event.preventDefault()
      move(steps[event.key])
    } else if (event.key === "Escape" && pinned !== null) {
      event.preventDefault()
      setPinned(null)
    }
  }

  return (
    <Frame dense spacing="default" className="h-full w-full">
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-px">
          <FrameTitle>Activity</FrameTitle>
          <FrameDescription className="text-xs">
            Actions per hour, last 24 hours
          </FrameDescription>
        </div>
        {/* The toggle's default size, 28px with 12px text, as the page's
            buttons are (2026-11-16, the developer's request, as on
            Transactions); the block's is sm, 24px with 10px text. */}
        <ToggleGroup
          multiple={false}
          value={[mode]}
          onValueChange={(value: string[]) => {
            const next = MODES.find((item) => item.value === value[0])
            if (next) setMode(next.value)
          }}
          variant="outline"
          spacing={0}
          aria-label="Activity shown"
        >
          {MODES.map((item) => (
            <ToggleGroupItem key={item.value} value={item.value}>
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </FrameHeader>

      <FramePanel className="flex flex-col gap-5">
        {/* Readout: the whole day, or the hour under the pointer or focus. */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <div className="grid min-w-0 grid-cols-3 gap-4 sm:max-w-md sm:flex-1 sm:gap-6">
            <Stat
              label="Actions"
              value={formatCompact(requests)}
              detail={focused ? rangeOf(focused) : "Last 24 hours"}
            />
            <Stat
              label="Blocked"
              value={formatCompact(scope.blocked)}
              detail={`${formatShare(scope.blocked, requests)} of actions`}
            />
            <Stat
              label="Held"
              value={formatCompact(scope.challenged)}
              detail={`${formatShare(scope.challenged, requests)} of actions`}
            />
          </div>
          {/* Below sm the readout is a column, and this line's height is the
              panel's: the key is 16px and a badge 20, so on a phone the plot
              and every frame under it stepped 4px when an hour was touched
              or pinned. There a badge takes the key's 16px in the column
              and draws its own 20 over the gaps either side (BADGE_LINE). */}
          {focused?.note ? (
            <Badge
              variant="destructive-light"
              className={cn("max-w-full", BADGE_LINE)}
            >
              {UI_ICONS.shieldAlert}
              <span className="truncate">{focused.note}</span>
            </Badge>
          ) : pinned !== null ? (
            <Badge variant="outline" className={BADGE_LINE}>
              Pinned, Esc to clear
            </Badge>
          ) : (
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              {SERIES.filter(
                (series) => mode === "all" || series.key !== "allowed"
              ).map((series) => (
                <span key={series.key} className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={cn("h-2 w-3 rounded-full", TONE[series.key])}
                  />
                  {series.label}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div
            role="group"
            aria-label="Actions per hour"
            onKeyDown={handleKeys}
            onPointerLeave={() => setHovered(null)}
            className="grid min-h-40 flex-1 grid-cols-24 gap-1 sm:gap-1.5"
          >
            {buckets.map((bucket, index) => {
              const stack = stackOf(bucket, mode, max)
              const dimmed = active !== null && active !== index
              return (
                <button
                  key={bucket.start}
                  id={`devops-4-hour-${index}`}
                  type="button"
                  tabIndex={index === focusIndex ? 0 : -1}
                  aria-label={columnLabel(bucket)}
                  aria-pressed={pinned === index}
                  onPointerEnter={() => setHovered(index)}
                  onFocus={() => setFocusIndex(index)}
                  onClick={() => setPinned(pinned === index ? null : index)}
                  className={cn(
                    "group/hour flex min-w-0 cursor-pointer flex-col-reverse gap-1 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    "transition-opacity duration-150 motion-reduce:transition-none",
                    dimmed && "opacity-35",
                    bucket.partial && !dimmed && "opacity-70"
                  )}
                >
                  {stack.map((tone, row) =>
                    // An incident hour flags the top of its stack.
                    bucket.note && row === stack.indexOf("empty") ? (
                      <span
                        key={row}
                        aria-hidden="true"
                        className="flex min-h-1.5 w-full flex-1 items-center justify-center"
                      >
                        <span className="size-1.5 rounded-full bg-destructive" />
                      </span>
                    ) : (
                      <span
                        key={row}
                        aria-hidden="true"
                        className={cn(
                          "min-h-1.5 w-full flex-1 rounded-full",
                          TONE[tone]
                        )}
                      />
                    )
                  )}
                </button>
              )
            })}
          </div>

          <div
            aria-hidden="true"
            className="grid grid-cols-24 gap-1 text-xs text-muted-foreground sm:gap-1.5"
          >
            {AXIS.map((tick) => (
              <span
                key={tick.label}
                className={cn("row-start-1 whitespace-nowrap", tick.className)}
              >
                {tick.label}
              </span>
            ))}
          </div>
        </div>
      </FramePanel>
    </Frame>
  )
}
