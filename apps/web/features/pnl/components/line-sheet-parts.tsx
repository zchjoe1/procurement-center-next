import type { ReactNode, Ref } from "react"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { cn } from "cn"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SheetClose } from "@/components/ui/sheet"

import { Button } from "@/components/ui/button"
import {
  CONFIDENCE_LABEL,
  CONFIDENCE_LEVELS,
  MONTHS,
  isConfidence,
  type Confidence,
} from "./data"
import { UI_ICONS } from "./icons"
import { CAP_TRUNCATE, ConfidenceFace } from "./value-faces"

export function CloseButton() {
  return (
    <SheetClose
      render={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Close"
        />
      }
    >
      {UI_ICONS.close}
    </SheetClose>
  )
}

/** A secondary frame: dense like the grid's own, one spacing step tighter. */
export function FramedSection({
  title,
  hint,
  flush = false,
  children,
}: {
  title: string
  hint: string
  flush?: boolean
  children: ReactNode
}) {
  return (
    <Frame dense spacing="sm" className="min-w-0">
      <FrameHeader>
        <FrameTitle>{title}</FrameTitle>
        <FrameDescription className="text-xs">{hint}</FrameDescription>
      </FrameHeader>
      <FramePanel className={flush ? "p-0" : undefined}>{children}</FramePanel>
    </Frame>
  )
}

export function Stat({
  label,
  value,
  meta,
  tone,
}: {
  label: string
  value: ReactNode
  meta: string
  tone?: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={cn(
          // The Dashboard's figure size, on the row's own 28px line.
          "flex h-7 items-center text-2xl/7 font-semibold tracking-tight tabular-nums",
          tone ?? "text-foreground"
        )}
      >
        {value}
      </span>
      <span className="flex h-4 min-w-0 items-center text-xs text-muted-foreground tabular-nums">
        <span className={cn(CAP_TRUNCATE, "min-w-0")}>{meta}</span>
      </span>
    </div>
  )
}

/** Label and value on one spine; every row is avatar-tall, so faces fit. */
export function FactGroup({ facts }: { facts: [string, ReactNode][] }) {
  return (
    <dl className="grid min-w-0 grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="flex min-h-6 items-center text-muted-foreground">
            {label}
          </dt>
          <dd className="flex min-h-6 min-w-0 items-center gap-1.5 tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** "2026-09-08" as "Sep 8", read without the clock. */
export function noteDate(iso: string) {
  const [, month, day] = iso.split("-").map(Number)
  return `${MONTHS[(month ?? 1) - 1]} ${day}`
}

const CONFIDENCE_ITEMS = CONFIDENCE_LEVELS.map((level) => ({
  value: level,
  label: CONFIDENCE_LABEL[level],
}))

/** Forecast confidence picked by its badge, in a form or a readout. */
export function ConfidenceSelect({
  id,
  value,
  onChange,
  compact = false,
  invalid = false,
  triggerRef,
}: {
  id: string
  value: Confidence
  onChange: (value: Confidence) => void
  /** A readout: the trigger as wide as its badge. */
  compact?: boolean
  invalid?: boolean
  /** The form's handle, so a refusal can focus the trigger. */
  triggerRef?: Ref<HTMLButtonElement>
}) {
  return (
    <Select
      value={value}
      items={CONFIDENCE_ITEMS}
      onValueChange={(next) => {
        if (next !== null && isConfidence(next) && next !== value)
          onChange(next)
      }}
    >
      <SelectTrigger
        ref={triggerRef}
        id={id}
        size={compact ? "sm" : "default"}
        aria-label={compact ? "Forecast confidence" : undefined}
        aria-invalid={invalid || undefined}
        className={compact ? "w-auto" : "w-full"}
      >
        <SelectValue>
          {(level: string) =>
            isConfidence(level) ? <ConfidenceFace level={level} /> : null
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        <SelectGroup>
          <SelectLabel>Forecast Confidence</SelectLabel>
          {CONFIDENCE_ITEMS.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              <ConfidenceFace level={item.value} />
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
