"use client"

import { Badge } from "@/components/reui/badge"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"

import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { topCategories, type CategoryTrendDirection } from "./data"
import { TrendingUp, TrendingDown } from "lucide-react"

function CategoryTrendBadge({
  direction,
  value,
}: {
  direction: CategoryTrendDirection
  value: string
}) {
  const isUp = direction === "up"
  return (
    <Badge variant={isUp ? "success-light" : "destructive-light"}>
      {isUp ? (
        <TrendingUp aria-hidden="true" />
      ) : (
        <TrendingDown aria-hidden="true" />
      )}
      {value}
    </Badge>
  )
}

export function TopCategories() {
  return (
    <Frame dense className="h-full w-full">
      <FrameHeader className="flex-row items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <FrameTitle className="text-base font-semibold tracking-tight capitalize">
            采购品类构成
          </FrameTitle>
          <FrameDescription className="text-xs">
            本月采购金额排行
          </FrameDescription>
        </div>
        <Button variant="outline" size="sm">
          查看全部
        </Button>
      </FrameHeader>
      <FramePanel className="flex flex-1 flex-col p-0!">
        <ul className="flex flex-col">
          {topCategories.map((category, index) => (
            <li key={category.label}>
              <a
                href={category.href}
                aria-label={`查看${category.label}品类`}
                className="hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-ring/40 group flex items-center gap-2.5 px-4 py-3 transition-colors outline-none focus-visible:ring-2"
              >
                <div className="bg-muted relative shrink-0 overflow-hidden rounded-md">
                  <img
                    src={category.thumbnail}
                    alt=""
                    aria-hidden="true"
                    className="size-7 object-cover transition-transform duration-300 group-hover:scale-105"
                    loading="lazy"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-foreground group-hover:text-primary truncate text-sm leading-tight font-semibold transition-colors">
                    {category.label}
                  </p>
                  <p className="text-muted-foreground truncate text-xs leading-tight tabular-nums">
                    {category.value}
                    <span
                      className="bg-muted-foreground/40 mx-1.5 inline-block size-1 rounded-full align-middle"
                      aria-hidden="true"
                    />
                    {category.unitsSold.toLocaleString()} 笔
                  </p>
                </div>

                <CategoryTrendBadge
                  direction={category.trendDirection}
                  value={category.trend}
                />
              </a>
              {index < topCategories.length - 1 ? <Separator /> : null}
            </li>
          ))}
        </ul>
      </FramePanel>
    </Frame>
  )
}