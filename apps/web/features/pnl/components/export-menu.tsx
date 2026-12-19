import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { UI_ICONS } from "./icons"

/** The exports a browser can honestly make, over the lines in view. */
export function ExportMenu({
  count,
  onCsv,
  onCopyTable,
}: {
  /** Lines in view; none disables every item. */
  count: number
  onCsv: () => void
  onCopyTable: () => void
}) {
  const empty = count === 0
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Export"
          />
        }
      >
        {UI_ICONS.download}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Download</DropdownMenuLabel>
          <DropdownMenuItem disabled={empty} onClick={onCsv}>
            {UI_ICONS.spreadsheet}
            Statement CSV
            {/* A count, not a key: the menu's 12px, not the shortcut's 10. */}
            <DropdownMenuShortcut className="text-xs tracking-normal">
              {count} lines
            </DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Clipboard</DropdownMenuLabel>
          <DropdownMenuItem disabled={empty} onClick={onCopyTable}>
            {UI_ICONS.table}
            Copy as Table
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
