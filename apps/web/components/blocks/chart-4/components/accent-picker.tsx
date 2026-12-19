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

import { ACCENT_DEFAULT, ACCENT_SWATCHES } from "./data"
import { UI_ICONS } from "./icons"
import { useTriggerTooltip } from "./use-trigger-tooltip"

/** The portfolio line's colour: every change, a drag included, recolours
 *  the line live; the violet swatch or Reset returns to the default. */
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
      value={accent ?? ACCENT_DEFAULT}
      onValueChange={(value) =>
        onAccentChange(
          value && value.toLowerCase() !== ACCENT_DEFAULT ? value : null
        )
      }
      swatches={ACCENT_SWATCHES}
      aria-label="Line color"
    >
      <Tooltip {...hint.tooltip}>
        <TooltipTrigger
          render={<ColorPickerTrigger size="icon-sm" {...hint.triggerProps} />}
        >
          {/* The colour as drawn, so the default shows each theme's violet. */}
          <ColorPickerSwatch
            shape="circle"
            style={{ background: "var(--chart-4-balance)" }}
          />
        </TooltipTrigger>
        <TooltipContent>Line color</TooltipContent>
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
          Reset Color
        </Button>
      </ColorPickerContent>
    </ColorPicker>
  )
}