import { useLayoutEffect, useRef, type ReactNode } from "react"
import { cn } from "cn"
import { useReducedMotion } from "motion/react"

import { monthName } from "./data"
import { formatEntry, formatPoints } from "./format"
import { EVENT_ICONS } from "./icons"
import { type FeedEvent } from "./ledger-feed"
import { EASE_OUT, GLIDE_MS } from "./plot-motion"
import { CAP_BOX, SeriesDot } from "./value-faces"

export type TickerItem = { seq: number; event: FeedEvent }

const TIMING: KeyframeAnimationOptions = {
  duration: GLIDE_MS,
  easing: `cubic-bezier(${EASE_OUT.join(", ")})`,
}

/** One posting: its face, what it was, and what it moved. */
function Item({
  glyph,
  label,
  amount,
}: {
  glyph: ReactNode
  label: string
  amount?: string
}) {
  return (
    <li className="flex h-5 shrink-0 items-center gap-1.5">
      <span className="flex size-4 items-center justify-center text-muted-foreground">
        {glyph}
      </span>
      <span className={cn(CAP_BOX, "text-muted-foreground")}>{label}</span>
      {amount ? (
        <span className={cn(CAP_BOX, "font-medium tabular-nums")}>
          {amount}
        </span>
      ) : null}
    </li>
  )
}

function itemOf({ seq, event }: TickerItem) {
  if (event.type === "entry")
    return (
      <Item
        key={seq}
        glyph={<SeriesDot series={event.line} />}
        label={event.account}
        amount={formatEntry(event.amount)}
      />
    )
  if (event.type === "reforecast")
    return (
      <Item
        key={seq}
        glyph={EVENT_ICONS.reforecast}
        label="重估预测"
        amount={formatPoints(event.change)}
      />
    )
  return (
    <Item
      key={seq}
      glyph={EVENT_ICONS.close}
      label={`${event.label ?? monthName(event.month)} closed`}
    />
  )
}

export function EntryTicker({ items }: { items: TickerItem[] }) {
  const list = useRef<HTMLUListElement>(null)
  const slide = useRef<{ animation: Animation; from: number } | null>(null)
  const newest = items[0]?.seq ?? -1
  const last = useRef(newest)
  const reduce = useReducedMotion()

  useLayoutEffect(() => {
    const node = list.current
    const before = last.current
    last.current = newest
    const first = node?.firstElementChild
    if (!node || !(first instanceof HTMLElement) || newest <= before) return
    if (reduce || document.visibilityState === "hidden") return
    // A slide still under way carries on from where it is, so a batch of
    // entries never jumps the row.
    const running =
      slide.current?.animation.playState === "running" ? slide.current : null
    const progress = running?.animation.effect?.getComputedTiming().progress
    const offset = running ? running.from * (1 - (progress ?? 1)) : 0
    running?.animation.cancel()
    const gap = Number.parseFloat(getComputedStyle(node).columnGap) || 0
    const from = offset - first.offsetWidth - gap
    const frames = [
      { transform: `translateX(${from}px)` },
      { transform: "none" },
    ]
    slide.current = { animation: node.animate(frames, TIMING), from }
    first.animate([{ opacity: 0 }, { opacity: 1 }], TIMING)
  }, [newest, reduce])

  return (
    <div className="h-5 min-w-0 flex-1 overflow-hidden">
      <ul
        ref={list}
        aria-label="最新库存变动"
        className="flex flex-wrap items-center gap-x-5 text-xs"
      >
        {items.length > 0 ? (
          items.map(itemOf)
        ) : (
          <Item glyph={null} label="等待第一条库存变动" />
        )}
      </ul>
    </div>
  )
}
