import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts"

import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart"

import { TODAY, type Invoice } from "./data"
import { daysBetween, delayText, monthOf } from "./format"
import {
  balanceOf,
  dueOf,
  labelOf,
  lastPaymentOf,
  lateOf,
  statusOf,
  toneOfDays,
} from "./invoice-math"
import { TipRow } from "./value-faces"

const config = {
  days: { label: "Days late" },
} satisfies ChartConfig

const DOT_FILL = {
  paid: "var(--color-success)",
  late: "var(--color-warning)",
  overdue: "var(--color-destructive)",
} as const

const DOT_CLASS = {
  paid: "bg-success",
  late: "bg-warning",
  overdue: "bg-destructive",
} as const

interface Point {
  key: string
  month: string
  /** Days late when paid, or so far while open; null before it is due. */
  days: number | null
  open: boolean
  label: string
  current: boolean
}

/** Their last eight invoices by due day: paid ones by how late they were
 *  paid, open ones by how late they are so far. */
export function historyPointsOf(
  invoices: Invoice[],
  currentId: string
): Point[] {
  const listed = invoices
    .filter((invoice) => {
      const status = statusOf(invoice)
      return status !== "draft" && status !== "void"
    })
    .sort((a, b) => dueOf(a).localeCompare(dueOf(b)))
    .map((invoice): Point => {
      const status = statusOf(invoice)
      const payment = lastPaymentOf(invoice)
      const days =
        status === "paid" && payment
          ? daysBetween(dueOf(invoice), payment.day)
          : status === "writtenOff"
            ? daysBetween(dueOf(invoice), invoice.closedOn ?? TODAY)
            : lateOf(invoice) > 0
              ? lateOf(invoice)
              : null
      return {
        key: invoice.id,
        month: monthOf(invoice.issued),
        days,
        open:
          status !== "paid" &&
          status !== "writtenOff" &&
          balanceOf(invoice) > 0,
        label: labelOf(invoice),
        current: invoice.id === currentId,
      }
    })
  return listed.slice(-8)
}

function Dot({
  cx,
  cy,
  payload,
}: {
  cx?: number
  cy?: number
  payload?: Point
}) {
  if (cx === undefined || cy === undefined || !payload || payload.days === null)
    return null
  const fill = DOT_FILL[toneOfDays(payload.days)]
  return (
    <g>
      {payload.current ? (
        <circle
          cx={cx}
          cy={cy}
          r={7.5}
          fill="none"
          stroke="var(--color-foreground)"
          strokeOpacity={0.2}
          strokeWidth={3}
        />
      ) : null}
      <circle
        cx={cx}
        cy={cy}
        r={payload.open ? 4 : 3.5}
        fill={payload.open ? "var(--color-background)" : fill}
        stroke={payload.open ? fill : "var(--color-background)"}
        strokeWidth={payload.open ? 2 : 1.5}
      />
    </g>
  )
}

function Tip({
  active,
  payload,
}: {
  active?: boolean
  payload?: { payload: Point }[]
}) {
  const point = payload?.[0]?.payload
  if (!active || !point || point.days === null) return null
  return (
    <span className="flex min-w-40 flex-col items-stretch gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs text-background">
      <span className="font-medium">{point.label}</span>
      <TipRow
        dot={DOT_CLASS[toneOfDays(point.days)]}
        label={point.open ? "So far" : "Paid"}
        value={delayText(point.days)}
      />
    </span>
  )
}

export function PaymentHistoryChart({ points }: { points: Point[] }) {
  const values = points.flatMap((point) =>
    point.days === null ? [] : [point.days]
  )
  const top = Math.max(15, ...values) + 5
  const bottom = Math.min(-5, ...values) - 2
  return (
    <ChartContainer
      config={config}
      initialDimension={{ width: 360, height: 128 }}
      className="aspect-auto h-32 w-full [&_.recharts-surface]:overflow-visible"
      role="img"
      aria-label={`Days late on the last ${points.length} invoices`}
    >
      <LineChart
        data={points}
        margin={{ top: 8, right: 8, bottom: 0, left: 8 }}
      >
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="key"
          tickFormatter={(key: string) =>
            points.find((point) => point.key === key)?.month ?? ""
          }
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          interval={0}
        />
        <YAxis hide domain={[bottom, top]} />
        <ReferenceLine
          y={0}
          stroke="var(--color-muted-foreground)"
          strokeDasharray="4 4"
          strokeOpacity={0.6}
          label={{
            value: "On time",
            position: "insideBottomRight",
            fill: "var(--color-muted-foreground)",
            fontSize: 12,
          }}
        />
        <ChartTooltip
          cursor={false}
          isAnimationActive={false}
          content={<Tip />}
        />
        <Line
          dataKey="days"
          type="linear"
          stroke="var(--color-muted-foreground)"
          strokeWidth={1.5}
          connectNulls={false}
          dot={<Dot />}
          activeDot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ChartContainer>
  )
}
