import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { OWNER_IDS, OWNERS, type OwnerId } from "./data"
import { formatMoney } from "./format"
import { ICON_ON_PHONE, UI_ICONS } from "./icons"
import { PersonAvatar } from "./value-faces"

const BAR =
  "bg-foreground text-background animate-in fade-in slide-in-from-bottom-4 fixed inset-x-0 bottom-6 z-40 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-0.5 rounded-[var(--radius-xl)] p-1.5 shadow-lg motion-reduce:animate-none"

/** Light text on the dark bar, lifting a little on hover. */
const ON_BAR =
  "text-background/85 hover:bg-background/15 hover:text-background aria-expanded:bg-background/15 aria-expanded:text-background"

const Divider = () => (
  <span
    aria-hidden="true"
    className="mx-1 h-4 w-px shrink-0 bg-background/20"
  />
)

export function SelectionBar({
  count,
  openUsd,
  remindable,
  allPaused,
  onRemind,
  onAssign,
  onTogglePause,
  onExport,
  onClear,
}: {
  count: number
  /** What the picked invoices still owe, in USD. */
  openUsd: number
  /** How many of them can take a reminder now. */
  remindable: number
  /** Every picked open invoice already has reminders off. */
  allPaused: boolean
  onRemind: () => void
  onAssign: (ownerId: OwnerId) => void
  onTogglePause: () => void
  onExport: () => void
  onClear: () => void
}) {
  return (
    <div role="region" aria-label="Selected invoices" className={BAR}>
      <p className="flex items-center gap-2 ps-2.5 pe-1.5 text-sm whitespace-nowrap">
        <span className="font-medium tabular-nums">{count} selected</span>
        <span className="text-background/60 tabular-nums max-sm:hidden">
          {formatMoney(openUsd)} open
        </span>
      </p>
      <Divider />
      <div className="flex items-center gap-0.5">
        <Button
          type="button"
          variant="ghost"
          className={cn(ICON_ON_PHONE, ON_BAR)}
          disabled={remindable === 0}
          onClick={onRemind}
        >
          {UI_ICONS.reminder}
          <span className="max-sm:sr-only">Send Reminders</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                className={cn(ICON_ON_PHONE, ON_BAR)}
              />
            }
          >
            {UI_ICONS.assign}
            <span className="max-sm:sr-only">Assign Owner</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Assign To</DropdownMenuLabel>
              {OWNER_IDS.map((id) => (
                <DropdownMenuItem key={id} onClick={() => onAssign(id)}>
                  <PersonAvatar
                    person={OWNERS[id]}
                    className="size-5 data-[size=sm]:size-5"
                  />
                  {OWNERS[id].name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          type="button"
          variant="ghost"
          className={cn(ICON_ON_PHONE, ON_BAR)}
          onClick={onTogglePause}
        >
          {allPaused ? UI_ICONS.bell : UI_ICONS.bellOff}
          <span className="max-sm:sr-only">
            {allPaused ? "Resume Reminders" : "Pause Reminders"}
          </span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={cn(ICON_ON_PHONE, ON_BAR)}
          onClick={onExport}
        >
          {UI_ICONS.export}
          <span className="max-sm:sr-only">Export</span>
        </Button>
        <Divider />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Clear selection"
          className={ON_BAR}
          onClick={onClear}
        >
          {UI_ICONS.close}
        </Button>
      </div>
    </div>
  )
}
