"use client"

import { useState } from "react"
import { Badge } from "@/components/reui/badge"
import { Rating } from "@/components/reui/rating"
import { cn } from "cn"

import { Button, buttonVariants } from "@/components/ui/button"

import {
  ECOMMERCE_LINK_CLASS_NAME,
  PRODUCT,
  REVIEWS,
  TOPICS,
  type Product,
  type Review,
  type SentimentTopic,
} from "./data"
import { ReviewTile } from "./review-tile"

export function Reviews({
  product = PRODUCT,
  topics = TOPICS,
  reviews = REVIEWS,
}: {
  product?: Product
  topics?: SentimentTopic[]
  reviews?: Review[]
} = {}) {
  const [activeTopic, setActiveTopic] = useState<string>("all")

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
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm">
            <Rating rating={product.rating} size="sm" />
            <span className="text-foreground font-medium tabular-nums">
              {product.rating.toFixed(1)}
            </span>
            <span
              aria-hidden="true"
              className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"
            />
            <a
              href={product.allReviewsHref}
              aria-label={`查看 ${product.reviewCount} 项材料的全部行情`}
              className={cn("text-muted-foreground", ECOMMERCE_LINK_CLASS_NAME)}
            >
              <span className="text-foreground font-medium tabular-nums">
                {product.reviewCount}
              </span>{" "}
              项材料
            </a>
          </div>
        </div>
        <Button type="button" variant="outline" size="sm" className="shrink-0">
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
      <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-8 sm:grid-cols-2 md:mt-10 md:gap-x-12 md:gap-y-10 xl:grid-cols-3 xl:gap-x-8">
        {reviews.map((review) => (
          <ReviewTile key={review.id} review={review} />
        ))}
      </div>

      {/* Footer CTA */}
      <div className="mt-10 flex flex-wrap items-center justify-center gap-4 md:mt-12">
        <a
          href={product.allReviewsHref}
          aria-label={`查看全部 ${product.reviewCount} 项材料`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          查看全部 {product.reviewCount} 项材料
        </a>
      </div>
    </section>
  )
}