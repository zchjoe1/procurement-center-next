/**
 * Region scorecards: All Regions plus one tile per region, and the grid's
 * region filter. Each tile rolls up the stores the search and column filters
 * keep, so band and rows agree; pressing the active tile shows every region.
 */
import { memo } from "react"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"

import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"

import { REGION_LABEL, REGION_ORDER } from "./data"
import { UI_ICONS } from "./icons"
import {
  formatCompactCurrency,
  formatInteger,
  formatPercent,
  formatSignedPercent,
  formatWholePercent,
  storesLabel,
  type StoreRecord,
} from "./store-metrics"
import { type RegionCard, type RegionFilter } from "./store-query"
import { BAR_TONE, DIRECTION_TEXT, RegionFlags, TrendFace } from "./value-faces"

const FILTERS: RegionFilter[] = ["all", ...REGION_ORDER]

const labelOf = (value: RegionFilter) =>
  value === "all" ? "All Regions" : REGION_LABEL[value]

/** The region's flags, or a globe for every region; the label names it. */
function RegionMark({ value }: { value: RegionFilter }) {
  if (value === "all") {
    return (
      <IconTile variant="outline" size="xs" aria-hidden="true">
        {UI_ICONS.globe}
      </IconTile>
    )
  }
  return <RegionFlags region={value} />
}

type SalesSplit = { profitable: number; losing: number }

function salesSplitOf(stores: StoreRecord[]): SalesSplit {
  const split = { profitable: 0, losing: 0 }
  for (const store of stores) {
    if (store.sales <= 0) continue
    if (store.operatingProfit < 0) split.losing += store.sales
    else split.profitable += store.sales
  }
  return split
}

/** Net sales by result on one track: profitable stores in the gain tone from
 *  the start, loss makers in the loss tone at the end, above their count. */
function ResultSplit({ split }: { split: SalesSplit }) {
  return (
    <span
      aria-hidden="true"
      className="bg-muted-foreground/15 flex h-1.5 w-full gap-0.5 rounded-full"
    >
      {split.profitable > 0 ? (
        <span
          className={cn("min-w-1.5 rounded-full", BAR_TONE.gain.fill)}
          style={{ flex: `${split.profitable} 1 0%` }}
        />
      ) : null}
      {split.losing > 0 ? (
        <span
          className={cn("min-w-1.5 rounded-full", BAR_TONE.loss.fill)}
          style={{ flex: `${split.losing} 1 0%` }}
        />
      ) : null}
    </span>
  )
}

/** Spoken reading of one tile; the tile shows the same facts. */
function readingOf({ value, rollup }: RegionCard, split: SalesSplit) {
  const parts = [
    storesLabel(rollup.count),
    `${formatCompactCurrency(rollup.sales)} net sales`,
  ]
  if (rollup.yoy !== null)
    parts.push(`${formatSignedPercent(rollup.yoy)} year on year`)
  if (rollup.margin !== null)
    parts.push(`${formatPercent(rollup.margin)} margin`)
  const sold = split.profitable + split.losing
  parts.push(
    rollup.lossMaking > 0 && sold > 0
      ? `${formatInteger(rollup.lossMaking)} loss making, ${formatWholePercent(split.losing / sold)} of sales`
      : `${formatInteger(rollup.lossMaking)} loss making`
  )
  return `${labelOf(value)}: ${parts.join(", ")}`
}

export const KpiBand = memo(function KpiBand({
  cards,
  region,
  onRegionChange,
}: {
  cards: RegionCard[]
  region: RegionFilter
  onRegionChange: (region: RegionFilter) => void
}) {
  return (
    // Container queries break the band on the block's own width: a snapping
    // row on phones, two across on tablets, four on desktop.
    <div className="@container/regions border-b px-(--frame-panel-header-px) py-2">
      <ToggleGroup
        multiple={false}
        variant="outline"
        value={[region]}
        onValueChange={(value: string[]) =>
          onRegionChange(FILTERS.find((item) => item === value[0]) ?? "all")
        }
        aria-label="Region"
        className="no-scrollbar max-@md/regions:-m-1 max-@md/regions:p-1 flex w-full snap-x snap-mandatory items-stretch gap-2 overflow-x-auto @md/regions:grid @md/regions:grid-cols-2 @md/regions:overflow-visible @3xl/regions:grid-cols-4"
      >
        {cards.map((card) => {
          const { value, rollup } = card
          const split = salesSplitOf(card.stores)
          return (
            <ToggleGroupItem
              key={value}
              value={value}
              aria-label={readingOf(card, split)}
              className="data-pressed:border-foreground/30 h-auto w-64 min-w-0 snap-start flex-col items-stretch justify-start gap-2 p-3 text-start font-normal whitespace-normal @md/regions:w-auto"
            >
              <span className="flex flex-col gap-1">
                <span className="flex h-6 min-w-0 items-center gap-2">
                  <RegionMark value={value} />
                  <span className="text-foreground truncate text-sm font-medium">
                    {labelOf(value)}
                  </span>
                  <span className="text-muted-foreground ms-auto shrink-0 text-xs tabular-nums">
                    {storesLabel(rollup.count)}
                  </span>
                </span>
                <span className="flex h-6 items-center gap-2">
                  <span
                    className={cn(
                      "text-xl/6 font-semibold tracking-tight tabular-nums",
                      rollup.count === 0
                        ? "text-muted-foreground"
                        : "text-foreground"
                    )}
                  >
                    {formatCompactCurrency(rollup.sales)}
                  </span>
                  {rollup.yoy === null ? null : (
                    <TrendFace change={rollup.yoy} className="text-xs" />
                  )}
                </span>
              </span>
              <span className="flex flex-col gap-1.5">
                <ResultSplit split={split} />
                <span className="text-muted-foreground flex h-4 min-w-0 items-center justify-between gap-2 text-xs">
                  {rollup.count === 0 ? (
                    <span className="truncate">No stores match</span>
                  ) : (
                    <>
                      {rollup.margin === null ? (
                        <span className="truncate">No margin</span>
                      ) : (
                        <span className="truncate">
                          <span
                            className={cn(
                              "tabular-nums",
                              rollup.margin < 0
                                ? DIRECTION_TEXT.down
                                : "text-foreground"
                            )}
                          >
                            {formatPercent(rollup.margin)}
                          </span>{" "}
                          margin
                        </span>
                      )}
                      <span className="shrink-0">
                        {rollup.lossMaking > 0 ? (
                          <>
                            <span className="text-destructive font-medium tabular-nums">
                              {formatInteger(rollup.lossMaking)}
                            </span>{" "}
                            loss-making
                          </>
                        ) : (
                          "All profitable"
                        )}
                      </span>
                    </>
                  )}
                </span>
              </span>
            </ToggleGroupItem>
          )
        })}
      </ToggleGroup>
    </div>
  )
})