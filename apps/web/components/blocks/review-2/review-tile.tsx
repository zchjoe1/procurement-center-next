import { Badge } from "@/components/reui/badge"
import { Rating } from "@/components/reui/rating"
import { cn } from "cn"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { IconPlaceholder } from "./icon-placeholder"

import { ECOMMERCE_LINK_CLASS_NAME, type Review } from "./data"

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase()
}

export function ReviewTile({ review }: { review: Review }) {
  return (
    <article className="flex flex-col gap-5">
      {/* Author header */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Avatar size="default">
          <AvatarImage src={review.authorAvatar} alt={review.author} />
          <AvatarFallback className="bg-muted text-foreground text-xs font-medium">
            {initials(review.author)}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <a
              href={review.authorHref}
              aria-label={`View reviews by ${review.author}`}
              className={cn(
                "text-foreground text-sm font-semibold",
                ECOMMERCE_LINK_CLASS_NAME
              )}
            >
              {review.author}
            </a>
            {review.verified ? (
              <Badge variant="success-light" radius="full">
                <IconPlaceholder
                  lucide="BadgeCheckIcon"
                  tabler="IconRosetteDiscountCheck"
                  hugeicons="CheckmarkBadge01Icon"
                  phosphor="SealCheckIcon"
                  remixicon="RiVerifiedBadgeLine"
                  className="size-3"
                  aria-hidden="true"
                />
                已填报
              </Badge>
            ) : null}
          </div>
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <Rating rating={review.rating} size="sm" />
            <span className="text-foreground font-medium tabular-nums">
              {review.rating.toFixed(1)}
            </span>
            <span
              aria-hidden="true"
              className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"
            />
            <span>{review.variant}</span>
            <span
              aria-hidden="true"
              className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"
            />
            <span>{review.postedAt}</span>
          </div>
        </div>
      </header>

      {/* Title */}
      <blockquote className="text-foreground text-sm leading-snug font-semibold tracking-tight text-balance">
        &ldquo;{review.title}&rdquo;
      </blockquote>

      {/* Body */}
      <p className="text-foreground/85 text-sm leading-relaxed text-pretty">
        {review.body}
      </p>

      {/* Helpful counter */}
      <footer className="flex items-center gap-2 text-xs">
        <button
          type="button"
          aria-label={`${review.author} 的行情正文`}
          className="text-muted-foreground hover:text-primary inline-flex items-center gap-1.5 transition-colors"
        >
          <IconPlaceholder
            lucide="ThumbsUpIcon"
            tabler="IconThumbUp"
            hugeicons="ThumbsUpIcon"
            phosphor="ThumbsUpIcon"
            remixicon="RiThumbUpLine"
            className="size-3.5"
            aria-hidden="true"
          />
          <span>
            <span className="text-foreground font-medium tabular-nums">
              {review.helpful}
            </span>{" "}
            字行情
          </span>
        </button>
      </footer>
    </article>
  )
}