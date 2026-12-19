import { type ReactNode } from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

import {
  ACTION_CONFIG,
  COUNTRY_NAME,
  MANAGED_LIST_LABEL,
  PERSON_BY_ID,
  VERDICT_CONFIG,
  type CountryCode,
  type LoggedVerdict,
  type ManagedListId,
  type PersonId,
  type RuleAction,
  type ServiceId,
} from "./data"
import { formatTime } from "./firewall-format"
import { ACTION_ICONS, LIST_ICONS, SERVICE_ICONS, VERDICT_ICONS } from "./icons"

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

type BadgeLevel = "content" | "heading"

export function ActionFace({
  action,
  level = "content",
}: {
  action: RuleAction
  level?: BadgeLevel
}) {
  const config = ACTION_CONFIG[action]
  return (
    <Badge variant={level === "heading" ? config.heading : config.variant}>
      {ACTION_ICONS[action]}
      {config.label}
    </Badge>
  )
}

export function VerdictFace({
  verdict,
  level = "content",
}: {
  verdict: LoggedVerdict
  level?: BadgeLevel
}) {
  const config = VERDICT_CONFIG[verdict]
  return (
    <Badge variant={level === "heading" ? config.heading : config.variant}>
      {VERDICT_ICONS[verdict]}
      {config.label}
    </Badge>
  )
}

/** A bare entity glyph at size-4 beside its name. */
export function ServiceFace({ service }: { service: ServiceId }) {
  return (
    <span className="flex min-w-0 items-center gap-2 [&_svg:not([class*=size-])]:size-4">
      <span className="flex shrink-0 text-muted-foreground">
        {SERVICE_ICONS[service]}
      </span>
      <span className="truncate">{service}</span>
    </span>
  )
}

/** A managed list: its glyph and its name. */
export function ManagedListFace({ list }: { list: ManagedListId }) {
  return (
    <span className="flex min-w-0 items-center gap-2 [&_svg:not([class*=size-])]:size-4">
      <span className="flex shrink-0 text-muted-foreground">
        {LIST_ICONS[list]}
      </span>
      <span className="truncate">{MANAGED_LIST_LABEL[list]}</span>
    </span>
  )
}

/**
 * The flag never labels alone: the name sits beside it, or the ISO code
 * where room is tight, with the name kept for screen readers.
 */
export function CountryFace({
  code,
  named = true,
}: {
  code: CountryCode
  named?: boolean
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {/* A 16px SVG from flagcdn.com: next/image has nothing to optimise in it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`https://flagcdn.com/${code.toLowerCase()}.svg`}
        alt=""
        width={16}
        height={16}
        loading="lazy"
        decoding="async"
        className="size-4 shrink-0 rounded-full object-cover"
      />
      {named ? (
        <span className="truncate">{COUNTRY_NAME[code]}</span>
      ) : (
        <>
          <span aria-hidden="true" className="text-xs">
            {code}
          </span>
          <span className="sr-only">{COUNTRY_NAME[code]}</span>
        </>
      )}
    </span>
  )
}

const initialsOf = (name: string) =>
  name
    .split(" ")
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)

/** The face sits at text height: size-5 beside text-sm. */
export function PersonAvatar({ personId }: { personId: PersonId }) {
  const person = PERSON_BY_ID[personId]
  return (
    <Avatar size="sm" className="size-5 data-[size=sm]:size-5">
      <AvatarImage src={person.avatar} alt="" />
      <AvatarFallback>{initialsOf(person.name)}</AvatarFallback>
    </Avatar>
  )
}

export function PersonFace({ personId }: { personId: PersonId }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <PersonAvatar personId={personId} />
      <span className="truncate">{PERSON_BY_ID[personId].name}</span>
    </span>
  )
}

/** One sampled action as a dense line: time, verdict, source, action. */
export function RequestLine({
  at,
  ip,
  method,
  path,
  verdict,
}: {
  at: number
  ip: string
  method: string
  path: string
  verdict?: LoggedVerdict
}) {
  return (
    <span className="flex min-w-0 items-center gap-3 text-xs">
      <span className="shrink-0 text-muted-foreground tabular-nums">
        {formatTime(at)}
      </span>
      {verdict ? <VerdictFace verdict={verdict} /> : null}
      <span className="w-28 shrink-0 truncate text-foreground tabular-nums">
        {ip}
      </span>
      <span className="min-w-0 truncate text-muted-foreground">
        {`${method} ${path}`}
      </span>
    </span>
  )
}

/** A filter value cell: the first pick's face, then an outline +N. */
export function FirstFacePlus({
  values,
  face,
  empty,
}: {
  values: string[]
  face: (value: string) => ReactNode
  empty: string
}) {
  if (values.length === 0) return <>{empty}</>
  return (
    <span className="flex min-w-0 items-center gap-1">
      <span className="flex min-w-0">{face(values[0])}</span>
      {values.length > 1 ? (
        <Badge variant="outline" className="shrink-0 tabular-nums">
          +{values.length - 1}
        </Badge>
      ) : null}
    </span>
  )
}
