import { cn } from "cn"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"

import { MARGIN_TARGET, type Person } from "./data"

/** Trims a label to its cap height, so it centres on the icon or dot beside it. */
export const CAP_BOX = "[text-box:trim-both_cap_alphabetic]"
/** CAP_BOX for a label that truncates; overflow-hidden so the ellipsis actually shows. */
export const CAP_TRUNCATE = `${CAP_BOX} min-w-0 overflow-hidden text-ellipsis whitespace-nowrap`

export type Tone = "good" | "warn" | "risk" | "void"

/** Mini bar tone; one recipe on every surface. */
const TONE_BAR: Record<Tone, string> = {
  good: "**:data-[slot=progress-indicator]:bg-success",
  warn: "**:data-[slot=progress-indicator]:bg-warning",
  risk: "**:data-[slot=progress-indicator]:bg-destructive",
  void: "**:data-[slot=progress-indicator]:bg-muted-foreground/60",
}

/** Margin words turn amber under the target, on rows and the summary. */
export function marginText(margin: number) {
  return margin < MARGIN_TARGET
    ? "text-warning-foreground"
    : "text-muted-foreground"
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
}

// With a photo coming, the initials wait, as the queue's do (value-faces.tsx
// beside the queue): Base UI otherwise renders them on the server and swaps in
// the photo once it loads, so each load flashed initials first. A person with
// no photo shows them at once.
const FALLBACK_DELAY = 600

export function PersonAvatar({
  person,
  size = "default",
}: {
  person: Person
  size?: "sm" | "default" | "lg"
}) {
  return (
    <Avatar size={size}>
      {person.avatar ? (
        <AvatarImage src={person.avatar} alt={person.name} />
      ) : null}
      <AvatarFallback delay={person.avatar ? FALLBACK_DELAY : undefined}>
        {initials(person.name)}
      </AvatarFallback>
    </Avatar>
  )
}

export function ToneBar({
  value,
  tone,
  label,
  className,
}: {
  /** 0 to 100. */
  value: number
  tone: Tone
  label: string
  className?: string
}) {
  return (
    <Progress
      value={value}
      aria-label={label}
      getAriaValueText={() => label}
      className={cn(
        "min-w-0 gap-0 **:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-track]:bg-muted-foreground/15",
        TONE_BAR[tone],
        className
      )}
    />
  )
}
