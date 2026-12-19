import { COMPARE_LABEL, type CompareBase } from "./data"
import { FLAG_FLOOR } from "./model"
import { CAP_BOX, CornerFlag, INPUT_TONE } from "./value-faces"

/** The strip under the grid: what blue means and what each corner flag says. */
export function GridLegend({
  tolerance,
  compare,
}: {
  tolerance: number
  compare: CompareBase
}) {
  return (
    <div
      // Named so the grid can tell the legend has arrived (TOTALS_AWAIT_LEGEND).
      data-slot="grid-legend"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2.5 text-xs text-muted-foreground"
    >
      <span className={CAP_BOX}>
        <span className={INPUT_TONE}>Blue months</span> are forecast and take
        edits.
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex h-4 items-center gap-1.5">
          <CornerFlag tone="unfav" inline />
          <span className={CAP_BOX}>
            Adverse beyond {tolerance}% and ${FLAG_FLOOR}K
          </span>
        </span>
        <span className="flex h-4 items-center gap-1.5">
          <CornerFlag tone="fav" inline />
          <span className={CAP_BOX}>Favourable</span>
        </span>
        <span className={CAP_BOX}>vs {COMPARE_LABEL[compare]}</span>
      </span>
    </div>
  )
}
