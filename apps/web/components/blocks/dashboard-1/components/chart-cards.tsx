import { Frame, FramePanel } from "@/components/reui/frame"
import { cn } from "cn"
import { format, subDays } from "date-fns"

import { Item, ItemMedia } from "@/components/ui/item"

import {
  FULFILLMENT_CARDS,
  summarizeFulfillment,
  type FulfillmentCard,
  type FulfillmentTotals,
  type ReportDateRange,
} from "./data"

type CardReading = {
  value: string
  change: string
  detail: string
  positive: boolean
}

const COUNT_FORMAT = new Intl.NumberFormat("en-US")

function roundTenth(value: number) {
  return Math.round(value * 10) / 10
}

function getRate(part: number, whole: number) {
  return whole > 0 ? roundTenth((part / whole) * 100) : 0
}

function formatSigned(value: number, suffix: string) {
  return `${value >= 0 ? "+" : "-"}${Math.abs(value).toFixed(1)}${suffix}`
}

function getRateReading(current: number, previous: number): CardReading {
  const difference = current - previous

  return {
    value: `${current.toFixed(1)}%`,
    change: formatSigned(difference, " 个点"),
    detail: `从 ${previous.toFixed(1)}%`,
    positive: difference >= 0,
  }
}

function getCardReading(
  card: FulfillmentCard,
  current: FulfillmentTotals,
  previous: FulfillmentTotals,
  range: ReportDateRange
): CardReading {
  switch (card.key) {
    case "ready": {
      const difference = current.readyOrders - previous.readyOrders
      const percent =
        previous.readyOrders > 0 ? (difference / previous.readyOrders) * 100 : 0

      return {
        value: COUNT_FORMAT.format(current.readyOrders),
        change: formatSigned(percent, "%"),
        detail: `${difference >= 0 ? "+" : "-"}${COUNT_FORMAT.format(Math.abs(difference))}`,
        positive: difference >= 0,
      }
    }
    case "sla":
      return getRateReading(
        getRate(current.sameDayOnTime, current.sameDayOrders),
        getRate(previous.sameDayOnTime, previous.sameDayOrders)
      )
    case "blocked": {
      const difference = current.blockedSkus - previous.blockedSkus

      return {
        value: COUNT_FORMAT.format(current.blockedSkus),
        change:
          difference === 0
            ? "无变化"
            : `${Math.abs(difference)} ${difference < 0 ? "个减少" : "个增加"}`,
        detail: `始于 ${format(subDays(range.from, 1), "M月d日")}`,
        positive: difference <= 0,
      }
    }
    case "autopilot":
      return getRateReading(
        getRate(current.autoResolved, current.exceptions),
        getRate(previous.autoResolved, previous.exceptions)
      )
  }
}

function CardItem({
  card,
  reading,
}: {
  card: FulfillmentCard
  reading: CardReading
}) {
  return (
    <FramePanel>
      {/* Heading */}
      <div className="flex items-center gap-2.5">
        <Item
          className={cn(
            "p-0",
            "border-background flex size-10 items-center justify-center border-2 [background-image:radial-gradient(48.05%_48.05%_at_50%_5.95%,rgba(255,255,255,0.4)_0%,rgba(255,255,255,0)_100%)] shadow-[0_1px_3px_0_rgba(0,0,0,0.14)] dark:border [&_svg]:size-5 [&_svg]:text-white",
            card.iconBg
          )}
        >
          <ItemMedia variant="icon" className="size-auto">
            {card.icon}
          </ItemMedia>
        </Item>
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground text-sm leading-tight">
            {card.typeLabel}
          </p>
          <h3 className="text-sm leading-tight font-medium">{card.title}</h3>
        </div>
      </div>
      <div className="mt-5 space-y-1.5">
        <p className="text-muted-foreground text-sm leading-tight">
          {card.metricLabel}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xl font-medium tracking-tight tabular-nums">
            {reading.value}
          </span>
          <span
            className={cn(
              "text-sm font-medium tabular-nums",
              reading.positive ? "text-teal-600" : "text-rose-600"
            )}
          >
            {reading.change} ({reading.detail})
          </span>
        </div>
      </div>
    </FramePanel>
  )
}

// Every card compares the range with the equal-length window before it.
export function Chart({ range }: { range: ReportDateRange }) {
  const { current, previous } = summarizeFulfillment(range)

  return (
    <Frame className="@container w-full">
      {/* Grid */}
      <div className="grid gap-1 @2xl:grid-cols-2 @5xl:grid-cols-4">
        {FULFILLMENT_CARDS.map((card) => (
          <CardItem
            key={card.key}
            card={card}
            reading={getCardReading(card, current, previous, range)}
          />
        ))}
      </div>
    </Frame>
  )
}