import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { HIDEABLE_COLUMNS } from "./columns"
import { UI_ICONS } from "./icons"

export type ColumnId = (typeof HIDEABLE_COLUMNS)[number]["id"]

export interface ViewOptions {
  columns: Record<ColumnId, boolean>
  /** A subtotal column after each quarter's months. */
  quarterTotals: boolean
  /** The chart band over the month columns. */
  chart: boolean
}

export const DEFAULT_VIEW: ViewOptions = {
  columns: {
    budget: false,
    prior: false,
    variance: false,
    confidence: true,
    owner: false,
  },
  quarterTotals: false,
  chart: true,
}

const COLUMN_ICON: Record<ColumnId, ReactNode> = {
  budget: UI_ICONS.target,
  prior: UI_ICONS.calendar,
  variance: UI_ICONS.variance,
  confidence: UI_ICONS.checklist,
  owner: UI_ICONS.owner,
}

export function ViewMenu({
  view,
  onViewChange,
  onExpandAll,
  onCollapseAll,
  onReset,
}: {
  view: ViewOptions
  onViewChange: (next: ViewOptions) => void
  onExpandAll: () => void
  onCollapseAll: () => void
  /** Puts every line, forecast and note back to the demo. */
  onReset: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button type="button" variant="outline" size="icon" aria-label="View">
            {UI_ICONS.columns}
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-auto min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Layout</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={view.chart}
            onCheckedChange={(chart) => onViewChange({ ...view, chart })}
          >
            {UI_ICONS.chart}
            Chart Band
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={view.quarterTotals}
            onCheckedChange={(quarterTotals) =>
              onViewChange({ ...view, quarterTotals })
            }
          >
            {UI_ICONS.layers}
            Quarter Totals
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Columns</DropdownMenuLabel>
          {HIDEABLE_COLUMNS.map((column) => (
            <DropdownMenuCheckboxItem
              key={column.id}
              checked={view.columns[column.id]}
              onCheckedChange={(checked) =>
                onViewChange({
                  ...view,
                  columns: { ...view.columns, [column.id]: checked },
                })
              }
            >
              {COLUMN_ICON[column.id]}
              {column.label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Sections</DropdownMenuLabel>
          <DropdownMenuItem onClick={onExpandAll}>
            {UI_ICONS.expand}
            Expand All
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onCollapseAll}>
            {UI_ICONS.collapse}
            Collapse All
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onReset}>
          {UI_ICONS.reset}
          Reset Statement
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
