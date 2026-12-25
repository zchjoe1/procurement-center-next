"use client"

import { useState } from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import { Button } from "@/components/ui/button"

import {
  WEEKLY_REVIEWS,
  WEEKLY_TOPICS,
  type Product,
  type Review,
  type SentimentTopic,
} from "./data"
import { ReviewTile } from "./review-tile"

export function Reviews({
  topics = WEEKLY_TOPICS,
  reviews = WEEKLY_REVIEWS,
}: {
  product?: Product
  topics?: SentimentTopic[]
  reviews?: Review[]
} = {}) {
  const [activeTopic, setActiveTopic] = useState<string>("all")
  const activeLabel = topics.find((t) => t.id === activeTopic)?.label
  const visible =
    activeTopic === "all" || !activeLabel
      ? reviews
      : reviews.filter((r) => r.variant.startsWith(`${activeLabel} · `))

  function exportCsv() {
    const head = ["材料", "品类与价格", "发布日期", "行情摘要", "正文"]
    const rows = visible.map((r) => [
      r.author,
      r.variant,
      r.postedAt,
      r.title,
      r.body,
    ])
    const csv =
      "\uFEFF" +
      [head, ...rows]
        .map((cols) =>
          cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")
        )
        .join("\r\n")
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" })
    )
    const a = document.createElement("a")
    a.href = url
    a.download = "采购周报.csv"
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <section
      aria-labelledby="reviews-heading"
      className="w-full py-10 md:py-14"
    >
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-muted-foreground text-xs font-medium tracking-[0.22em] uppercase">
            采购周报
          </span>
          <h2
            id="reviews-heading"
            className="text-foreground text-2xl font-semibold tracking-tight md:text-[28px] md:leading-tight"
          >
            本周材料行情与趋势
          </h2>
          <div className="text-muted-foreground text-sm">
            <span className="text-foreground font-medium tabular-nums">
              {reviews.length}
            </span>{" "}
            项材料
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={exportCsv}
        >
          导出周报
        </Button>
      </header>

      {/* Sentiment topic chips */}
      <div
        role="tablist"
        aria-label="按品类筛选材料"
        className="mt-6 flex flex-wrap items-center gap-2 md:mt-8"
      >
        {topics.map((topic) => {
          const isActive = topic.id === activeTopic
          return (
            <Badge
              key={topic.id}
              variant={isActive ? "invert" : "outline"}
              radius="full"
              className={cn(
                "h-auto cursor-pointer gap-1.5 px-3.5 py-1.5 text-xs transition-colors",
                !isActive && "hover:bg-muted"
              )}
              render={
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTopic(topic.id)}
                />
              }
            >
              <span>{topic.label}</span>
              <span
                className={cn(
                  "tabular-nums",
                  isActive ? "opacity-70" : "text-muted-foreground"
                )}
              >
                {topic.percent}
              </span>
            </Badge>
          )
        })}
      </div>

      {/* Review grid */}
      {visible.length === 0 ? (
        <p className="text-muted-foreground mt-8 text-sm md:mt-10">
          该品类本周暂无行情条目
        </p>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-8 sm:grid-cols-2 md:mt-10 md:gap-x-12 md:gap-y-10 xl:grid-cols-3 xl:gap-x-8">
          {visible.map((review) => (
            <ReviewTile key={review.id} review={review} />
          ))}
        </div>
      )}

    </section>
  )
}