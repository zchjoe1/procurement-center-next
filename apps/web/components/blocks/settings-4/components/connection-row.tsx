import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"

import { ConnectionActionsMenu } from "./connection-actions-menu"
import { ConnectionStatus } from "./connection-status"
import type { ConnectionItem } from "./data"

// ── Connection Row ──

export function ConnectionRow({ item }: { item: ConnectionItem }) {
  return (
    <Item
      size="sm"
      className="border-input border-0 border-b border-dashed px-0 py-3 last:border-b-0"
    >
      {/* Media */}
      <ItemMedia className="translate-y-0! self-center!">
        <Item className="bg-muted/60 border-background flex size-10 items-center justify-center border-2 p-0 shadow-[0_1px_3px_0_rgba(0,0,0,0.14)] dark:border">
          {item.logo}
        </Item>
      </ItemMedia>

      {/* Content */}
      <ItemContent>
        <ItemTitle>{item.name}</ItemTitle>
        <ItemDescription>{item.description}</ItemDescription>
      </ItemContent>

      {/* Actions */}
      <ItemActions className="gap-2">
        <ConnectionStatus status={item.status} />
        <ConnectionActionsMenu item={item} />
      </ItemActions>
    </Item>
  )
}