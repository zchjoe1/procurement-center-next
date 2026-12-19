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

import { UI_ICONS } from "./icons"

export interface ViewOptions {
  showMonthly: boolean
  showGrowth: boolean
  showReturns: boolean
  highlight: boolean
}

export const DEFAULT_VIEW: ViewOptions = {
  showMonthly: true,
  showGrowth: true,
  showReturns: true,
  highlight: true,
}

export function ViewMenu({
  view,
  onChange,
  onExpandAll,
  onCollapseAll,
}: {
  view: ViewOptions
  onChange: (patch: Partial<ViewOptions>) => void
  onExpandAll: () => void
  onCollapseAll: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button type="button" variant="outline" aria-label="View">
            {UI_ICONS.columns}
            <span className="max-sm:sr-only">View</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-auto min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Columns</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={view.showMonthly}
            onCheckedChange={(showMonthly) => onChange({ showMonthly })}
          >
            {UI_ICONS.monthly}
            Monthly
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={view.highlight}
            onCheckedChange={(highlight) => onChange({ highlight })}
          >
            {UI_ICONS.focus}
            Focused Year
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Sections</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={view.showGrowth}
            onCheckedChange={(showGrowth) => onChange({ showGrowth })}
          >
            {UI_ICONS.growth}
            Growth Rates
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={view.showReturns}
            onCheckedChange={(showReturns) => onChange({ showReturns })}
          >
            {UI_ICONS.returns}
            Returns
          </DropdownMenuCheckboxItem>
          <DropdownMenuItem onClick={onExpandAll}>
            {UI_ICONS.expand}
            Expand All
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onCollapseAll}>
            {UI_ICONS.collapse}
            Collapse All
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
