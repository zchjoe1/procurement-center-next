import type { ReactNode } from "react"

import { Badge, type BadgeProps } from "@/components/reui/badge"
import { Frame, FramePanel } from "@/components/reui/frame"
import { cn } from "cn"

import {
  actualOf,
  forecastOf,
  spendOf,
  type SpendEntry,
  type SpendKind,
} from "./budget-math"
import { addDays, aheadOf, dayNumber } from "./burn-math"
import {
  CHANGE_KINDS,
  PEOPLE,
  TODAY,
  type Change,
  type ChangeKind,
  type Line,
} from "./data"
import {
  formatDay,
  formatHours,
  formatMoney,
  formatQty,
  formatShort,
  plural,
} from "./format"
import { UI_ICONS } from "./icons"
import { FramedSection } from "./line-sheet-parts"
import { CAP_BOX, CAP_TRUNCATE, DotSeparator, PersonAvatar } from "./value-faces"

// ── Activity ──

/** Invoices are paid net 30; a timesheet is approved within a week. */
const NET_DAYS = 30
const APPROVE_DAYS = 7

const SPEND_ICON: Record<SpendKind, ReactNode> = {
  hours: UI_ICONS.hours,
  license: UI_ICONS.license,
  fee: UI_ICONS.invoice,
}

/** Where a billed entry stands today, read from its date. */
function stateOf(entry: SpendEntry): {
  label: string
  tone: NonNullable<BadgeProps["variant"]>
  open: boolean
} {
  const age = dayNumber(TODAY) - dayNumber(entry.day)
  if (entry.kind === "hours")
    return age > APPROVE_DAYS
      ? { label: "Approved", tone: "success-light", open: false }
      : { label: "Submitted", tone: "info-light", open: true }
  return age > NET_DAYS
    ? { label: "Paid", tone: "success-light", open: false }
    : {
        label: `Due ${formatShort(addDays(entry.day, NET_DAYS))}`,
        tone: "warning-light",
        open: true,
      }
}

/** What is still to bill, one row per kind: the weekly timesheets at the
 *  pace left, the license months to come, and the fee's balance. */
function upcomingOf(line: Line): { entries: SpendEntry[]; last: string } {
  const { actual, left, plan } = line
  const ahead = aheadOf(line)
  const ofKind = (kind: SpendKind) =>
    ahead.filter((entry) => entry.kind === kind)
  const sum = (items: SpendEntry[]) =>
    items.reduce((total, entry) => total + entry.amount, 0)
  const entries: SpendEntry[] = []
  const ends: string[] = []

  const hours = ofKind("hours")
  if (hours.length > 0) {
    entries.push({
      id: `${line.id}-uh`,
      kind: "hours",
      day: hours[0].day,
      title: hours.length > 1 ? "Timesheets" : "Timesheet",
      detail:
        hours.length > 1
          ? `${formatHours(left.hours)} over ${hours.length} weeks`
          : formatHours(left.hours),
      amount: sum(hours),
    })
    ends.push(hours[hours.length - 1].day)
  }

  const licenses = ofKind("license")
  if (licenses.length > 0) {
    const monthly = plan.unit === "mo"
    entries.push({
      id: `${line.id}-ul`,
      kind: "license",
      day: licenses[0].day,
      title: monthly && left.qty > 1 ? "License invoices" : "License invoice",
      detail: !monthly
        ? formatQty(left.qty, plan.unit)
        : left.qty > 1
          ? `${left.qty} × ${formatMoney(plan.price)}`
          : "Final month",
      amount: sum(licenses),
    })
    ends.push(licenses[licenses.length - 1].day)
  }

  for (const fee of ofKind("fee")) {
    entries.push({
      ...fee,
      id: `${line.id}-uf`,
      title: actual.fixed > 0 ? "Balance invoice" : "Fee invoice",
    })
    ends.push(fee.day)
  }

  return {
    entries: entries.sort((a, b) => a.day.localeCompare(b.day)),
    last: ends.sort()[ends.length - 1] ?? TODAY,
  }
}

/** Each change kind's pill: money moves warm, forecasts cool, logs quiet. */
const CHANGE_TONES: Record<ChangeKind, NonNullable<BadgeProps["variant"]>> = {
  added: "outline",
  edited: "outline",
  forecast: "info-light",
  cover: "warning-light",
  release: "success-light",
  held: "primary-light",
}

/** One figure with its label over it and what it counts under it. */
function Tally({
  label,
  value,
  note,
}: {
  label: string
  value: string
  note: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 p-4">
      <span className={cn("text-xs text-muted-foreground", CAP_BOX)}>
        {label}
      </span>
      <span
        className={cn(
          "text-2xl font-semibold tracking-tight tabular-nums",
          CAP_BOX
        )}
      >
        {formatMoney(Number(value))}
      </span>
      <span
        className={cn(
          "text-xs text-muted-foreground tabular-nums",
          CAP_TRUNCATE
        )}
      >
        {note}
      </span>
    </div>
  )
}

/** A billed or coming entry: its kind's glyph, what it is, when, how much. */
function EntryRow({
  entry,
  children,
}: {
  entry: SpendEntry
  children?: ReactNode
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b px-4 py-2.5 text-sm last:border-b-0 sm:grid-cols-[minmax(0,1fr)_4rem_4.5rem_5.5rem]">
      <span className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden="true"
          className="flex shrink-0 text-muted-foreground [&_svg]:size-4"
        >
          {SPEND_ICON[entry.kind]}
        </span>
        {/* A phone stacks the date under the title; wider rows keep the
            detail beside it and the date in its own column. */}
        <span className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
          <span className={cn("shrink-0", CAP_BOX)}>{entry.title}</span>
          <span
            className={cn(
              "min-w-0 text-muted-foreground max-sm:hidden",
              CAP_TRUNCATE
            )}
          >
            {entry.detail}
          </span>
          <span
            className={cn(
              "text-xs text-muted-foreground tabular-nums sm:hidden",
              CAP_BOX
            )}
          >
            {formatShort(entry.day)}
          </span>
        </span>
      </span>
      <span
        className={cn(
          "text-muted-foreground tabular-nums max-sm:hidden",
          CAP_BOX
        )}
      >
        {formatShort(entry.day)}
      </span>
      <span className={cn("text-end tabular-nums", CAP_BOX)}>
        {formatMoney(entry.amount)}
      </span>
      <span className="flex justify-end">{children}</span>
    </li>
  )
}

export function ActivityTab({ line, changes }: { line: Line; changes: Change[] }) {
  const entries = spendOf(line)
  const { entries: upcoming, last } = upcomingOf(line)
  const states = entries.map(stateOf)
  const awaiting = entries.filter((_, index) => states[index].open)
  const toBill = forecastOf(line) - actualOf(line)

  return (
    <>
      <Frame dense spacing="default" className="min-w-0">
        {/* Three across from sm; on a phone the sheet gives each 70px, too
            narrow for a 24px figure, so they stack, as the Dashboard's stat
            strip drops columns where it is narrow. */}
        <FramePanel className="grid grid-cols-1 p-0 sm:grid-cols-3 max-sm:[&>*:not(:first-child)]:border-t sm:[&>*:not(:first-child)]:border-s">
          <Tally
            label="Billed"
            value={String(actualOf(line))}
            note={
              entries.length === 0
                ? "Nothing yet"
                : plural(entries.length, "entry", "entries")
            }
          />
          <Tally
            label="Awaiting"
            value={String(
              awaiting.reduce((sum, entry) => sum + entry.amount, 0)
            )}
            note={
              awaiting.length === 0
                ? "All settled"
                : `${plural(awaiting.length, "entry", "entries")}`
            }
          />
          <Tally
            label="To Bill"
            value={String(toBill)}
            note={
              upcoming.length === 0
                ? "Nothing left"
                : `Next ${formatShort(upcoming[0].day)}`
            }
          />
        </FramePanel>
      </Frame>

      {entries.length > 0 ? (
        <FramedSection
          title="Spend to Date"
          hint="Newest first, with where each one stands"
          flush
        >
          <ul className="flex flex-col">
            {entries.map((entry, index) => (
              <EntryRow key={entry.id} entry={entry}>
                <Badge variant={states[index].tone}>
                  <span className="size-1.5 rounded-full bg-current" />
                  {states[index].label}
                </Badge>
              </EntryRow>
            ))}
          </ul>
        </FramedSection>
      ) : null}

      {upcoming.length > 0 ? (
        <FramedSection
          title="Coming Up"
          hint={`${formatMoney(toBill)} to bill, the last on ${formatShort(last)}`}
          flush
        >
          <ul className="flex flex-col">
            {upcoming.map((entry) => (
              <EntryRow key={entry.id} entry={entry}>
                <span
                  className={cn(
                    "text-xs text-muted-foreground tabular-nums",
                    CAP_BOX
                  )}
                >
                  {`in ${plural(dayNumber(entry.day) - dayNumber(TODAY), "day")}`}
                </span>
              </EntryRow>
            ))}
          </ul>
        </FramedSection>
      ) : null}

      <FramedSection
        title="Change Log"
        hint="Every change to the line, newest first"
        flush
      >
        <ul className="flex flex-col">
          {changes.map((change) => (
            <li
              key={change.id}
              className="flex items-start justify-between gap-3 border-b px-4 py-3 text-sm last:border-b-0"
            >
              <span className="flex min-w-0 items-start gap-2.5">
                <PersonAvatar person={PEOPLE[change.by]} />
                {/* The note is cap-trimmed on top and the meta on its
                    baseline, so the row's ink sits 12px from both edges. */}
                <span className="flex min-w-0 flex-col gap-2">
                  <span className="font-medium text-pretty text-foreground [text-box:trim-start_cap_alphabetic]">
                    {change.note}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-3 text-xs text-muted-foreground tabular-nums">
                    <span className={CAP_BOX}>{formatDay(change.day)}</span>
                    <DotSeparator />
                    <span className={CAP_BOX}>{PEOPLE[change.by].name}</span>
                    {change.detail ? (
                      <>
                        <DotSeparator />
                        <span className={CAP_BOX}>{change.detail}</span>
                      </>
                    ) : null}
                  </span>
                </span>
              </span>
              <Badge variant={CHANGE_TONES[change.kind]} className="shrink-0">
                <span className="size-1.5 rounded-full bg-current" />
                {CHANGE_KINDS[change.kind].label}
              </Badge>
            </li>
          ))}
        </ul>
      </FramedSection>
    </>
  )
}
