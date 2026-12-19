import { Badge, type BadgeProps } from "@/components/reui/badge"
import { cn } from "cn"

import { Skeleton } from "@/components/ui/skeleton"

import { formatMoney, plural } from "./format"
import { CAP_BOX, CAP_TRUNCATE, INFO_INK } from "./value-faces"

interface CardTone {
  card: string
  dot: string
  ink: string
  badge: BadgeProps["variant"]
  /** The badge's own ink where its variant reads too faint. */
  badgeInk?: string
}

/** Each card in its lane's hue; written out so Tailwind keeps them. */
const CARD_TONES: Record<"warning" | "info" | "success" | "primary", CardTone> = {
  warning: {
    card: "border-warning/30 bg-warning/5 dark:bg-warning/8",
    dot: "bg-warning",
    ink: "text-warning-foreground dark:text-warning",
    badge: "warning-light",
  },
  info: {
    card: "border-info/30 bg-info/5 dark:bg-info/8",
    dot: "bg-info",
    ink: cn("text-info-foreground", INFO_INK),
    badge: "info-light",
    badgeInk: INFO_INK,
  },
  success: {
    card: "border-success/30 bg-success/5 dark:bg-success/8",
    dot: "bg-success",
    ink: "text-success-foreground dark:text-success",
    badge: "success-light",
  },
  primary: {
    card: "border-primary/30 bg-primary/5 dark:bg-primary/8",
    dot: "bg-primary",
    ink: "text-primary",
    badge: "primary-light",
  },
}

function SummaryCard({
  tone,
  title,
  amountUsd,
  count,
  note,
  loading,
}: {
  tone: keyof typeof CARD_TONES
  title: string
  amountUsd: number
  count: number
  note: string
  loading: boolean
}) {
  const style = CARD_TONES[tone]
  return (
    <section
      aria-label={title}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-(--frame-panel-radius) border p-3 pt-2",
        style.card
      )}
    >
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cn("size-2 shrink-0 rounded-full", style.dot)}
        />
        <h3 className="truncate text-sm font-medium text-foreground">
          {title}
        </h3>
        {loading ? (
          <Skeleton className="ms-auto h-5 w-16" />
        ) : (
          <Badge
            variant={style.badge}
            className={cn("ms-auto shrink-0 tabular-nums", style.badgeInk)}
          >
            <span className={CAP_BOX}>{plural(count, "invoice")}</span>
          </Badge>
        )}
      </div>
      {/* Figure and note trim to their ink. The badge row sits 8px from the
          top so the title's letters, not the badge's box, keep 12px there,
          and 8px under the row reads as 12px from title to figure. */}
      <div className="flex flex-col gap-2">
        {loading ? (
          <Skeleton className="h-4.5 w-28" />
        ) : (
          <span
            className={cn(
              // The Dashboard's KPI figure, 24px.
              "text-2xl font-semibold tracking-tight tabular-nums",
              CAP_BOX,
              style.ink
            )}
          >
            {formatMoney(amountUsd)}
          </span>
        )}
        {/* On the tint, muted ink takes a deeper shade to stay readable. */}
        <span className={cn("text-xs text-foreground/70", CAP_TRUNCATE)}>
          {note}
        </span>
      </div>
    </section>
  )
}

interface SummaryFigures {
  needs: { count: number; usd: number }
  waiting: { count: number; usd: number }
  expected: { count: number; usd: number }
  fourth: { count: number; usd: number }
}

export function SummaryCards({
  figures,
  loading,
}: {
  figures: SummaryFigures
  loading: boolean
}) {
  return (
    <div className="grid gap-3 px-(--frame-panel-header-px) pt-1 pb-3 sm:grid-cols-2 xl:grid-cols-4">
      <SummaryCard
        tone="success"
        title="现存量"
        amountUsd={figures.expected.usd}
        count={figures.expected.count}
        note="原材料现存总量"
        loading={loading}
      />
      <SummaryCard
        tone="warning"
        title="需补货"
        amountUsd={figures.needs.usd}
        count={figures.needs.count}
        note="低于安全库存的物料"
        loading={loading}
      />
      <SummaryCard
        tone="info"
        title="到货待检"
        amountUsd={figures.waiting.usd}
        count={figures.waiting.count}
        note="已到货待质检"
        loading={loading}
      />
      <SummaryCard
        tone="primary"
        title="出库数量"
        amountUsd={figures.fourth.usd}
        count={figures.fourth.count}
        note="本月出库总量"
        loading={loading}
      />
    </div>
  )
}
