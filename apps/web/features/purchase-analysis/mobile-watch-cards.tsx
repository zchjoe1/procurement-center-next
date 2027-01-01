"use client"

// 手机端「重点材料盯盘」卡片：承接 640px 宽表在窄屏放不下的 6 列，
// 与库存 / 台账 / 质量批次卡同款外壳（Card + 浅灰数据面板 + 直角令牌）。
// 涨跌徽章、历史分位色带与桌面表共用同一套函数，口径与配色零分歧。
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/reui/progress"

import type { PriceWatchRow } from "@/lib/price-trend"

import {
  fmtPrice,
  PCT_BAR,
  pctBand,
  PriceDelta,
} from "./price-trend-view"

export function MobileWatchCards({
  rows,
  onOpen,
  emptyMessage,
}: {
  rows: PriceWatchRow[]
  onOpen: (name: string) => void
  emptyMessage?: string
}) {
  if (rows.length === 0) {
    return <div className="py-4 text-center text-sm text-muted-foreground">{emptyMessage}</div>
  }

  return (
    <div className="flex flex-col gap-3 py-3">
      {rows.map((row) => {
        const band = pctBand(row.pct)
        return (
          <Button
            key={row.name}
            variant="ghost"
            type="button"
            onClick={() => onOpen(row.name)}
            className="block h-auto w-full shrink rounded-sm border-0 bg-transparent p-0 text-left font-normal whitespace-normal outline-none hover:bg-transparent focus-visible:ring-2 focus-visible:ring-ring/30 active:not-aria-[haspopup]:translate-y-0"
          >
            <Card size="sm" className="w-full transition-colors hover:bg-muted/30">
              <CardHeader>
                <CardTitle
                  className="min-w-0 line-clamp-2 whitespace-normal"
                  title={row.name}
                >
                  {row.name}
                </CardTitle>
                <CardDescription className="truncate">
                  {row.category}
                </CardDescription>
                <CardAction>
                  <PriceDelta value={row.mom} className="shrink-0" />
                </CardAction>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">最新价 元/吨</div>
                    <div className="truncate text-sm font-medium tabular-nums text-foreground">
                      {fmtPrice(row.price)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">同比</div>
                    <div className="mt-0.5">
                      <PriceDelta value={row.yoy} />
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="shrink-0">历史分位</span>
                  {row.pct == null ? (
                    <span className="tabular-nums">—</span>
                  ) : (
                    <div className="flex items-center gap-2">
                      <div className="bg-muted h-1 w-20 overflow-hidden rounded-md">
                        <Progress
                          value={row.pct}
                          aria-label={`${row.name} 历史分位`}
                          className={`h-full rounded-md ${band ? PCT_BAR[band] : ""}`}
                        />
                      </div>
                      <span className="w-9 text-right text-xs tabular-nums">
                        {row.pct}%
                      </span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </Button>
        )
      })}
    </div>
  )
}
