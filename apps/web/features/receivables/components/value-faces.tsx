import { type ReactNode } from "react"
import { Badge, type BadgeProps } from "@/components/reui/badge"
import { IconTile } from "@/components/reui/icon-tile"
import { cn } from "cn"

import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"

import {
  CURRENCIES,
  CUSTOMER_ICONS,
  CUSTOMER_TINTS,
  CUSTOMERS,
  METHOD_LABELS,
  OWNERS,
  WORK_ICONS,
  type CurrencyCode,
  type CustomerId,
  type Invoice,
  type OwnerId,
  type PaymentMethod,
  type Person,
  type Presence,
} from "./data"
import { UI_ICONS } from "./icons"
import {
  statusLabel,
  statusOf,
  toneOf,
  type Status,
  type Tone,
} from "./invoice-math"

/** Trims a label to its cap height, so items-center centres the letters. */
export const CAP_BOX = "[text-box:trim-both_cap_alphabetic]"
/** CAP_BOX that still ellipsizes, clipping only sideways. */
export const CAP_TRUNCATE = `${CAP_BOX} overflow-x-clip text-ellipsis whitespace-nowrap`

/** Field labels one line tall, 12px, as reui.io draws the block. The
 *  installed FieldLabel passes `leading-snug` to its Label, and through cn()
 *  that outranks the Label's own `leading-none`, so every label came out
 *  17px and each field 5px taller than the block's. Set on the container of
 *  a form: the invoice form and the action popovers. */
export const FIELD_LABEL_LINE = "[&_[data-slot=field-label]]:leading-none"

// ── People ──

const initialsOf = (name: string) =>
  name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)

// With a photo coming, the initials wait: Base UI otherwise renders them on
// the server and swaps in the photo once it loads, so each load flashed
// initials first. As every other page of Margin does.
const FALLBACK_DELAY = 600

const PRESENCE: Record<Presence, { dot: string; label: string }> = {
  online: { dot: "bg-success", label: "Online" },
  away: { dot: "bg-warning", label: "Away" },
  offline: { dot: "bg-muted-foreground", label: "Offline" },
}

export function PersonAvatar({
  person,
  size = "sm",
  presence = false,
  className,
}: {
  person: Person
  size?: "sm" | "default"
  /** Shows whether an owner is around now, as a dot on the face. */
  presence?: boolean
  className?: string
}) {
  const state = presence && person.presence ? PRESENCE[person.presence] : null
  return (
    <Avatar size={size} className={cn("shrink-0", className)}>
      <AvatarImage src={person.avatar} alt="" />
      <AvatarFallback delay={person.avatar ? FALLBACK_DELAY : undefined}>
        {initialsOf(person.name)}
      </AvatarFallback>
      {state ? (
        <AvatarBadge
          className={cn(
            "ring-background group-data-[size=default]/avatar:size-2",
            state.dot
          )}
        >
          <span className="sr-only">{state.label}</span>
        </AvatarBadge>
      ) : null}
    </Avatar>
  )
}

/** Avatar and name, with a role or an email under it when given. */
export function PersonFace({
  person,
  meta,
  plain = false,
}: {
  person: Person
  meta?: ReactNode
  /** Untrimmed text, for select items that size by their line. */
  plain?: boolean
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <PersonAvatar person={person} size={meta ? "default" : "sm"} />
      <span className="flex min-w-0 flex-col gap-0.5">
        {/* Over a second line both keep their line boxes, so the pair has
            its breath and centres on the face, the name at the row's 14px;
            alone, in a select's value or its list, the name is trimmed and
            takes the field's 12px. */}
        <span
          className={cn(
            "text-foreground",
            meta && "text-sm",
            plain || meta ? "truncate" : CAP_TRUNCATE
          )}
        >
          {person.name}
        </span>
        {meta ? (
          <span className="truncate text-xs text-muted-foreground">{meta}</span>
        ) : null}
      </span>
    </span>
  )
}

export const OwnerFace = ({
  ownerId,
  plain,
}: {
  ownerId: OwnerId
  plain?: boolean
}) => <PersonFace person={OWNERS[ownerId]} plain={plain} />

// ── Customers ──

/** The customer's glyph on IconTile's soft tile, as ReUI's c-icon-tile-15
 *  composes it: the variant draws its ring, inner border and fill from
 *  currentColor, so the customer's one text colour class tints the whole tile
 *  and it takes no classes of its own (as on Budgets' health cards). */
export function CustomerMark({
  customerId,
  size = "sm",
}: {
  customerId: CustomerId
  size?: "xs" | "sm" | "default"
}) {
  return (
    <IconTile
      variant="soft"
      size={size}
      className={CUSTOMER_TINTS[customerId]}
      aria-hidden="true"
    >
      {CUSTOMER_ICONS[customerId]}
    </IconTile>
  )
}

/** What an invoice bills, on the same soft tile in its customer's tint. */
export function WorkMark({
  invoice,
  size = "sm",
}: {
  invoice: Invoice
  size?: "xs" | "sm" | "default"
}) {
  return (
    <IconTile
      variant="soft"
      size={size}
      className={CUSTOMER_TINTS[invoice.customerId]}
      aria-hidden="true"
    >
      {WORK_ICONS[invoice.work]}
    </IconTile>
  )
}

export function CustomerFace({
  customerId,
  plain = false,
}: {
  customerId: CustomerId
  plain?: boolean
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <CustomerMark customerId={customerId} size="xs" />
      <span className={plain ? "truncate" : CAP_TRUNCATE}>
        {CUSTOMERS[customerId].name}
      </span>
    </span>
  )
}

// ── Currency ──

function CurrencyFlag({ code }: { code: CurrencyCode }) {
  return (
    // A 16px SVG from flagcdn.com: next/image has nothing to optimise in it.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://flagcdn.com/${CURRENCIES[code].flag}.svg`}
      alt=""
      width={16}
      height={16}
      loading="lazy"
      decoding="async"
      className="size-4 shrink-0 rounded-full object-cover"
    />
  )
}

/** The flag and the ISO code; the name too where there is room. */
export function CurrencyFace({
  code,
  named = false,
}: {
  code: CurrencyCode
  named?: boolean
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <CurrencyFlag code={code} />
      <span className={cn("tabular-nums", CAP_BOX)}>{code}</span>
      {named ? (
        <span className={cn("text-muted-foreground", CAP_TRUNCATE)}>
          {CURRENCIES[code].label}
        </span>
      ) : null}
    </span>
  )
}

// ── Payment methods ──

const METHOD_ICONS: Record<PaymentMethod, ReactNode> = {
  bank: UI_ICONS.bank,
  card: UI_ICONS.card,
  check: UI_ICONS.paperCheck,
}

export function MethodFace({ method }: { method: PaymentMethod }) {
  return (
    <span className="flex min-w-0 items-center gap-2 [&_svg]:size-4 [&_svg]:shrink-0">
      <span className="flex text-muted-foreground">{METHOD_ICONS[method]}</span>
      <span className={CAP_TRUNCATE}>{METHOD_LABELS[method]}</span>
    </span>
  )
}

// ── Status and tone ──

/** The info hue's light badge reads too faint on dark; this lifts its ink. */
export const INFO_INK =
  "dark:text-[color-mix(in_oklab,var(--color-info),white_40%)]"

/** The aging scale's badge: a variant, plus its own fill where no Badge
 *  variant carries the hue. Written out so Tailwind keeps them. */
export const TONE_CLASS: Record<
  Tone,
  { badge: BadgeProps["variant"]; badgeClass?: string }
> = {
  current: {
    badge: "outline",
    badgeClass:
      "border-blue-500/25 bg-blue-500/8 text-blue-700 dark:text-blue-400",
  },
  late: { badge: "warning-light" },
  overdue: { badge: "destructive-light" },
  disputed: { badge: "info-light", badgeClass: INFO_INK },
  collections: { badge: "secondary" },
  paid: { badge: "success-light" },
  muted: { badge: "outline" },
}

/** Void and written off read apart from a plain outline draft. */
const STATUS_BADGE: Partial<Record<Status, BadgeProps["variant"]>> = {
  draft: "outline",
  void: "secondary",
  writtenOff: "invert-light",
}

/** Promises share the timeline's teal, apart from the aging tones. */
export const PROMISE_BADGE =
  "border-teal-500/25 bg-teal-500/10 text-teal-700 dark:border-teal-400/25 dark:bg-teal-400/15 dark:text-teal-400"

/** One glyph per status; past 30 days late runs hot. */
function statusIconOf(invoice: Invoice) {
  const status = statusOf(invoice)
  switch (status) {
    case "late":
      return toneOf(invoice) === "overdue" ? UI_ICONS.flame : UI_ICONS.warning
    case "due":
      return UI_ICONS.clock
    case "disputed":
      return UI_ICONS.pause
    case "draft":
      return UI_ICONS.draft
    case "paid":
      return UI_ICONS.check
    case "void":
      return UI_ICONS.void
    case "writtenOff":
      return UI_ICONS.writeOff
    case "collections":
      return UI_ICONS.collections
  }
}

/** The status word; in the grid it leads with its glyph. */
export function StatusBadge({
  invoice,
  icon = false,
}: {
  invoice: Invoice
  icon?: boolean
}) {
  const status = statusOf(invoice)
  const tone = TONE_CLASS[toneOf(invoice)]
  return (
    <Badge
      variant={STATUS_BADGE[status] ?? tone.badge}
      className={cn(
        "shrink-0 tabular-nums",
        !STATUS_BADGE[status] && tone.badgeClass
      )}
    >
      {icon ? statusIconOf(invoice) : null}
      <span className={CAP_BOX}>{statusLabel(invoice)}</span>
    </Badge>
  )
}

// ── Confidence ──

const SIGNAL_FILL = {
  3: "bg-success",
  2: "bg-warning",
  1: "bg-destructive",
} as const

/** Three rising bars; how many are lit says how sure the pay day is. */
export function Signal({ level }: { level: 1 | 2 | 3 }) {
  return (
    <span aria-hidden="true" className="flex h-3 shrink-0 items-end gap-0.5">
      {[1, 2, 3].map((bar) => (
        <span
          key={bar}
          className={cn(
            "w-0.75 rounded-full",
            bar === 1 ? "h-1.5" : bar === 2 ? "h-2.25" : "h-3",
            bar <= level ? SIGNAL_FILL[level] : "bg-muted-foreground/25"
          )}
        />
      ))}
    </span>
  )
}

// ── Small pieces ──

/** A small dot between rendered segments, never a typed glyph. */
export function DotSeparator({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-1 shrink-0 rounded-full bg-muted-foreground/40",
        className
      )}
    />
  )
}

/** One row of a dark tooltip: a tone dot, what it is, the figure. */
export function TipRow({
  dot,
  label,
  value,
}: {
  dot: string
  label: string
  value: string
}) {
  return (
    <span className="flex items-center gap-2">
      <span className={cn("size-2 shrink-0 rounded-full", dot)} />
      <span className="flex-1 opacity-70">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </span>
  )
}

/** The grid's empty, no-results and failed states share one shape. */
export function StateMessage({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <Empty className="py-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        {/* The grid's empty cell mutes its text; the title takes its weight back. */}
        <EmptyTitle className="text-foreground">{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  )
}
