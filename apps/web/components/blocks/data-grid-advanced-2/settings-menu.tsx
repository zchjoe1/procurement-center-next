import { Button } from "@/components/ui/button"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "@/components/ui/field"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { UI_ICONS } from "./icons"

export type GridDensity = "compact" | "comfortable"

/** Flat lists stores; Tree nests them under Global, market, sub-region, state. */
export type GridView = "flat" | "tree"

export interface GridSettings {
  density: GridDensity
  columnLines: boolean
  rowStripes: boolean
  view: GridView
  resizable: boolean
  movable: boolean
}

// Column lines start on, so the P&L reads as a ruled table. Resizable stays on:
// Store's meta.autoSize only absorbs the free width while columns resize.
export const DEFAULT_GRID_SETTINGS: GridSettings = {
  density: "compact",
  columnLines: true,
  rowStripes: false,
  view: "flat",
  resizable: true,
  movable: false,
}

const DENSITY_OPTIONS: { value: GridDensity; label: string }[] = [
  { value: "compact", label: "Compact" },
  { value: "comfortable", label: "Comfortable" },
]

const VIEW_OPTIONS: { value: GridView; label: string }[] = [
  { value: "flat", label: "Flat" },
  { value: "tree", label: "Tree" },
]

const ID = "data-grid-advanced-2-settings"

function SwitchRow({
  id,
  label,
  checked,
  onCheckedChange,
}: {
  id: string
  label: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <Field
      orientation="horizontal"
      className="min-h-9 items-center justify-between gap-3"
    >
      <FieldLabel htmlFor={id} className="text-sm font-normal">
        {label}
      </FieldLabel>
      <Switch
        id={id}
        size="sm"
        checked={checked}
        onCheckedChange={onCheckedChange}
      />
    </Field>
  )
}

export function SettingsMenu({
  settings,
  onChange,
  onViewChange,
  onReset,
}: {
  settings: GridSettings
  onChange: (patch: Partial<GridSettings>) => void
  /** A view switch also resets the page and opens the tree to its markets. */
  onViewChange: (view: GridView) => void
  onReset: () => void
}) {
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Settings"
                />
              }
            />
          }
        >
          {UI_ICONS.settings}
        </TooltipTrigger>
        <TooltipContent>Settings</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-72 p-0">
        <FieldGroup className="gap-3 px-3.5 py-3">
          <FieldSet className="gap-1">
            <FieldLegend variant="label">Appearance</FieldLegend>
            <Field
              orientation="horizontal"
              className="min-h-9 items-center justify-between gap-3"
            >
              <FieldLabel
                htmlFor={`${ID}-density`}
                className="text-sm font-normal"
              >
                Density
              </FieldLabel>
              <Select
                value={settings.density}
                items={DENSITY_OPTIONS}
                onValueChange={(value) => {
                  const next = DENSITY_OPTIONS.find(
                    (option) => option.value === value
                  )
                  if (next) onChange({ density: next.value })
                }}
              >
                {/* w-36 equals the popup's min-width, so it lands on the trigger. */}
                <SelectTrigger
                  id={`${ID}-density`}
                  size="sm"
                  className="w-36 shrink-0"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    {DENSITY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <SwitchRow
              id={`${ID}-column-lines`}
              label="Column lines"
              checked={settings.columnLines}
              onCheckedChange={(columnLines) => onChange({ columnLines })}
            />
            <SwitchRow
              id={`${ID}-row-stripes`}
              label="Row stripes"
              checked={settings.rowStripes}
              onCheckedChange={(rowStripes) => onChange({ rowStripes })}
            />
          </FieldSet>
          <FieldSeparator />
          <FieldSet className="gap-1">
            <FieldLegend variant="label">Rows</FieldLegend>
            <Field
              orientation="horizontal"
              className="min-h-9 items-center justify-between gap-3"
            >
              <FieldLabel id={`${ID}-view`} className="text-sm font-normal">
                View
              </FieldLabel>
              {/* The density select's width, so the two controls share an edge. */}
              <ToggleGroup
                multiple={false}
                value={[settings.view]}
                onValueChange={(value: string[]) => {
                  const next = VIEW_OPTIONS.find(
                    (option) => option.value === value[0]
                  )
                  if (next) onViewChange(next.value)
                }}
                variant="outline"
                size="sm"
                spacing={0}
                aria-labelledby={`${ID}-view`}
                className="w-36 shrink-0"
              >
                {VIEW_OPTIONS.map((option) => (
                  <ToggleGroupItem
                    key={option.value}
                    value={option.value}
                    className="text-muted-foreground data-pressed:text-foreground flex-1"
                  >
                    {option.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Field>
          </FieldSet>
          <FieldSeparator />
          <FieldSet className="gap-1">
            <FieldLegend variant="label">Columns</FieldLegend>
            <SwitchRow
              id={`${ID}-resizable`}
              label="Resizable columns"
              checked={settings.resizable}
              onCheckedChange={(resizable) => onChange({ resizable })}
            />
            <SwitchRow
              id={`${ID}-movable`}
              label="Movable columns"
              checked={settings.movable}
              onCheckedChange={(movable) => onChange({ movable })}
            />
          </FieldSet>
          <FieldSeparator />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={onReset}
          >
            {UI_ICONS.reset}
            Reset columns
          </Button>
        </FieldGroup>
      </PopoverContent>
    </Popover>
  )
}