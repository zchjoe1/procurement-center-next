import { type ReactNode } from "react"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"

import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"

import { INVENTORY_TILES_STUB, type InventoryTilesStub } from "./kpi-stub"
import { KPI_ICONS, UI_ICONS } from "./icons"
import { CAP_BOX } from "./value-faces"

/** Weeks each spend chart shows. */
const WEEKS = 10

/** Four across once the budget's frame has 1072px inside its border, a
 *  swipe row below it. The block switches at a 1100px window, where its
 *  frame is 1034px wide; inside the app shell the sidebar takes part of the
 *  window, so the tiles read the frame (@container/budget on the Frame in
 *  project-budget.tsx). 1072, not the block's 1034: at the Dashboard's 24px
 *  a figure is 110px, and only from 1072 does a tile's text column hold it
 *  clear of the sparkline (2026-11-17, standard type). */
// shrink-0: as a swipe row the tiles scroll sideways, and a scroll container
// has no minimum height, so a capped frame would squeeze them first.
const TILES =
  "no-scrollbar flex shrink-0 snap-x snap-mandatory gap-3 overflow-x-auto px-(--frame-panel-header-px) pt-1 pb-3 @min-[1072px]/budget:grid @min-[1072px]/budget:grid-cols-4 @min-[1072px]/budget:overflow-visible"

const CARD =
  "flex w-72 shrink-0 snap-start flex-col gap-3 rounded-(--frame-panel-radius) border p-3 @min-[1072px]/budget:w-auto"

type Tone = "violet" | "emerald" | "blue" | "red"

/** Each card's tint; the glyph and its tile, the chart and the meter share
 *  it. The tile is IconTile's soft variant, which draws its ring, border and
 *  fill from the ink's text color, so it needs no classes of its own. */
const TONES: Record<
  Tone,
  { card: string; ink: string; bar: string; meter: string }
> = {
  violet: {
    card: "border-violet-500/20 bg-violet-500/5",
    ink: "text-violet-600 dark:text-violet-400",
    bar: "bg-violet-500",
    meter:
      "**:data-[slot=progress-track]:bg-violet-500/15 **:data-[slot=progress-indicator]:bg-violet-500",
  },
  emerald: {
    card: "border-emerald-500/20 bg-emerald-500/5",
    ink: "text-emerald-600 dark:text-emerald-400",
    bar: "bg-emerald-500",
    meter:
      "**:data-[slot=progress-track]:bg-emerald-500/15 **:data-[slot=progress-indicator]:bg-emerald-500",
  },
  blue: {
    card: "border-blue-500/20 bg-blue-500/5",
    ink: "text-blue-600 dark:text-blue-400",
    bar: "bg-blue-500",
    meter:
      "**:data-[slot=progress-track]:bg-blue-500/15 **:data-[slot=progress-indicator]:bg-blue-500",
  },
  red: {
    card: "border-red-500/20 bg-red-500/5",
    ink: "text-red-600 dark:text-red-400",
    bar: "bg-red-500",
    meter:
      "**:data-[slot=progress-track]:bg-red-500/15 **:data-[slot=progress-indicator]:bg-red-500",
  },
}

/** Bars scaled to the tallest, the one that matters in full ink. */
function Bars({
  values,
  strong,
  tone,
}: {
  values: number[]
  /** Index of the bar drawn in full ink. -1 = no real bar to highlight. */
  strong: number
  tone: Tone
}) {
  const top = Math.max(1, ...values)
  // 没有真数据的槽位（整卡全空，或真序列后面补位的 0）保留柱形但压到极淡，
  // 高度仍走 Math.max(12,...) 的底线——一眼看得出是「没有数据」而不是没画。
  // 真柱仍走原 opacity-30/100 分支。
  return (
    // Its final width from the first paint, its bars' and their gaps': on a
    // slow device the bars arrived one by one, the box grew from 4px to 58
    // and stepped left as far (20x CPU, 2026-11-17).
    <span
      aria-hidden="true"
      className="flex h-8 shrink-0 items-end gap-0.5"
      style={{
        width: `calc(${values.length} * 0.25rem + ${Math.max(0, values.length - 1)} * 0.125rem)`,
      }}
    >
      {values.map((value, index) => (
        <span
          key={index}
          className={cn(
            "w-1 rounded-full",
            TONES[tone].bar,
            value === 0
              ? "opacity-15"
              : index === strong
                ? "opacity-100"
                : "opacity-30"
          )}
          style={{ height: `${Math.max(12, (value / top) * 100)}%` }}
        />
      ))}
    </span>
  )
}

function Card({
  tone,
  icon,
  label,
  value,
  delta,
  chart,
  meter,
  caption,
}: {
  tone: Tone
  icon: ReactNode
  label: string
  value: string
  /** The line under the figure: a glyph, a tinted lead and plain words. */
  delta: { icon: ReactNode; lead: string; rest: string; ink: string }
  chart: ReactNode
  meter: number
  /** The line under the meter: a tinted lead and plain words. */
  caption: { lead: string; rest: string }
}) {
  const ink = TONES[tone].ink
  return (
    <article
      aria-label={`${label}: ${value}, ${[delta.lead, delta.rest].filter(Boolean).join(" ")}, ${caption.lead} ${caption.rest}`}
      className={cn(CARD, TONES[tone].card)}
    >
      {/* The tile, the label's cap line and the chart share one top edge. */}
      <div className="flex items-start gap-3">
        {/* Soft, retinted by the card's ink alone (ReUI c-icon-tile-15). */}
        <IconTile variant="soft" size="sm" aria-hidden="true" className={ink}>
          {icon}
        </IconTile>
        <div aria-hidden="true" className="flex min-w-0 flex-1 flex-col gap-2">
          <span className={cn("text-sm font-medium", CAP_BOX)}>{label}</span>
          {/* 24px, the Dashboard's and every page's KPI figure; the block
              had 16px (2026-11-17, standard type). */}
          <span
            className={cn(
              "text-2xl font-semibold tracking-tight tabular-nums",
              CAP_BOX
            )}
          >
            {value}
          </span>
          <span className="flex min-w-0 items-center gap-1 text-xs [&_svg]:size-3.5">
            {delta.lead ? (
              <>
                <span className={cn("flex shrink-0", delta.ink)}>
                  {delta.icon}
                </span>
                <span
                  className={cn(
                    "font-medium whitespace-nowrap tabular-nums",
                    delta.ink,
                    CAP_BOX
                  )}
                >
                  {delta.lead}
                </span>
              </>
            ) : null}
            {/* 中文副行不套 CAP_BOX：它按英文 cap height 裁行盒，全高汉字
                会被削顶/削底；truncate 保留，横向省略照旧。 */}
            <span className="truncate text-muted-foreground">{delta.rest}</span>
          </span>
        </div>
        {chart}
      </div>
      <Progress
        aria-hidden="true"
        value={Math.round(Math.min(1, meter) * 100)}
        className={cn("**:data-[slot=progress-track]:h-1.5", TONES[tone].meter)}
      />
      <span
        aria-hidden="true"
        className={cn("text-xs text-muted-foreground tabular-nums", CAP_BOX)}
      >
        <span className={cn("font-medium", ink)}>{caption.lead}</span>{" "}
        {caption.rest}
      </span>
    </article>
  )
}

/**
 * 库存四卡：版型、色调、图标、图形全部保持 ReUI 原版，只把数字与文案
 * 换成库存业务口径。2026-11-28 起喂假数据（kpi-stub），接真数据时
 * 换数据源即可，JSX 不用动。
 */
export function KpiTiles({
  tiles,
  thirdLabel,
}: { tiles?: InventoryTilesStub; thirdLabel?: string } = {}) {
  const { stock, replenish, incoming, shipped } = tiles ?? INVENTORY_TILES_STUB

  return (
    <section aria-label="库存健康度" className={TILES}>
      <Card
        tone="emerald"
        icon={KPI_ICONS.budget}
        label="现存量"
        value={stock.value}
        delta={{
          // 现存量副行是较昨日涨跌：带负号用 down，持平不画箭头。
          icon:
            stock.delta.lead === "持平" || !stock.delta.lead
              ? null
              : stock.delta.lead.startsWith("-")
                ? KPI_ICONS.down
                : KPI_ICONS.up,
          lead: stock.delta.lead,
          rest: stock.delta.rest,
          ink: TONES.emerald.ink,
        }}
        chart={
          <span title={stock.chartTitle}>
            <Bars
              values={stock.bars}
              strong={stock.bars.reduce((last, value, index) => (value > 0 ? index : last), -1)}
              tone="emerald"
            />
          </span>
        }
        meter={stock.meter}
        caption={{
          lead: stock.caption.lead,
          rest: stock.caption.rest,
        }}
      />
      <Card
        tone="red"
        icon={UI_ICONS.warning}
        label="需补货"
        value={replenish.value}
        delta={{
          icon: KPI_ICONS.up,
          lead: replenish.delta.lead,
          rest: replenish.delta.rest,
          ink: TONES.red.ink,
        }}
        chart={
          <span title={replenish.chartTitle}>
            <Bars values={replenish.bars} strong={WEEKS - 1} tone="red" />
          </span>
        }
        meter={replenish.meter}
        caption={{
          lead: replenish.caption.lead,
          rest: replenish.caption.rest,
        }}
      />
      <Card
        tone="blue"
        icon={KPI_ICONS.intake}
        label={thirdLabel ?? "到货待检"}
        value={incoming.value}
        delta={{
          icon: KPI_ICONS.up,
          lead: incoming.delta.lead,
          rest: incoming.delta.rest,
          ink: TONES.blue.ink,
        }}
        chart={
          <span title={incoming.chartTitle}>
            <Bars values={incoming.bars} strong={0} tone="blue" />
          </span>
        }
        meter={incoming.meter}
        caption={{
          lead: incoming.caption.lead,
          rest: incoming.caption.rest,
        }}
      />
      <Card
        tone="violet"
        icon={KPI_ICONS.outbound}
        label="出库数量"
        value={shipped.value}
        delta={{
          icon: KPI_ICONS.up,
          lead: shipped.delta.lead,
          rest: shipped.delta.rest,
          ink: TONES.violet.ink,
        }}
        chart={
          <span title={shipped.chartTitle}>
            <Bars values={shipped.bars} strong={WEEKS - 1} tone="violet" />
          </span>
        }
        meter={shipped.meter}
        caption={{
          lead: shipped.caption.lead,
          rest: shipped.caption.rest,
        }}
      />
    </section>
  )
}

/** The cards' shape while the budget loads, so nothing jumps on arrival. */
export function KpiTilesSkeleton() {
  return (
    <section aria-hidden="true" className={TILES}>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className={cn(CARD, "bg-muted/30")}>
          <div className="flex items-start gap-3">
            <Skeleton className="size-8" />
            {/* Each bar the cap height of the line it stands for: the
                label's 10px, the 24px figure's 18, the delta's 14px row,
                8px apart, so the card is the loaded one's 122px. */}
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-2.5 w-20" />
              <Skeleton className="h-4.5 w-28" />
              <Skeleton className="h-3.5 w-32" />
            </div>
            <Skeleton className="h-8 w-16" />
          </div>
          <Skeleton className="h-1.5 w-full" />
          <Skeleton className="h-2 w-28" />
        </div>
      ))}
    </section>
  )
}
