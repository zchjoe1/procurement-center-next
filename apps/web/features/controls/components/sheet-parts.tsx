import { type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Kbd } from "@/components/ui/kbd"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { type LogEntry } from "./firewall-engine"
import { UI_ICONS } from "./icons"
import { RequestLine } from "./value-faces"

/** Floats inside the viewport at 36rem; only the body scrolls. Mira's Sheet
 *  sets a right sheet's edge, height and width under `data-[side=right]:`,
 *  which outranks a plain utility, so the block's inset panel is restated
 *  under the same variant. */
export const SHEET_SHELL =
  "left-auto flex flex-col gap-0 overflow-hidden rounded-xl p-0 outline-none data-[side=right]:inset-y-4 data-[side=right]:right-4 data-[side=right]:h-[calc(100svh-2rem)] data-[side=right]:w-[min(36rem,calc(100vw-2rem))] data-[side=right]:sm:max-w-none"

/** The block's 12px field label. On reui.io a label keeps `leading-none`; the
 *  installed FieldLabel passes `leading-snug` to its Label, and through cn()
 *  that outranks the Label's own, so each label came out 17px and each field
 *  5px taller than the block's. Set on a form's container; `label` keeps it
 *  off FieldTitle, a div that wears the same slot. */
export const FIELD_LABEL_LINE = "[&_label[data-slot=field-label]]:leading-none"

/** Pinned under the scrolling body; px-5 keeps it on the band's spine. Its
 *  buttons are the default size, 28px, as a form's fields and the page's own
 *  buttons are (2026-11-16, the developer's request); the block's are sm,
 *  24px, so the footer is 53px where the block's is 49. */
export const SHEET_FOOTER =
  "bg-muted flex shrink-0 flex-wrap items-center gap-2 border-t px-5 py-3"

export const TAB_TRIGGER = "h-full flex-none px-0 py-2 after:-bottom-px!"

/** The density variables are the primitive's extension point; its defaults
 *  suit a docs page, not a 36rem sheet. */
/** The grids' column names as every other grid in Margin draws them, 12px,
 *  regular and muted: those pages name columns with DataGridColumnHeader,
 *  whose sort button sets that. These columns sort by nothing, so their
 *  names are plain strings, which the table otherwise sets at 14px medium. */
export const HEADER_ROW =
  "[&>th]:text-xs [&>th]:font-normal [&>th]:text-secondary-foreground/80"

/** The code blocks' text in the page's font and size: Inter at 12px, not
 *  the block's own monospace at 13px (2026-11-17, the developer's request
 *  for one font family across the app). The block is CLI-owned: it sets
 *  its title in monospace through --font-mono and its lines in <pre>, which
 *  preflight sets in --default-mono-font-family, so both point at Inter. */
export const CODE_DENSITY =
  "w-full min-w-0 [--code-block-font-size:var(--text-xs)] [--code-block-header-height:--spacing(8)] [--code-block-line-height:1.125rem] [--code-block-padding:--spacing(2)] [--default-mono-font-family:var(--font-sans)] [--font-mono:var(--font-sans)]"

/** Ends stay focusable while disabled, so focus never drops to the page.
 *  The icon twin of the default size, 28px, as every button in a sheet is
 *  (2026-11-16, the developer's request); the block's is icon-sm, 24px. */
export function StepButton({
  label,
  shortcut,
  disabled,
  onClick,
  children,
}: {
  label: string
  shortcut: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={label}
            aria-keyshortcuts={shortcut}
            disabled={disabled}
            focusableWhenDisabled
            className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent className="flex items-center gap-1.5">
        {label}
        <Kbd>{shortcut}</Kbd>
      </TooltipContent>
    </Tooltip>
  )
}

type Fact = { label: string; value: ReactNode }

export function FactGroup({ title, facts }: { title: string; facts: Fact[] }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-sm">
        {facts.map((fact) => (
          <div key={fact.label} className="contents">
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className="flex min-w-0 items-center leading-5">
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function LongValue({ children }: { children: ReactNode }) {
  return <span className="min-w-0 wrap-break-word">{children}</span>
}

const SAMPLED_ROWS = 8

/** What a rule or a list entry decided in the sampled log, newest first,
 *  with the way to the log narrowed to it. */
export function SampledList({
  heading,
  label,
  matches,
  empty,
  onShowInLog,
}: {
  heading: string
  label: string
  matches: LogEntry[]
  empty: { title: string; description: string }
  onShowInLog: () => void
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">{heading}</h3>
        <Button
          type="button"
          variant="ghost"
          disabled={matches.length === 0}
          onClick={onShowInLog}
        >
          {UI_ICONS.view}
          Show in Log
        </Button>
      </div>
      {matches.length === 0 ? (
        <Empty className="py-6">
          <EmptyHeader>
            <EmptyMedia variant="icon">{UI_ICONS.activity}</EmptyMedia>
            <EmptyTitle>{empty.title}</EmptyTitle>
            <EmptyDescription>{empty.description}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul aria-label={label} className="flex flex-col divide-y">
          {matches.slice(0, SAMPLED_ROWS).map((entry) => (
            <li key={entry.id} className="py-2">
              <RequestLine
                at={entry.at}
                ip={entry.ip}
                method={entry.method}
                path={entry.path}
                verdict={entry.verdict}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
