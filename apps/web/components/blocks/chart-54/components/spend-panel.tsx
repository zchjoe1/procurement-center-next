import type { ReactNode } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Item } from "@/components/ui/item"

import type { CategoryKey, SortKey } from "./data"
import { formatShare, formatUsd, formatUse } from "./format"
import { BACK_ICON, UI_ICONS } from "./icons"
import {
  headroomOf,
  servicesOf,
  sortRows,
  statusOf,
  type Row,
  type Spend,
} from "./spend"
import {
  CAP_BOX,
  CAP_TRUNCATE,
  ChangeText,
  HeadroomText,
  SliceDot,
  STATUS_TEXT,
  StatusBadge,
} from "./value-faces"

/** Room for every category's row, so a category's few services leave the
 *  panel, and the card, at one height. */
const ROWS_HEIGHT = "min-h-60"
/** The list bleeds to the panel's edge, so a row's hover fill spans it while
 *  its text and columns keep the panel's spine. */
const BLEED = "-mx-2.5 px-2.5"
const ROW = "data-focus:bg-muted/50 h-10 gap-3 px-2.5"
/** Every figure column is one width, so both views line up. */
const FIGURE = "w-20 shrink-0 text-end whitespace-nowrap tabular-nums"
/** Holds the chevron's place where a row opens nothing. */
const OPEN_SLOT = "w-4 shrink-0"

/** Takes focus only when it is leaving with the view it sat in, and moves
 *  it without scrolling the clipped panel under the push. */
function takeFocus(node: HTMLElement | null) {
  const active = document.activeElement
  if (!node || active === node) return
  if (node.closest("[data-slot=frame-panel]")?.contains(active))
    node.focus({ preventScroll: true })
}

/** Spend against budget as one light bar on the border tone, a tick at the
 *  budget; spend past the tick runs on in red, the bar's only colour. */
function BurnBar({ cost, budget }: { cost: number; budget: number }) {
  const scale = Math.max(cost, budget)
  const over = Math.max(cost - budget, 0)
  const spent = ((cost - over) / scale) * 100
  return (
    // Track, fill and overspend are sibling marks on one line.
    <div
      role="img"
      aria-label={`${formatUsd(cost)} of ${formatUsd(budget)} budget`}
      className="relative flex h-4 items-center"
    >
      <span
        aria-hidden="true"
        className="bg-border absolute inset-x-0 h-1.5 rounded-full"
      />
      <span
        aria-hidden="true"
        className="bg-muted-foreground/40 absolute start-0 h-1.5 rounded-s-full"
        style={{ width: `${spent}%` }}
      />
      {over > 0 ? (
        <span
          aria-hidden="true"
          className="bg-destructive/85 absolute h-1.5 rounded-e-full"
          style={{ left: `${spent}%`, width: `${(over / scale) * 100}%` }}
        />
      ) : null}
      <span
        aria-hidden="true"
        className="bg-foreground/70 absolute h-3.5 w-0.5 -translate-x-1/2 rounded-full"
        style={{ left: `${(budget / scale) * 100}%` }}
      />
    </div>
  )
}

/** The panel's head: what is in view, its spend against budget, then how
 *  much of the budget is used and what is left, either side of one line. */
function Summary({
  lead,
  row,
}: {
  lead: ReactNode
  /** The open category, or the whole spend as one row. */
  row: Pick<Row, "cost" | "budget" | "change">
}) {
  const budget = row.budget ?? row.cost
  const use = row.cost / budget
  const status = statusOf(use)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-8 items-center justify-between gap-3">
        {lead}
        <ChangeText change={row.change} />
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl leading-none font-semibold tracking-tight tabular-nums">
          {formatUsd(row.cost)}
        </span>
        <span className="text-muted-foreground text-sm tabular-nums">
          {`计划 ${formatUsd(budget)}`}
        </span>
      </div>
      <BurnBar cost={row.cost} budget={budget} />
      <div className="text-muted-foreground flex h-4 items-center justify-between gap-3 text-xs">
        <span className={cn("tabular-nums", CAP_BOX)}>
          <span
            className={cn(
              "font-medium",
              status ? STATUS_TEXT[status] : "text-foreground"
            )}
          >
            {formatUse(use)}
          </span>{" "}
          已用
        </span>
        <HeadroomText headroom={budget - row.cost} />
      </div>
    </div>
  )
}

/** A narrow card drops the Left column; the badge still carries the state. */
const WIDE_ONLY = "@max-md/c54:hidden"

/** The list's column labels, on the same widths as its rows. */
function ListHead({
  name,
  figures,
}: {
  name: string
  figures: { label: string; wideOnly?: boolean }[]
}) {
  return (
    <div
      className={cn(
        "text-muted-foreground flex h-8 items-center gap-3 text-xs",
        BLEED
      )}
    >
      <span className={cn("flex-1", CAP_BOX)}>{name}</span>
      {figures.map((figure) => (
        <span
          key={figure.label}
          className={cn(FIGURE, figure.wideOnly && WIDE_ONLY, CAP_BOX)}
        >
          {figure.label}
        </span>
      ))}
      <span aria-hidden="true" className={OPEN_SLOT} />
    </div>
  )
}

/** A row's name: its dot, its label, then anything that trails it. */
function RowName({
  row,
  action,
  children,
}: {
  row: Row
  /** Read before the label, for a row that is a button. */
  action?: string
  children?: ReactNode
}) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2 text-sm font-medium">
      <SliceDot color={row.color} />
      <span className={CAP_TRUNCATE}>
        {action ? <span className="sr-only">{`${action} `}</span> : null}
        {row.label}
      </span>
      {children}
    </span>
  )
}

/** Every category against its budget, sorted to put what needs a look
 *  first; a row opens its category. */
export function CategoryWatch({
  spend,
  sort,
  spot,
  returnTo,
  onSpotChange,
  onOpen,
}: {
  spend: Spend
  sort: SortKey
  spot: string | null
  /** The category just closed, whose row takes focus back. */
  returnTo: CategoryKey | null
  onSpotChange: (key: string | null) => void
  onOpen: (category: CategoryKey) => void
}) {
  return (
    <div className="flex flex-col gap-4">
      <Summary
        lead={
          <span className="text-muted-foreground text-sm">
            <span className={CAP_BOX}>总实际金额</span>
          </span>
        }
        row={{
          cost: spend.total,
          budget: spend.budget,
          change: spend.total / spend.previous - 1,
        }}
      />
      <div className="flex flex-col">
        <ListHead
          name="类别"
          figures={[{ label: "实际" }, { label: "尚差", wideOnly: true }]}
        />
        <div className={cn("-mx-2.5 flex flex-col", ROWS_HEIGHT)}>
          {sortRows(spend.categories, sort).map((row) => {
            const status = statusOf(row.use)
            const left = headroomOf(row)
            return (
              <Item
                key={row.key}
                ref={row.key === returnTo ? takeFocus : undefined}
                render={<button type="button" />}
                size="xs"
                data-focus={spot === row.key ? "" : undefined}
                onPointerEnter={() => onSpotChange(row.key)}
                onPointerLeave={() => onSpotChange(null)}
                // Only a keyboard focus points at the rose; focus handed
                // back after a click stays quiet.
                onFocus={(event) => {
                  if (event.currentTarget.matches(":focus-visible"))
                    onSpotChange(row.key)
                }}
                onBlur={() => onSpotChange(null)}
                onClick={() => onOpen(row.category)}
                className={cn(
                  ROW,
                  "hover:bg-muted/50 cursor-pointer text-left"
                )}
              >
                <RowName row={row} action="展开">
                  {status ? <StatusBadge status={status} /> : null}
                </RowName>
                <span className={cn(FIGURE, "text-sm font-medium", CAP_BOX)}>
                  {formatUsd(row.cost)}
                </span>
                {/* What is left, signed: an overspend reads below zero. */}
                <span
                  className={cn(
                    FIGURE,
                    WIDE_ONLY,
                    "text-sm",
                    left < 0 ? STATUS_TEXT.over : "text-muted-foreground",
                    CAP_BOX
                  )}
                >
                  {formatUsd(left)}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "text-muted-foreground/70 flex [&_svg]:size-4",
                    OPEN_SLOT
                  )}
                >
                  {UI_ICONS.open}
                </span>
              </Item>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/** One category's services: what each costs and its share of the category. */
export function CategoryServices({
  spend,
  open,
  spot,
  onSpotChange,
  onBack,
}: {
  spend: Spend
  open: Row
  spot: string | null
  onSpotChange: (key: string | null) => void
  onBack: () => void
}) {
  const status = statusOf(open.use)
  return (
    <div className="flex flex-col gap-4">
      <Summary
        lead={
          <span className="flex min-w-0 items-center gap-1.5">
            {/* It takes the focus a picked row gives up. */}
            <Button
              ref={takeFocus}
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`${open.label} services, back to all categories`}
              onClick={onBack}
              className="-ms-2.5"
            >
              {BACK_ICON}
              <span className={CAP_BOX}>{open.label}</span>
            </Button>
            {status ? <StatusBadge status={status} /> : null}
          </span>
        }
        row={open}
      />
      <div className="flex flex-col">
        <ListHead
          name="物料"
          figures={[{ label: "实际" }, { label: "占比" }]}
        />
        <div className={cn("-mx-2.5 flex flex-col", ROWS_HEIGHT)}>
          {servicesOf(spend, open.category).map((row) => (
            <Item
              key={row.key}
              size="xs"
              data-focus={spot === row.key ? "" : undefined}
              onPointerEnter={() => onSpotChange(row.key)}
              onPointerLeave={() => onSpotChange(null)}
              className={ROW}
            >
              <RowName row={row} />
              <span className={cn(FIGURE, "text-sm font-medium", CAP_BOX)}>
                {formatUsd(row.cost)}
              </span>
              <span
                className={cn(FIGURE, "text-muted-foreground text-sm", CAP_BOX)}
              >
                {formatShare(row.share)}
              </span>
              <span aria-hidden="true" className={OPEN_SLOT} />
            </Item>
          ))}
        </div>
      </div>
    </div>
  )
}