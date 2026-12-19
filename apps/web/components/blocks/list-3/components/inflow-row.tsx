import { Separator } from "@/components/ui/separator"

import { type InflowFund } from "./data"

export function InflowRow({
  fund,
  showSeparator,
}: {
  fund: InflowFund
  showSeparator: boolean
}) {
  return (
    <li>
      <div className="flex min-h-12 items-center gap-2">
        {fund.logo}

        <p className="text-foreground min-w-0 flex-1 text-sm font-medium">
          {fund.name}
        </p>

        <div className="flex shrink-0 items-baseline justify-end gap-3.5">
          <span className="text-foreground text-end text-sm font-medium">
            {fund.amount}
          </span>
          <span className="text-muted-foreground text-end text-sm">
            {fund.share}
          </span>
        </div>
      </div>
      {showSeparator ? <Separator /> : null}
    </li>
  )
}