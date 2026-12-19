/**
 * The sheet's one section grammar: a compact secondary Frame whose header band
 * toggles its panel. The chevron is the trigger; its hit area stretches over
 * the whole band, so the title row reads and clicks as one control.
 */
import { type ReactNode } from "react"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { cn } from "cn"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"

import { UI_ICONS } from "./icons"

export function SheetSection({
  title,
  description,
  open,
  onOpenChange,
  flush = false,
  children,
}: {
  title: string
  description: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  /** A table or list runs edge to edge; everything else keeps the inset. */
  flush?: boolean
  children: ReactNode
}) {
  return (
    // The container narrow layouts inside the section query.
    <section aria-label={title} className="@container/section min-w-0">
      <Frame dense spacing="sm" className="min-w-0">
        <Collapsible open={open} onOpenChange={onOpenChange}>
          <FrameHeader className="relative flex-row items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-px">
              <FrameTitle>{title}</FrameTitle>
              <FrameDescription className="truncate text-xs">
                {description}
              </FrameDescription>
            </div>
            {/* A bare glyph: a ghost Button paints a fill while expanded. */}
            <CollapsibleTrigger
              render={
                <button
                  type="button"
                  aria-label={title}
                  className="group/section text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none after:absolute after:inset-0 focus-visible:ring-[3px] [&_svg]:size-4"
                />
              }
            >
              <span className="flex transition-transform duration-150 group-aria-expanded/section:rotate-180 motion-reduce:transition-none">
                {UI_ICONS.next}
              </span>
            </CollapsibleTrigger>
          </FrameHeader>
          <CollapsibleContent>
            <FramePanel className={cn(flush && "p-0")}>{children}</FramePanel>
          </CollapsibleContent>
        </Collapsible>
      </Frame>
    </section>
  )
}

export type Fact = { label: string; value: ReactNode }

/** Label and value on one spine, as the sheet blocks lay out record facts. */
export function FactList({ facts }: { facts: Fact[] }) {
  return (
    <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
      {facts.map((fact) => (
        <div key={fact.label} className="contents">
          <dt className="text-muted-foreground">{fact.label}</dt>
          <dd className="flex min-w-0 items-center gap-1.5 leading-5 tabular-nums">
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function Muted({ children }: { children: ReactNode }) {
  return <span className="text-muted-foreground truncate">{children}</span>
}