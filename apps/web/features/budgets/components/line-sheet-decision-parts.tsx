import type { ReactNode } from "react"

import { Badge } from "@/components/reui/badge"
import { Frame, FramePanel } from "@/components/reui/frame"
import { cn } from "cn"

import { shortfallOf } from "./budget-math"
import {
  CHANGE_KINDS,
  PEOPLE,
  VENDORS,
  type Amounts,
  type Change,
  type ChangeKind,
  type Line,
} from "./data"
import { formatDay } from "./format"
import { UI_ICONS } from "./icons"
import type { Decision } from "./line-sheet-shared"
import { CAP_BOX, CAP_TRUNCATE, DotSeparator, PersonAvatar } from "./value-faces"

// ── Decision ──

export const heldLeftOf = (line: Line): Amounts => ({
  hours: Math.max(0, line.plan.hours - line.actual.hours),
  qty: Math.max(0, line.plan.qty - line.actual.qty),
  fixed: Math.max(0, line.plan.fixed - line.actual.fixed),
})

/** Which decisions the line allows: done lines keep their final forecast. */
export function decisionsOf(line: Line) {
  const shortfall = shortfallOf(line)
  const open = line.status !== "done"
  return {
    move: shortfall !== 0,
    adjust: open,
    hold: open && shortfall > 0,
  }
}

export function defaultDecisionOf(line: Line): Decision | null {
  const allowed = decisionsOf(line)
  if (allowed.adjust) return "adjust"
  if (allowed.move) return "move"
  return null
}

/** The first name of whoever the note goes to. */
export const recipientOf = (line: Line) =>
  line.ownerId
    ? PEOPLE[line.ownerId].name.split(" ")[0]
    : VENDORS[line.vendorId].name

const CHANGE_ICONS: Record<ChangeKind, ReactNode> = {
  added: UI_ICONS.plus,
  edited: UI_ICONS.edit,
  forecast: UI_ICONS.forecast,
  cover: UI_ICONS.reserve,
  release: UI_ICONS.reserve,
  held: UI_ICONS.hold,
}

/** The latest change, its note with who made it and when. */
export function LatestChange({ changes }: { changes: Change[] }) {
  const latest = changes.find((change) => change.kind !== "added")
  // Nothing changed since approval: nothing to quote.
  if (!latest) return null
  const person = PEOPLE[latest.by]
  return (
    <Frame dense spacing="default" className="min-w-0">
      <FramePanel className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <span className="flex min-w-0 items-center gap-3">
            <PersonAvatar person={person} size="default" />
            <span className="flex min-w-0 flex-col gap-1.5">
              <span className={cn("text-sm font-medium", CAP_TRUNCATE)}>
                {person.name}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                <span className={CAP_BOX}>{formatDay(latest.day)}</span>
                {latest.detail ? (
                  <>
                    <DotSeparator />
                    <span className={CAP_BOX}>{latest.detail}</span>
                  </>
                ) : null}
              </span>
            </span>
          </span>
          <Badge variant="outline" size="lg" className="[&>svg]:text-teal-500">
            {CHANGE_ICONS[latest.kind]}
            {CHANGE_KINDS[latest.kind].label}
          </Badge>
        </div>
        <p className={cn("text-sm text-pretty", CAP_BOX)}>{latest.note}</p>
      </FramePanel>
    </Frame>
  )
}
