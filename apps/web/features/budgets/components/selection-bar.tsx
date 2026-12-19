import { cn } from "cn"

import { Button } from "@/components/ui/button"

import { formatMoney, plural } from "./format"
import { ICON_ON_PHONE, UI_ICONS } from "./icons"
import { DotSeparator } from "./value-faces"

const BAR =
  "bg-muted/40 flex flex-wrap items-center justify-between gap-2 px-(--frame-panel-header-px) py-(--frame-panel-header-py)"

export function SelectionBar({
  count,
  forecast,
  onExport,
  onDelete,
  onClear,
}: {
  count: number
  /** The picked lines' forecast, summed. */
  forecast: number
  onExport: () => void
  onDelete: (origin: HTMLElement) => void
  onClear: () => void
}) {
  return (
    <div role="region" aria-label="Selected lines" className={BAR}>
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium text-foreground tabular-nums">
          {plural(count, "line")} selected
        </span>
        <DotSeparator />
        <span className="text-muted-foreground tabular-nums">
          {formatMoney(forecast)} forecast
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className={ICON_ON_PHONE}
          onClick={onExport}
        >
          {UI_ICONS.export}
          <span className="max-sm:sr-only">Export</span>
        </Button>
        <Button
          type="button"
          variant="destructive"
          // Outlined in its own tone, so it reads as a button beside the
          // outline ones; the soft red fill stays.
          className={cn(
            "border-destructive/30 dark:border-destructive/40",
            ICON_ON_PHONE
          )}
          onClick={(event) => onDelete(event.currentTarget)}
        >
          {UI_ICONS.trash}
          <span className="max-sm:sr-only">Delete</span>
        </Button>
        <Button type="button" variant="outline" onClick={onClear}>
          Clear
        </Button>
      </div>
    </div>
  )
}
