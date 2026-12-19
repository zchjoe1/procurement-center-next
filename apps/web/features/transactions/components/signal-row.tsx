import { useState } from "react"

import { type DetachedState } from "@/hooks/use-detached-state"

import { bucketKeyOf, type BucketSpan } from "./audit-query"
import { type EntrySheetState } from "./columns"
import { type AuditEvent, type Outcome, type TimeRange } from "./data"
import { DeniedAttemptsList } from "./denied-attempts-list"
import { EventVolumeChart } from "./event-volume-chart"

/** The chart and the queue share one hover: a column lights its queue rows,
 *  and a queue row lights its column. */
export function SignalRow({
  events,
  priorTotal,
  range,
  selection,
  onSelectionChange,
  denied,
  inScope,
  sheet,
  onOpenEvent,
  onReview,
  onReviewAll,
  outcomeLabels,
}: {
  events: AuditEvent[]
  priorTotal: number
  range: TimeRange
  selection: BucketSpan | null
  onSelectionChange: (span: BucketSpan | null) => void
  /** Open denials in scope, newest first. */
  denied: AuditEvent[]
  /** Every denial in scope, reviewed or not, newest first. */
  inScope: AuditEvent[]
  /** The entry sheet's state, for the queue to mark the open entry. */
  sheet: DetachedState<EntrySheetState>
  onOpenEvent: (id: string) => void
  onReview: (event: AuditEvent) => void
  onReviewAll: () => void
  /** 结果口径的中文名，透传给图表的指标胶囊。 */
  outcomeLabels?: Partial<Record<Outcome, string>>
}) {
  const [activeLabel, setActiveLabel] = useState<string | null>(null)
  const [linkedEventId, setLinkedEventId] = useState<string | null>(null)
  // Resolved against the live queue, so a reviewed row never leaves a band.
  const linked = denied.find((event) => event.id === linkedEventId)
  const linkedBucketKey = linked ? bucketKeyOf(linked, range) : null
  // An unmounted row fires no leave; drop its id so it never relights.
  if (linkedEventId !== null && !linked) setLinkedEventId(null)

  return (
    <>
      <div className="min-w-0 @4xl:col-span-3">
        <EventVolumeChart
          events={events}
          priorTotal={priorTotal}
          range={range}
          selection={selection}
          onSelectionChange={onSelectionChange}
          activeLabel={activeLabel}
          onActiveLabelChange={setActiveLabel}
          linkedBucketKey={linkedBucketKey}
          outcomeLabels={outcomeLabels}
        />
      </div>
      <div className="min-w-0 @4xl:col-span-2">
        <DeniedAttemptsList
          denied={denied}
          inScope={inScope}
          scoped={selection !== null}
          range={range}
          litBucketKey={activeLabel}
          linkedEventId={linkedEventId}
          onLinkEvent={setLinkedEventId}
          onClearSelection={() => onSelectionChange(null)}
          sheet={sheet}
          onOpenEvent={onOpenEvent}
          onReview={onReview}
          onReviewAll={onReviewAll}
        />
      </div>
    </>
  )
}
