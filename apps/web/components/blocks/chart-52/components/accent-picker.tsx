import { useState } from "react"
import {
  ColorPicker,
  ColorPickerContent,
  ColorPickerPanel,
  ColorPickerSwatch,
  ColorPickerTrigger,
} from "@/components/reui/color-picker"

import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { accentDefault, accentSwatches } from "./data"
import { UI_ICONS } from "./icons"
import { useTriggerTooltip } from "./use-trigger-tooltip"

/**
 * The widget accent. Every change, a drag included, recolors the chart live;
 * picking the teal swatch or Reset returns to the theme-aware default.
 */
export function AccentPicker({
  accent,
  onAccentChange,
}: {
  accent: string | null
  onAccentChange: (next: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const hint = useTriggerTooltip(open)
  return (
    <ColorPicker
      open={open}
      onOpenChange={setOpen}
      value={accent ?? accentDefault}
      onValueChange={(value) =>
        onAccentChange(
          value && value.toLowerCase() !== accentDefault ? value : null
        )
      }
      swatches={accentSwatches}
      aria-label="系列颜色"
    >
      <Tooltip {...hint.tooltip}>
        <TooltipTrigger
          render={<ColorPickerTrigger size="icon-sm" {...hint.triggerProps} />}
        >
          {/* The accent as drawn, so the default shows each theme's teal. */}
          <ColorPickerSwatch
            shape="circle"
            style={{ background: "var(--leads-current)" }}
          />
        </TooltipTrigger>
        <TooltipContent>系列颜色</TooltipContent>
      </Tooltip>
      <ColorPickerContent align="end">
        <ColorPickerPanel />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={accent === null}
          onClick={() => onAccentChange(null)}
        >
          {UI_ICONS.reset}
          恢复青绿
        </Button>
      </ColorPickerContent>
    </ColorPicker>
  )
}