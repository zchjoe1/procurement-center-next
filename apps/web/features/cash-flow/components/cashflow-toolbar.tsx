import { useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { windowCaption } from "./cashflow"
import {
  GRANULARITIES,
  LAYERS,
  RANGES,
  SERIES_KEYS,
  VIEWS,
  WATERFALL_LAYERS,
  type Granularity,
  type Layers,
  type RangeKey,
  type SeriesKey,
  type ViewKey,
} from "./data"
import {
  GRANULARITY_ICONS,
  LAYER_ICONS,
  RANGE_ICONS,
  UI_ICONS,
  VIEW_ICONS,
} from "./icons"
import { useTriggerTooltip } from "./use-trigger-tooltip"
import { CAP_BOX } from "./value-faces"

export type CashflowActions = {
  downloadCsv: () => void
  copyTable: () => void
  copySummary: () => void
  resetView: () => void
}

const isSeries = (key: string): key is SeriesKey =>
  SERIES_KEYS.some((series) => series === key)

// The toolbar sits at the header's right edge, placed by its own width. A
// slow device paints before its last group has arrived, and the first then
// stepped left as the rest landed (64px at 8x CPU). It shows once its last
// node, the marker that ends it, is in the document, as the app header's
// actions do.
const AWAIT_WHOLE = "[&:not(:has(>[data-toolbar-end]))]:invisible"
/** The marker AWAIT_WHOLE waits for. Not rendered, so it takes no gap. */
const TOOLBAR_END = <span data-toolbar-end hidden />

export function CashflowToolbar({
  range,
  onRangeChange,
  granularity,
  onGranularityChange,
  view,
  onViewChange,
  layers,
  onLayersChange,
  canReset,
  actions,
}: {
  range: RangeKey
  onRangeChange: (range: RangeKey) => void
  granularity: Granularity
  onGranularityChange: (granularity: Granularity) => void
  view: ViewKey
  onViewChange: (view: ViewKey) => void
  layers: Layers
  onLayersChange: (layers: Layers) => void
  canReset: boolean
  actions: CashflowActions
}) {
  // The last series on show stays on, so the Flows plot is never empty.
  const seriesOn = SERIES_KEYS.filter((key) => layers[key]).length
  const waterfall = view === "waterfall"

  return (
    <div className={`flex flex-wrap items-center gap-2 ${AWAIT_WHOLE}`}>
      <ButtonGroup aria-label="Cash flow scope">
        <ChoiceMenu
          title="Range"
          value={range}
          options={RANGES}
          icons={RANGE_ICONS}
          detailOf={windowCaption}
          onChange={onRangeChange}
        />
        <ChoiceMenu
          title="Granularity"
          value={granularity}
          options={GRANULARITIES}
          icons={GRANULARITY_ICONS}
          onChange={onGranularityChange}
        />
      </ButtonGroup>
      {/* Its own group, so a phone wraps it beside the actions. */}
      <ButtonGroup aria-label="Chart view">
        <ChoiceMenu
          title="Chart View"
          value={view}
          options={VIEWS}
          icons={VIEW_ICONS}
          detailOf={(value) =>
            VIEWS.find((option) => option.value === value)?.detail ?? ""
          }
          onChange={onViewChange}
        />
      </ButtonGroup>
      <ButtonGroup aria-label="Chart actions">
        <IconMenu label="Display options" icon={UI_ICONS.display}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Layers</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {LAYERS.map((layer) => {
              const flowsOnly =
                waterfall && !WATERFALL_LAYERS.includes(layer.key)
              return (
                <DropdownMenuCheckboxItem
                  key={layer.key}
                  checked={layers[layer.key]}
                  disabled={
                    flowsOnly ||
                    (isSeries(layer.key) && layers[layer.key] && seriesOn === 1)
                  }
                  onCheckedChange={(checked: boolean) =>
                    onLayersChange({ ...layers, [layer.key]: checked })
                  }
                  closeOnClick={false}
                >
                  {LAYER_ICONS[layer.key]}
                  {layer.label}
                  {flowsOnly && (
                    <span className="ms-auto ps-6 text-xs text-muted-foreground">
                      Flows only
                    </span>
                  )}
                </DropdownMenuCheckboxItem>
              )
            })}
          </DropdownMenuGroup>
        </IconMenu>
        <IconMenu label="More actions" icon={UI_ICONS.more}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Export</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={actions.downloadCsv}>
              {UI_ICONS.download}
              Download CSV
            </DropdownMenuItem>
            <DropdownMenuItem onClick={actions.copyTable}>
              {UI_ICONS.table}
              Copy as Table
            </DropdownMenuItem>
            <DropdownMenuItem onClick={actions.copySummary}>
              {UI_ICONS.summary}
              Copy Summary
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuGroup>
            <DropdownMenuLabel>View</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={!canReset} onClick={actions.resetView}>
              {UI_ICONS.reset}
              Reset View
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </IconMenu>
      </ButtonGroup>
      {TOOLBAR_END}
    </div>
  )
}

/** A labelled trigger naming its value, over one radio group; a pick closes it. */
function ChoiceMenu<T extends string>({
  title,
  value,
  options,
  icons,
  detailOf,
  onChange,
}: {
  title: string
  value: T
  options: readonly { value: T; label: string; trigger?: string }[]
  icons: Record<T, ReactNode>
  detailOf?: (value: T) => string
  onChange: (value: T) => void
}) {
  const current = options.find((option) => option.value === value) ?? options[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          // The default size, 28px, where the block has sm: Margin's toolbar
          // controls are 28px on every page, the line grid's under this one
          // included (the developer's request, 2026-11-13).
          <Button
            type="button"
            variant="outline"
            size="default"
            aria-label={`${title}: ${current.label}`}
          />
        }
      >
        {icons[current.value]}
        <span className={CAP_BOX}>{current.trigger ?? current.label}</span>
        {UI_ICONS.chevron}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{title}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup
            value={value}
            onValueChange={(next: string) => {
              const picked = options.find((option) => option.value === next)
              if (picked) onChange(picked.value)
            }}
          >
            {options.map((option) => (
              <DropdownMenuRadioItem
                key={option.value}
                value={option.value}
                closeOnClick
              >
                {icons[option.value]}
                {option.label}
                {detailOf && (
                  <span className="ms-auto ps-6 text-xs text-muted-foreground tabular-nums">
                    {detailOf(option.value)}
                  </span>
                )}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** An icon button that opens a menu; its hint rests while the menu is up. */
function IconMenu({
  label,
  icon,
  children,
}: {
  label: string
  icon: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const hint = useTriggerTooltip(open)
  return (
    <DropdownMenu open={open} onOpenChange={(next: boolean) => setOpen(next)}>
      <Tooltip {...hint.tooltip}>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={label}
                  {...hint.triggerProps}
                />
              }
            />
          }
        >
          {icon}
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-auto">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
