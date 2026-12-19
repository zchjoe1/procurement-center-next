import { type ReactNode } from "react"
import {
  Frame,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"

/** The invoice sheet's building blocks, shared by its view and its form. */

export type Fact = { label: string; value: ReactNode }

export function SheetSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <Frame dense spacing="sm" className="min-w-0">
      <FrameHeader>
        <FrameTitle role="heading" aria-level={3}>
          {title}
        </FrameTitle>
      </FrameHeader>
      <FramePanel>{children}</FramePanel>
    </Frame>
  )
}

export function FactList({ facts }: { facts: Fact[] }) {
  return (
    <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-sm">
      {facts.map((fact) => (
        <div key={fact.label} className="contents">
          <dt className="text-muted-foreground">{fact.label}</dt>
          <dd className="min-w-0 truncate tabular-nums">{fact.value}</dd>
        </div>
      ))}
    </dl>
  )
}
