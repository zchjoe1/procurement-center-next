"use client"

/**
 * 日报手机端板块分卡列表（借鉴导出图版式，与桌面/导出图口径同源）：
 * 按板块分卡，每卡五列固定对齐（品名/今日/昨日/涨跌/趋势图），
 * 库存板块换「增减/可用天数」；趋势线红涨绿跌 + 淡面积，与同一行涨跌色一致。
 * 桌面端走原六列表，这里只在 <640 用 ReUI DataGrid 承载五列手机视图。
 */
import { useMemo } from "react"
import { useTable, type ColumnDef } from "@tanstack/react-table"

import { Badge } from "@/components/reui/badge"
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import { Frame, FrameHeader, FrameTitle } from "@/components/reui/frame"

import {
  GROUP_LABEL,
  GROUP_ORDER,
  GROUP_UNIT,
  directionOf,
  groupKeyOf,
  type QuoteGroupKey,
  type QuoteRow,
} from "./quote-data"

function amount(value: number, whole = false) {
  return value.toLocaleString("zh-CN", {
    maximumFractionDigits: whole || Number.isInteger(value) ? 0 : 1,
  })
}

function pctText(value: number) {
  if (Math.abs(value) < 0.005) return "0.00%"
  return `${value > 0 ? "+" : "−"}${Math.abs(value).toFixed(2)}%`
}

/** 归一化折线 + 淡面积，口径同桌面 Sparkline（方向与整行涨跌一致）。 */
function TrendLine({ values, tone }: { values: number[]; tone: string }) {
  if (values.length < 2) {
    return <span className="text-muted-foreground text-xs">—</span>
  }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 152
      const y = span === 0 ? 14 : 25 - ((value - min) / span) * 22
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(" ")
  return (
    <svg
      viewBox="0 0 152 28"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`size-full ${tone}`}
    >
      <polygon points={`0,28 ${points} 152,28`} fill="currentColor" fillOpacity={0.14} />
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Section({
  groupKey,
  rows,
}: {
  groupKey: QuoteGroupKey
  rows: QuoteRow[]
}) {
  const isInv = groupKey === "inv"
  const isFut = groupKey === "fut"
  const hasPrev = rows.some((row) => row.hasPrev)
  const quoted = rows.filter((row) => row.hasPrev && row.trend.length > 0)
  const avgPct = quoted.length
    ? quoted.reduce((sum, row) => sum + row.pct, 0) / quoted.length
    : 0
  const changeHeader = isInv ? "增减" : isFut ? "涨跌幅" : "涨跌额"
  const lastHeader = isInv ? "可用天数" : "趋势图"

  const columns = useMemo<ColumnDef<DataGridFeatures, QuoteRow>[]>(
    () => [
      {
        id: "name",
        header: () => "品名",
        cell: ({ row }) => (
          <span
            className={`block truncate text-xs ${
              row.original.stale ? "text-muted-foreground" : "text-foreground"
            }`}
          >
            {row.original.name}
          </span>
        ),
        enableSorting: false,
      },
      {
        id: "price",
        header: () => "今日",
        cell: ({ row }) => {
          const rowWhole = row.original.unit === "吨"
          return (
            <span
              className={`block text-end text-[13px] font-semibold tabular-nums ${
                row.original.stale ? "text-muted-foreground" : "text-foreground"
              }`}
            >
              {amount(row.original.price, rowWhole)}
            </span>
          )
        },
        enableSorting: false,
      },
      {
        id: "prev",
        header: () => "昨日",
        cell: ({ row }) => {
          const rowWhole = row.original.unit === "吨"
          return (
            <span className="text-muted-foreground block text-end text-[11px] tabular-nums">
              {row.original.hasPrev ? amount(row.original.prev, rowWhole) : "—"}
            </span>
          )
        },
        enableSorting: false,
      },
      {
        id: "change",
        header: () => changeHeader,
        cell: ({ row }) => {
          const item = row.original
          const changeDir: "up" | "down" | "flat" = isFut
            ? !item.hasPrev || Math.abs(item.pct) < 0.005
              ? "flat"
              : item.pct > 0
                ? "up"
                : "down"
            : item.hasPrev
              ? directionOf(item.delta)
              : "flat"
          const changeText =
            !item.hasPrev || changeDir === "flat"
              ? "—"
              : isFut
                ? `${Math.abs(item.pct).toFixed(2)}%`
                : amount(Math.abs(item.delta), item.unit === "吨")
          const badgeVariant =
            changeDir === "up"
              ? "destructive-light"
              : changeDir === "down"
                ? "success-light"
                : "secondary"
          return (
            <Badge
              variant={badgeVariant}
              className="min-w-12 justify-center gap-0.5 px-1 py-0.5 text-[10px]"
            >
              {changeDir === "up" ? "▲" : changeDir === "down" ? "▼" : null}
              {changeText}
            </Badge>
          )
        },
        enableSorting: false,
      },
      {
        id: "last",
        header: () => lastHeader,
        cell: ({ row }) => {
          const item = row.original
          const isTransit = /在途|未发/.test(item.name)
          const changeDir: "up" | "down" | "flat" = isFut
            ? !item.hasPrev || Math.abs(item.pct) < 0.005
              ? "flat"
              : item.pct > 0
                ? "up"
                : "down"
            : item.hasPrev
              ? directionOf(item.delta)
              : "flat"
          const lineTone =
            changeDir === "up"
              ? "text-destructive"
              : changeDir === "down"
                ? "text-success"
                : "text-muted-foreground/45"
          if (isInv) {
            const days =
              !isTransit && item.dailyUseT !== null && item.dailyUseT > 0
                ? (item.price / item.dailyUseT).toFixed(1)
                : null
            return days !== null ? (
              <span className="tabular-nums text-success text-[11px] whitespace-nowrap">
                {days} 天
              </span>
            ) : (
              <span className="text-muted-foreground text-[11px]">—</span>
            )
          }
          return (
            <div className="ms-auto h-5 w-12">
              <TrendLine values={item.trend} tone={lineTone} />
            </div>
          )
        },
        enableSorting: false,
      },
    ],
    [changeHeader, isFut, isInv, lastHeader]
  )

  const table = useTable({
    features: dataGridFeatures,
    data: rows,
    columns,
    getRowId: (row) => row.id,
  })

  return (
    <DataGrid
      table={table}
      recordCount={rows.length}
      tableLayout={{
        dense: true,
        columnsResizable: false,
        rowBorder: true,
        headerBorder: true,
        headerBackground: true,
      }}
    >
      <Frame
        data-mobile-quote-grid=""
        data-mobile-quote-cols={isInv ? "inv" : "quote"}
        className="gap-0 overflow-hidden bg-card px-0 py-0"
      >
        <FrameHeader className="flex-row items-center gap-1.5 px-2.5 pt-2 pb-1">
          <span aria-hidden="true" className="bg-primary size-1.5 shrink-0 rounded-full" />
          <FrameTitle className="text-xs font-medium text-foreground">
            {GROUP_LABEL[groupKey]}
          </FrameTitle>
          <span className="text-muted-foreground text-[10px]">
            {GROUP_UNIT[groupKey]}
          </span>
          <span className="flex-1" />
          {hasPrev ? (
            <Badge
              variant={
                avgPct > 0
                  ? "destructive-light"
                  : avgPct < 0
                    ? "success-light"
                    : "secondary"
              }
              className="px-1 py-0 text-[10px] font-normal tabular-nums"
            >
              均 {pctText(avgPct)}
            </Badge>
          ) : (
            <span className="text-muted-foreground text-[10px]">暂无昨日价</span>
          )}
        </FrameHeader>
        <DataGridTable />
      </Frame>
    </DataGrid>
  )
}

export function MobileQuoteList({ rows }: { rows: QuoteRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="text-muted-foreground px-4 py-10 text-center text-sm">
        没有符合条件的行情。请清空筛选或换个关键词。
      </p>
    )
  }

  return (
    <div aria-label="行情明细" className="flex flex-col gap-2 pb-2">
      {GROUP_ORDER.map((key) => {
        const own = rows.filter((row) => groupKeyOf(row) === key)
        return own.length > 0 ? (
          <Section key={key} groupKey={key} rows={own} />
        ) : null
      })}
    </div>
  )
}
