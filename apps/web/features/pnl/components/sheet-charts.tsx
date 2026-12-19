import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"

import { Item, ItemContent, ItemTitle } from "@/components/ui/item"

import { isForecastMonth, MONTHS } from "./data"
import { formatK, formatPct } from "./format"
import { UI_ICONS } from "./icons"
import type { AnyFigures } from "./model"
import { CAP_BOX, TONE_LABEL, TONE_TEXT } from "./value-faces"

/** Each month as a tile with its figure and its check: a tick in line or
 *  favourable, a cross when adverse, a dashed ring while still open. */
export function MonthTiles({ figures }: { figures: AnyFigures }) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {figures.values.map((value, month) => {
        const tone = figures.monthTones[month] ?? "within"
        const open = isForecastMonth(month)
        return (
          <li key={month}>
            <Item
              variant="outline"
              size="xs"
              className="h-full flex-nowrap items-start"
            >
              {/* The installed item sets an xs item's gap under its size
                  variant, which outranks a plain gap, so it is restated. */}
              <ItemContent className="min-w-0 gap-1.5 group-data-[size=xs]/item:gap-1.5">
                <ItemTitle className="flex h-6 w-full items-center justify-between gap-1 text-xs font-normal text-muted-foreground">
                  <span className={CAP_BOX}>{MONTHS[month]}</span>
                  <IconTile
                    aria-hidden="true"
                    variant={open ? "outline" : "soft"}
                    size="xs"
                    radius="full"
                    className={
                      open
                        ? "text-muted-foreground"
                        : tone === "unfav"
                          ? "text-destructive"
                          : "text-success"
                    }
                  >
                    {open
                      ? UI_ICONS.pending
                      : tone === "unfav"
                        ? UI_ICONS.close
                        : UI_ICONS.check}
                  </IconTile>
                </ItemTitle>
                <span className="text-sm font-semibold tabular-nums">
                  {formatK(value)}
                </span>
                <span
                  className={cn(
                    "text-xs tabular-nums",
                    open ? "text-muted-foreground" : TONE_TEXT[tone]
                  )}
                >
                  {open
                    ? "Forecast"
                    : formatPct(figures.monthPct[month] ?? null)}
                  <span className="sr-only">
                    , {open ? "open" : TONE_LABEL[tone]}
                  </span>
                </span>
              </ItemContent>
            </Item>
          </li>
        )
      })}
    </ul>
  )
}
