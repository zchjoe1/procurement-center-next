import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import type { ConnectionItem } from "./data"

// ── Connection Status ──

export function ConnectionStatus({
  status,
}: {
  status: ConnectionItem["status"]
}) {
  const isConnected = status === "connected"

  return (
    <Badge variant="outline">
      <span
        className={cn(
          "size-1.5 rounded-full",
          isConnected ? "bg-success" : "bg-warning"
        )}
        aria-hidden="true"
      />
      {isConnected ? "Connected" : "Needs review"}
    </Badge>
  )
}