import { Badge } from "@/components/reui/badge"
import { Frame, FramePanel } from "@/components/reui/frame"

import {
  type InventoryMetricCard,
  type InventoryMetricTone,
} from "./data"

const metricToneStyles: Record<
  InventoryMetricTone,
  {
    stroke: string
  }
> = {
  danger: {
    stroke: "var(--color-red-500)",
  },
  success: {
    stroke: "var(--color-emerald-500)",
  },
  warning: {
    stroke: "var(--color-amber-500)",
  },
  info: {
    stroke: "var(--color-blue-500)",
  },
}

export function Sparkline({
  values,
  color,
  label,
  className,
}: {
  values: readonly number[]
  color: string
  label: string
  className?: string
}) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const spread = Math.max(1, max - min)
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 72
      const y = 28 - ((value - min) / spread) * 22
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(" ")

  return (
    <svg
      viewBox="0 0 72 32"
      className={className ?? "h-9 w-24 shrink-0 self-end opacity-95 xl:self-auto"}
      role="img"
      aria-label={label}
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  )
}

function InventoryMetricTile({ metric }: { metric: InventoryMetricCard }) {
  const tone = metricToneStyles[metric.tone]

  return (
    <Frame dense className="h-full overflow-hidden">
      <FramePanel className="flex min-h-[7.25rem] flex-col justify-between gap-5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-foreground truncate text-sm leading-4 font-semibold">
            {metric.title}
          </span>
          <span className="text-muted-foreground truncate text-xs leading-4">
            {metric.label}
          </span>
        </div>

        <div className="flex flex-col items-start gap-3 xl:flex-row xl:items-end xl:justify-between xl:gap-4">
          <div className="min-w-0 space-y-2.5">
            <div className="text-foreground text-2xl leading-none font-semibold tracking-tight tabular-nums">
              {metric.value}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <Badge variant={metric.deltaVariant} radius="full">
                {metric.delta}
              </Badge>
              <span className="text-muted-foreground shrink-0 text-xs whitespace-nowrap">
                {metric.detail}
              </span>
            </div>
          </div>
          <Sparkline
            values={metric.sparkline}
            color={tone.stroke}
            label={metric.sparkLabel}
          />
        </div>
      </FramePanel>
    </Frame>
  )
}

export function InventoryMetricsRow({
  metrics,
  ariaLabel = "数据概览",
}: {
  metrics: InventoryMetricCard[]
  ariaLabel?: string
}) {
  return (
    <section
      aria-label={ariaLabel}
      className="grid grid-cols-2 gap-3 @lg:gap-4 @lg:grid-cols-2 @3xl:grid-cols-4"
    >
      {metrics.map((metric) => (
        <InventoryMetricTile key={metric.id} metric={metric} />
      ))}
    </section>
  )
}