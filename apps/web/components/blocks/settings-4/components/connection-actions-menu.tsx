import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { ConnectionItem } from "./data"
import { EllipsisVerticalIcon, Settings2Icon, RefreshCwIcon, UnplugIcon, Trash2Icon } from "lucide-react"

// ── Connection Actions Menu ──

export function ConnectionActionsMenu({ item }: { item: ConnectionItem }) {
  const isConnected = item.status === "connected"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label={`Open actions for ${item.name}`}
          >
            <EllipsisVerticalIcon aria-hidden="true" />
          </Button>
        }
      />

      {/* Content */}
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuGroup>
          <DropdownMenuItem>
            <Settings2Icon aria-hidden="true" />
            {isConnected ? "Manage connection" : "Review setup"}
          </DropdownMenuItem>

          <DropdownMenuItem>
            <RefreshCwIcon aria-hidden="true" />
            {isConnected ? "Sync now" : "Reconnect"}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          {isConnected ? (
            <DropdownMenuItem variant="destructive">
              <UnplugIcon aria-hidden="true" />
              Disconnect
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuItem variant="destructive">
            <Trash2Icon aria-hidden="true" />
            Remove connection
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}