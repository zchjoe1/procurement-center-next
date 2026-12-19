import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"

import {
  compareMeta,
  rangeOf,
  SERIES_ORDER,
  type CompareKey,
  type Mode,
  type RangeKey,
  type SeriesKey,
} from "./data"
import { CAP_BOX, chartConfig, SeriesMark } from "./value-faces"

/** The plot's own toolbar: a legend whose keys switch their series, and
 *  whether each bucket reads on its own or as a running total. */
export function PlotToolbar({
  range,
  compare,
  shown,
  onShownChange,
  mode,
  onModeChange,
}: {
  range: RangeKey
  compare: CompareKey
  shown: SeriesKey[]
  onShownChange: (next: SeriesKey[]) => void
  mode: Mode
  onModeChange: (next: Mode) => void
}) {
  const netShown = shown.includes("net")
  const modes: { key: Mode; label: string }[] = [
    {
      key: "period",
      label: rangeOf(range).unit === "month" ? "Monthly" : "Daily",
    },
    { key: "cumulative", label: "Cumulative" },
  ]

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      {/* The header's size, so every control on the card shares one height
          and one type size. */}
      <ToggleGroup
        multiple
        variant="outline"
        spacing={1}
        value={shown}
        onValueChange={(next: string[]) =>
          onShownChange(SERIES_ORDER.filter((key) => next.includes(key)))
        }
        aria-label="Series in the chart"
        className="flex-wrap"
      >
        {SERIES_ORDER.map((series) => {
          // The baseline is net revenue's, so it waits for net to be on.
          const unavailable = series === "compare" && !netShown
          return (
            <ToggleGroupItem
              key={series}
              value={series}
              disabled={unavailable}
              className="text-muted-foreground data-pressed:text-foreground gap-1.5"
            >
              <SeriesMark
                series={series}
                off={!shown.includes(series) || unavailable}
              />
              <span className={CAP_BOX}>
                {series === "compare"
                  ? compareMeta(compare).label
                  : chartConfig[series].label}
              </span>
            </ToggleGroupItem>
          )
        })}
      </ToggleGroup>
      <ToggleGroup
        multiple={false}
        variant="outline"
        spacing={0}
        value={[mode]}
        onValueChange={(value: string[]) => {
          const next = modes.find((item) => item.key === value[0])
          if (next) onModeChange(next.key)
        }}
        aria-label="Values"
      >
        {modes.map((item) => (
          <ToggleGroupItem
            key={item.key}
            value={item.key}
            className="text-muted-foreground data-pressed:text-foreground"
          >
            <span className={CAP_BOX}>{item.label}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}