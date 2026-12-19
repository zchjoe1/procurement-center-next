import { Badge } from "@/components/reui/badge"
import { cn } from "cn"
import { format, parseISO } from "date-fns"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

import { STATUS_BADGES, STATUS_DOT, type OrderRecord } from "./data"

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})

export function formatCurrency(value: number) {
  return currencyFormatter.format(value)
}

// parseISO reads a date-only string as local midnight, matching the range picker.
export function getOrderDay(order: OrderRecord) {
  return parseISO(order.date)
}

export function formatOrderDate(order: OrderRecord) {
  return format(getOrderDay(order), "MMM dd, yyyy")
}

// With a photo coming, the initials wait, as the account menu's do
// (nav-user.tsx): Base UI otherwise renders them on the server and on every
// row mount, then swaps in the photo, so the queue flashed initials on each
// load, page and sort. A customer with no photo shows them at once.
const FALLBACK_DELAY = 600

export function CustomerFace({ order }: { order: OrderRecord }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="relative shrink-0">
        <Avatar className="size-8">
          {/* Customers added in the session have no photo, only initials. */}
          {order.image ? (
            <AvatarImage src={order.image} alt={order.customer} />
          ) : null}
          <AvatarFallback delay={order.image ? FALLBACK_DELAY : undefined}>
            {order.initials}
          </AvatarFallback>
        </Avatar>
        <span
          aria-hidden="true"
          className={cn(
            "absolute right-0 bottom-0.5 size-2 rounded-full ring-2 ring-background",
            STATUS_DOT[order.status]
          )}
        />
      </div>
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{order.customer}</div>
        <div className="truncate text-xs text-muted-foreground">
          {order.channel}
        </div>
      </div>
    </div>
  )
}

export function OrderStatusFace({ status }: { status: OrderRecord["status"] }) {
  return (
    <Badge variant={STATUS_BADGES[status]} className="gap-1.5">
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", STATUS_DOT[status])}
      />
      {status}
    </Badge>
  )
}

export function FulfillmentMeter({ order }: { order: OrderRecord }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="truncate text-sm font-medium">{order.stage}</span>
      <div className="flex min-w-0 items-center gap-2">
        <span className="block h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-muted">
          <span
            className={cn(
              "block h-full rounded-full",
              STATUS_DOT[order.status]
            )}
            style={{ width: `${order.progress}%` }}
          />
        </span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {order.progress}%
        </span>
      </div>
    </div>
  )
}
