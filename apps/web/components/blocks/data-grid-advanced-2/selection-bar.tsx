import { type ReactElement, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { UI_ICONS } from "./icons"
import { formatCompactCurrency, formatInteger } from "./store-metrics"
import { DotSeparator } from "./value-faces"

/** An icon button named by its tooltip, as in the toolbar's view group. */
function IconAction({
  label,
  button,
  children,
}: {
  label: string
  button: ReactElement
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={button}>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Laid over the toolbar and never wider, so the band keeps its height. */
export function SelectionBar({
  count,
  sales,
  refittable,
  onRefit,
  onExport,
  onDelete,
  onClear,
}: {
  count: number
  sales: number
  /** Selected stores that are trading, so a refit can start. */
  refittable: number
  onRefit: () => void
  onExport: () => void
  onDelete: (origin: HTMLElement) => void
  onClear: () => void
}) {
  return (
    <div
      role="region"
      aria-label="Selected stores"
      className="flex min-w-0 flex-wrap items-center justify-end gap-2"
    >
      {/* Below sm the summary takes the search field's line. */}
      <div className="flex min-w-0 items-center gap-2 text-sm max-sm:min-h-8 max-sm:basis-full">
        <IconAction
          label="Clear selection"
          button={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Clear selection"
              onClick={onClear}
            />
          }
        >
          {UI_ICONS.close}
        </IconAction>
        <span className="text-foreground font-medium whitespace-nowrap tabular-nums">
          {formatInteger(count)} selected
        </span>
        <DotSeparator />
        <span className="text-muted-foreground truncate tabular-nums">
          {formatCompactCurrency(sales)} net sales
        </span>
      </div>
      <ButtonGroup aria-label="Selection actions">
        <IconAction
          label="Mark Refit"
          button={
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Mark Refit"
              disabled={refittable === 0}
              onClick={onRefit}
            />
          }
        >
          {UI_ICONS.refit}
        </IconAction>
        <IconAction
          label="Export"
          button={
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Export"
              onClick={onExport}
            />
          }
        >
          {UI_ICONS.download}
        </IconAction>
      </ButtonGroup>
      <IconAction
        label="Delete"
        button={
          <Button
            type="button"
            variant="destructive"
            size="icon"
            aria-label="Delete"
            onClick={(event) => onDelete(event.currentTarget)}
          />
        }
      >
        {UI_ICONS.trash}
      </IconAction>
    </div>
  )
}