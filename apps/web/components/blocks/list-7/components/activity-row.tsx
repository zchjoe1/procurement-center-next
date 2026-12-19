import { cn } from "cn"

import { Item, ItemMedia } from "@/components/ui/item"
import { Separator } from "@/components/ui/separator"

import { type TransactionItem, type TransactionTone } from "./data"

function CategoryIcon({ transaction }: { transaction: TransactionItem }) {
  return (
    <Item
      className={cn(
        "p-0",
        "border-background flex size-12 shrink-0 items-center justify-center overflow-hidden border-3 shadow-[0_1px_3px_0_rgba(0,0,0,0.14)] dark:border-3 [&_svg]:size-5.5 [&_svg]:text-white",
        transaction.iconClassName
      )}
    >
      <ItemMedia variant="icon" className="size-auto">
        {transaction.icon}
      </ItemMedia>
    </Item>
  )
}

function amountToneClassName(tone: TransactionTone) {
  return tone === "#0B5C22" ? "text-success" : "text-destructive"
}

export function ActivityRow({
  transaction,
  showSeparator,
}: {
  transaction: TransactionItem
  showSeparator: boolean
}) {
  return (
    <li>
      <div className="flex items-center gap-2">
        <CategoryIcon transaction={transaction} />

        <div className="flex min-w-0 flex-1 flex-col gap-0">
          <p className="text-foreground text-base leading-5 font-medium">
            {transaction.title}
          </p>
          <p className="text-muted-foreground text-sm leading-4">
            {transaction.date}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end space-y-1 text-right">
          {transaction.amounts.map((amount) => (
            <span
              key={amount.value}
              className={cn(
                "text-base font-medium",
                amountToneClassName(amount.tone)
              )}
            >
              {amount.value}
            </span>
          ))}
        </div>
      </div>
      {showSeparator ? (
        <Separator className="my-3.5 w-auto border-t border-dashed bg-transparent" />
      ) : null}
    </li>
  )
}