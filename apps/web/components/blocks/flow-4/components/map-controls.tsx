import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { IconPlaceholder } from "./icon-placeholder"

import { MAP } from "./data"

interface AddMetricButtonProps {
  onAddInput: () => void
}

const plusIcon = (
  <IconPlaceholder
    lucide="PlusIcon"
    tabler="IconPlus"
    hugeicons="PlusSignIcon"
    phosphor="PlusIcon"
    remixicon="RiAddLine"
    aria-hidden="true"
  />
)

/** The thing a map grows by most, one click from the header. */
export function AddMetricButton({ onAddInput }: AddMetricButtonProps) {
  return (
    <>
      {/* A phone header has room for the plus, not the words, so below sm the
          icon size stands as square as the menu button beside it. */}
      <Button
        variant="outline"
        size="icon"
        className="sm:hidden"
        aria-label="Add metric"
        onClick={onAddInput}
      >
        {plusIcon}
      </Button>
      <Button variant="outline" className="max-sm:hidden" onClick={onAddInput}>
        {plusIcon}
        Add metric
      </Button>
    </>
  )
}

interface MapMenuProps {
  onAddKpi: () => void
  onAddInitiative: () => void
  onReset: () => void
}

/**
 * The rarer adds, then the whole map move, filed under the map's id. Auto
 * layout lives in the canvas toolbar, so it is not repeated here.
 */
export function MapMenu({ onAddKpi, onAddInitiative, onReset }: MapMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="icon" aria-label="Map actions" />
        }
      >
        <IconPlaceholder
          lucide="MoreHorizontalIcon"
          tabler="IconDots"
          hugeicons="MoreHorizontalCircle01Icon"
          phosphor="DotsThreeIcon"
          remixicon="RiMoreLine"
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={onAddKpi}>
            <IconPlaceholder
              lucide="FlagIcon"
              tabler="IconFlag"
              hugeicons="Flag03Icon"
              phosphor="FlagIcon"
              remixicon="RiFlagLine"
              aria-hidden="true"
            />
            Add KPI
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onAddInitiative}>
            <IconPlaceholder
              lucide="KanbanIcon"
              tabler="IconLayoutKanban"
              hugeicons="DashboardSquare02Icon"
              phosphor="KanbanIcon"
              remixicon="RiKanbanView"
              aria-hidden="true"
            />
            Add initiative
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>{MAP.id}</DropdownMenuLabel>
          <DropdownMenuItem onClick={onReset}>
            <IconPlaceholder
              lucide="RotateCcwIcon"
              tabler="IconRefresh"
              hugeicons="UndoIcon"
              phosphor="ArrowCounterClockwiseIcon"
              remixicon="RiRefreshLine"
              aria-hidden="true"
            />
            Reset map
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}