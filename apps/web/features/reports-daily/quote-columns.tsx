"use client"

import { type ReactNode } from "react"
import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { Badge } from "@/components/reui/badge"
import { type ColumnDef } from "@tanstack/react-table"

import { directionOf, type QuoteRow } from "./quote-data"
import { Sparkline } from "@/features/reports-preview/sparkline"

function amount(value: number, whole = false) {
  return value.toLocaleString("zh-CN", {
    maximumFractionDigits: whole || Number.isInteger(value) ? 0 : 1,
  })
}

// 底色照原版 Profit 列（整格铺、两阶深浅），但按原版 Margin 列的规矩收一收：
// 「常规值不加装饰，异常才强调」—— 幅度不到 0.6% 的行不铺底，只有明显波动才上色。
// 档位：0（不铺） / 50（≥0.6%） / 100（≥2%）。原版是蓝底（美式涨=蓝），
// 这里按项目口径红涨绿跌。
const FILL_UP = [
  "",
  "bg-red-50 dark:bg-red-950/40",
  "bg-red-100 dark:bg-red-950/60",
] as const

const FILL_DOWN = [
  "",
  "bg-emerald-50 dark:bg-emerald-950/40",
  "bg-emerald-100 dark:bg-emerald-950/60",
] as const

const TEXT_UP = "text-destructive"
const TEXT_DOWN = "text-success"
const TEXT_FLAT = "text-muted-foreground"

/** 0.6% 起铺底，2% 进深一档：一天里 0.6% 已算明显波动。 */
function fillStepOf(pct: number) {
  const size = Math.abs(pct)
  return size >= 2 ? 2 : size >= 0.6 ? 1 : 0
}

/** 列间淡竖线，同原版的制表感；末列不加。 */
const SEP = "border-e border-border/60"

function Tri({ up }: { up: boolean }) {
  return (
    <svg
      viewBox="0 0 8 6"
      className="size-1.5 shrink-0"
      aria-hidden="true"
      fill="currentColor"
    >
      {up ? <path d="M4 0 8 6H0z" /> : <path d="M4 6 0 0h8z" />}
    </svg>
  )
}

/** 今日价对近 14 日均价的偏离（%）；没有轨迹或均值为 0 时返回 null。 */
function vsAvgOf(row: QuoteRow): number | null {
  if (row.trend.length < 2) return null
  const avg = row.trend.reduce((sum, value) => sum + value, 0) / row.trend.length
  if (!avg) return null
  return ((row.price - avg) / avg) * 100
}

function NameCell({ row }: { row: QuoteRow }) {
  // 14 日区间：把「现在的价在最近两周里处于什么位置」写进副行。
  // 宽屏时品名这一列吃掉余量，副行有内容才不显得空。
  const range =
    row.trend.length > 1
      ? `${amount(Math.min(...row.trend))}–${amount(Math.max(...row.trend))}`
      : null
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {/* 过期行（本行日期落后于全表最新日）不藏、只退后：品名压灰 + 标出自己那天，
          让「这行不是今天的价」一眼可见，而不是拿旧价冒充当天。 */}
      <span className="flex min-w-0 items-baseline gap-2">
        <span
          className={`truncate text-sm font-medium ${
            row.stale ? "text-muted-foreground" : "text-foreground"
          }`}
        >
          {row.name}
        </span>
        {row.stale ? (
          <span className="text-muted-foreground/70 shrink-0 text-xs tabular-nums">
            {row.quoteDate.slice(5)}
          </span>
        ) : null}
      </span>
      {/* 板块用 outline Badge 标，同原版 Store 列的 Flagship/Standard/Outlet：
          分类靠标签，不靠色相，颜色留给涨跌这一个轴。单位并在这里，
          省掉一整列重复的「元/吨」。 */}
      <span className="flex min-w-0 items-center gap-1.5">
        <Badge variant="outline" className="shrink-0">
          {row.category}
        </Badge>
        <span className="text-muted-foreground shrink-0 text-xs">
          {row.unit}
        </span>
        {range ? (
          <span className="text-muted-foreground/70 truncate text-xs tabular-nums">
            14 日 {range}
          </span>
        ) : null}
      </span>
    </div>
  )
}

function NumberCell({
  value,
  strong,
  muted,
  whole,
}: {
  value: number
  strong?: boolean
  muted?: boolean
  /** 吨数取整，报价保留一位（期货有 659.5 这种）。 */
  whole?: boolean
}): ReactNode {
  return (
    <span
      className={
        strong
          ? "text-foreground block text-end text-sm font-semibold tabular-nums"
          : muted
            ? "text-muted-foreground block text-end text-sm tabular-nums"
            : "text-foreground block text-end text-sm tabular-nums"
      }
    >
      {amount(value, whole)}
    </span>
  )
}

export const quoteColumns: ColumnDef<DataGridFeatures, QuoteRow>[] = [
  {
    accessorFn: (row) => row.name,
    id: "name",
    header: ({ column }) => (
      <DataGridColumnHeader title="品名 / 板块" column={column} />
    ),
    cell: ({ row }) => <NameCell row={row.original} />,
    size: 268,
    minSize: 200,
    enableSorting: true,
    enableHiding: false,
    // 余量给品名列：宽屏下副行有「14 日区间」撑着，不会空一截；
    // 走势列因此固定宽度，超宽屏也不会把迷你线拉成一条面条。
    meta: { headerClassName: SEP, cellClassName: SEP, autoSize: true },
  },
  {
    // 库存速览是吨数，标题也得跟着改，否则「今日价」读在吨数上是错的。
    accessorFn: (row) => row.price,
    id: "price",
    header: ({ column }) => (
      <DataGridColumnHeader title="今日" column={column} />
    ),
    cell: ({ row }) => (
      <NumberCell
        value={row.original.price}
        strong
        whole={row.original.unit === "吨"}
      />
    ),
    size: 104,
    enableSorting: true,
    meta: {
      headerClassName: `text-end ${SEP}`,
      cellClassName: `text-end ${SEP}`,
    },
  },
  {
    accessorFn: (row) => row.prev,
    id: "prev",
    header: ({ column }) => (
      <DataGridColumnHeader title="昨日" column={column} />
    ),
    cell: ({ row }) => {
      // 没有可信的前一交易日（首日同步 / 停更太久）就留空，不拿今日价冒充昨日。
      if (!row.original.hasPrev)
        return <span className="text-muted-foreground block text-end">—</span>
      return (
        <NumberCell
          value={row.original.prev}
          muted
          whole={row.original.unit === "吨"}
        />
      )
    },
    size: 104,
    enableSorting: true,
    meta: {
      headerClassName: `text-end ${SEP}`,
      cellClassName: `text-end ${SEP}`,
    },
  },
  {
    // 涨跌额与涨跌幅合成一列双行，同原版 YoY 列（上行百分比、下行金额）：
    // 一件事的两个量放一列，右侧省出宽度给走势线。
    accessorFn: (row) => row.delta,
    id: "delta",
    header: ({ column }) => (
      <DataGridColumnHeader title="涨跌 / 涨跌幅" column={column} />
    ),
    cell: ({ row }) => {
      const { delta, pct, unit, trend, hasPrev, stale } = row.original
      const flat = directionOf(delta) === "flat"
      const quoted = trend.length > 0
      // 底色看幅度，不看有没有轨迹：库存行没有 14 日线，但一天进出上千吨
      // 才是最该被看见的，不能被 quoted 挡掉。
      const step = fillStepOf(pct)
      // 过期行不铺底色：旧价的涨跌不该用整格高亮抢当天的注意力。
      const fill = flat || stale
        ? ""
        : delta > 0
          ? FILL_UP[step]
          : FILL_DOWN[step]
      const text = flat || stale ? TEXT_FLAT : delta > 0 ? TEXT_UP : TEXT_DOWN
      return (
        <div
          className={`absolute inset-0 flex flex-col items-end justify-center px-3 leading-tight ${fill}`}
        >
          <span
            className={`flex items-center gap-1 text-sm font-semibold tabular-nums ${text}`}
          >
            {!hasPrev ? (
              "—"
            ) : flat ? (
              unit === "吨" ? (
                "0"
              ) : (
                "持平"
              )
            ) : (
              <>
                <Tri up={delta > 0} />
                <span>
                  {delta > 0 ? "+" : "−"}
                  {amount(Math.abs(delta), unit === "吨")}
                </span>
              </>
            )}
          </span>
          <span className={`text-xs tabular-nums ${text} opacity-80`}>
            {!hasPrev || !quoted
              ? "—"
              : `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct).toFixed(2)}%`}
          </span>
        </div>
      )
    },
    size: 116,
    enableSorting: true,
    meta: {
      headerClassName: `text-end ${SEP}`,
      cellClassName: "relative p-0",
    },
  },
  {
    // 「比近两周均价高还是低」：比单日涨跌更能说明现在贵不贵，
    // 也把宽屏上多出来的横向空间用掉（原版不空是因为它有九列）。
    accessorFn: (row) => vsAvgOf(row) ?? Number.NEGATIVE_INFINITY,
    id: "vsAvg",
    header: ({ column }) => (
      <DataGridColumnHeader title="较 14 日均" column={column} />
    ),
    cell: ({ row }) => {
      const vsAvg = vsAvgOf(row.original)
      if (vsAvg === null)
        return <span className="text-muted-foreground block text-end">—</span>
      const up = vsAvg > 0.05
      const down = vsAvg < -0.05
      // 过期行跟着整行退后，不在这里单独抢色（否则灰行里一根红字很跳）。
      const tone = row.original.stale
        ? TEXT_FLAT
        : down
          ? TEXT_DOWN
          : up
            ? TEXT_UP
            : TEXT_FLAT
      return (
        <span className={`flex items-center justify-end gap-1 ${tone}`}>
          <Tri up={up} />
          <span className="text-sm tabular-nums">
            {up ? "+" : down ? "−" : ""}
            {Math.abs(vsAvg).toFixed(1)}%
          </span>
        </span>
      )
    },
    size: 124,
    enableSorting: true,
    meta: {
      headerClassName: `text-end ${SEP}`,
      cellClassName: `text-end ${SEP}`,
    },
  },
  {
    accessorFn: (row) => row.trend.length,
    id: "trend",
    header: ({ column }) => (
      <DataGridColumnHeader title="近 14 日走势" column={column} />
    ),
    cell: ({ row }) => {
      const { trend, delta } = row.original
      // 库存速览没有日线报价，积不出轨迹；留「—」比写「积累中」准确。
      if (trend.length < 2)
        return (
          <span className="text-muted-foreground/60 block text-xs">—</span>
        )
      // 线的红绿跟同一行的涨跌读数一致（红字配红线），平盘走中性灰：
      // 若改用「趋势首尾」判色，铜这种今日涨、14 日跌的行会变成红数字配绿线，
      // 两处打架比原来的误导更糟。
      const direction = directionOf(delta)
      return (
        <span className="block h-7 w-full">
          <Sparkline
            values={trend}
            up={direction === "up"}
            flat={direction === "flat"}
          />
        </span>
      )
    },
    size: 176,
    enableSorting: false,
    // 与品名列一起分摊宽屏余量：只给一列，那一列就会空出一大截。
    meta: { autoSize: true },
  },
]
