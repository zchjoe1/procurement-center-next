"use client"

/**
 * 日报手机端板块分卡列表（借鉴导出图版式，与桌面/导出图口径同源）：
 * 按板块分卡，每卡五列固定对齐（品名/今日/昨日/涨跌/趋势图），
 * 库存板块换「增减/可用天数」；趋势线红涨绿跌 + 淡面积，与同一行涨跌色一致。
 * 桌面端仍走原六列表，这里只在 <640 替换 DataGridScrollArea 的内容。
 */
import { Badge } from "@/components/reui/badge"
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

const COLS_QUOTE = "29% 18% 17% 19% 17%"
const COLS_INV = "34% 17% 16% 16% 17%"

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

  return (
    <Frame className="gap-0 overflow-hidden bg-card px-0 py-0">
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
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          {(isInv ? COLS_INV : COLS_QUOTE)
            .split(" ")
            .map((width, index) => (
              <col key={`${width}-${index}`} style={{ width }} />
            ))}
        </colgroup>
        <thead>
          <tr className="border-y border-border/60 bg-muted/40 text-[10px] text-muted-foreground">
            {["品名", "今日", "昨日", changeHeader, lastHeader].map((label, index) => (
              <th
                key={label}
                className={`px-1 py-1 font-normal whitespace-nowrap ${
                  index === 0
                    ? "text-start ps-2.5"
                    : index === 4
                      ? "text-end pe-2"
                      : "text-end"
                }`}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const rowWhole = row.unit === "吨"
            const isTransit = /在途|未发/.test(row.name)
            const changeDir: "up" | "down" | "flat" = isFut
              ? !row.hasPrev || Math.abs(row.pct) < 0.005
                ? "flat"
                : row.pct > 0
                  ? "up"
                  : "down"
              : row.hasPrev
                ? directionOf(row.delta)
                : "flat"
            const changeText = !row.hasPrev || changeDir === "flat"
              ? "—"
              : isFut
                ? `${Math.abs(row.pct).toFixed(2)}%`
                : amount(Math.abs(row.delta), rowWhole)
            const badgeVariant =
              changeDir === "up"
                ? "destructive-light"
                : changeDir === "down"
                  ? "success-light"
                  : "secondary"
            const lineTone =
              changeDir === "up"
                ? "text-destructive"
                : changeDir === "down"
                  ? "text-success"
                  : "text-muted-foreground/45"
            const days =
              isInv && !isTransit && row.dailyUseT !== null && row.dailyUseT > 0
                ? (row.price / row.dailyUseT).toFixed(1)
                : null

            return (
              <tr key={row.id} className="border-t border-border/60">
                <td className="px-2.5 py-1.5">
                  <span
                    className={`block truncate text-xs ${
                      row.stale ? "text-muted-foreground" : "text-foreground"
                    }`}
                  >
                    {row.name}
                  </span>
                </td>
                <td
                  className={`px-1 py-1.5 text-end text-[13px] font-semibold tabular-nums ${
                    row.stale ? "text-muted-foreground" : "text-foreground"
                  }`}
                >
                  {amount(row.price, rowWhole)}
                </td>
                <td className="text-muted-foreground px-1 py-1.5 text-end text-[11px] tabular-nums">
                  {row.hasPrev ? amount(row.prev, rowWhole) : "—"}
                </td>
                <td className="px-1 py-1.5 text-end">
                  <Badge variant={badgeVariant} className="min-w-12 justify-center gap-0.5 px-1 py-0.5 text-[10px]">
                    {changeDir === "up" ? "▲" : changeDir === "down" ? "▼" : null}
                    {changeText}
                  </Badge>
                </td>
                <td className="py-1.5 ps-1 pe-2 text-end">
                  {isInv ? (
                    days !== null ? (
                      <span className="tabular-nums text-success text-[11px] whitespace-nowrap">
                        {days} 天
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-[11px]">—</span>
                    )
                  ) : (
                    <div className="ms-auto h-5 w-12">
                      <TrendLine values={row.trend} tone={lineTone} />
                    </div>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Frame>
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
