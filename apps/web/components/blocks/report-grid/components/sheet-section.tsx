import { type ReactNode } from "react"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"

export function SheetSection({
  title,
  description,
  action,
  children,
}: {
  title: string
  description: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-label={title} className="min-w-0">
      <Frame dense spacing="sm" className="min-w-0">
        <FrameHeader className="flex-row items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-px">
            <FrameTitle>{title}</FrameTitle>
            <FrameDescription className="truncate text-xs">
              {description}
            </FrameDescription>
          </div>
          {action}
        </FrameHeader>
        <FramePanel>{children}</FramePanel>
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