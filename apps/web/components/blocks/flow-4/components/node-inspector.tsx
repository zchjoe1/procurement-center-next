"use client"

import { Fragment, useSyncExternalStore } from "react"
import { Badge } from "@/components/reui/badge"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { IconPlaceholder } from "./icon-placeholder"

import {
  AGGREGATION_LABEL,
  AGGREGATIONS,
  DIRECTION_LABEL,
  DIRECTIONS,
  INITIATIVE_STATUSES,
  PERIOD_LABEL,
  PERIODS,
  ROLE_CHIP,
  ROLE_LABEL,
  ROLE_MARK,
  ROLES,
  SOURCE_LABEL,
  SOURCE_MARK,
  SOURCES,
  STATUS_CHIP,
  STATUS_LABEL,
  UNIT_LABEL,
  UNITS,
  type Aggregation,
  type Direction,
  type InitiativeStatus,
  type MetricRole,
  type SourceKey,
  type Unit,
} from "./data"
import { useMapActions, type Link, type LinkEnd } from "./map-actions"

// The eyebrow over each group, at the smallest size the type scale has.
const GROUP_LABEL =
  "text-muted-foreground text-xs font-medium tracking-wide uppercase"

// The tree takes the canvas's own line vocabulary, so a link in the panel
// reads as the same link that is drawn on the canvas.
const PORT = "border-muted-foreground/45 size-2 shrink-0 rounded-full border"

// A full radius on a six pixel box clamps to a true six pixel arc; every line
// stops two pixels short of a port, and the lower port sits clear of its select.
const STEM =
  "before:border-muted-foreground/45 before:absolute before:start-1 before:-top-2.5 before:bottom-1/2 before:w-1.5 before:rounded-bl-full before:border-s before:border-b after:bg-muted-foreground/45 after:absolute after:start-2.5 after:bottom-1/2 after:h-px after:w-1"

/** A card's own mark at icon size, with no container around it. */
function Mark({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex shrink-0 items-center [&>svg]:size-4">
      {children}
    </span>
  )
}

/** A group heading: the eyebrow, its empty state if any, and a hint opposite. */
function GroupLabel({
  id,
  label,
  hint,
  empty,
}: {
  id: string
  label: string
  hint: string
  empty?: string
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className={GROUP_LABEL}>
        {label}
      </h2>
      <div className="flex items-center gap-1">
        {empty ? <Badge variant="primary-light">{empty}</Badge> : null}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground"
                aria-label={`About ${label.toLowerCase()}`}
              />
            }
          >
            <IconPlaceholder
              lucide="InfoIcon"
              tabler="IconInfoCircle"
              hugeicons="InformationCircleIcon"
              phosphor="InfoIcon"
              remixicon="RiInformationLine"
              aria-hidden="true"
            />
          </TooltipTrigger>
          <TooltipContent side="left">{hint}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

/** One link: a port, what it says, and the far end it can be moved to. */
function LinkRow({
  link,
  ends,
  onRelink,
  onRemove,
}: {
  link: Link
  ends: LinkEnd[]
  onRelink: (endId: string) => void
  onRemove: () => void
}) {
  return (
    <div className="group/link flex flex-col gap-1.5">
      {/* The row holds the chip's height whatever the button's is, so the
          stem below always starts the same two pixels under the port. */}
      <div className="flex h-5 min-w-0 items-center gap-2">
        <span aria-hidden="true" className={PORT} />
        <Badge variant={link.tone} className="min-w-0 tabular-nums">
          <span className="truncate">{link.chip}</span>
        </Badge>
        {/* The cut sits where nothing needs the room and shows on hover or
            focus; a touch screen has no hover, so there it stays visible. */}
        <Button
          variant="ghost"
          size="icon-xs"
          className="ms-auto opacity-0 transition-opacity group-hover/link:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none pointer-coarse:opacity-100"
          aria-label={`Unlink ${link.name}`}
          onClick={onRemove}
        >
          <IconPlaceholder
            lucide="XIcon"
            tabler="IconX"
            hugeicons="Cancel01Icon"
            phosphor="XIcon"
            remixicon="RiCloseLine"
            aria-hidden="true"
          />
        </Button>
      </div>
      {/* The stem drops from the port to the row's midline, turns on a curve
          and lands on the far end's own port, just ahead of its select. */}
      <div className={cn("relative ps-7", STEM)}>
        <span
          aria-hidden="true"
          className={cn(PORT, "absolute start-4 top-1/2 -translate-y-1/2")}
        />
        <Select
          value={link.nodeId}
          onValueChange={(value) => value && onRelink(value)}
        >
          <SelectTrigger
            size="sm"
            className="w-full"
            aria-label={`Linked to ${link.name}`}
          >
            <SelectValue>
              <span className="inline-flex min-w-0 items-center gap-2 align-middle">
                <Mark>{link.mark}</Mark>
                <span className="truncate">{link.name}</span>
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>
            {ends.map((end) => (
              <SelectItem key={end.id} value={end.id}>
                <span className="inline-flex items-center gap-2 align-middle">
                  <Mark>{end.mark}</Mark>
                  <span>{end.title}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

/** A link group: its eyebrow and hint, then a tree of what is linked. */
function LinkGroup({
  id,
  label,
  hint,
  links,
  ends,
  onRelink,
  onRemove,
}: {
  id: string
  label: string
  hint: string
  links: Link[]
  ends: LinkEnd[]
  onRelink: (edgeId: string, endId: string) => void
  onRemove: (edgeId: string) => void
}) {
  const headingId = `links-${id}`

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <GroupLabel
        id={headingId}
        label={label}
        hint={hint}
        empty={links.length ? undefined : "Nothing linked"}
      />
      {links.map((link) => (
        <LinkRow
          key={link.edgeId}
          link={link}
          ends={ends}
          onRelink={(endId) => onRelink(link.edgeId, endId)}
          onRemove={() => onRemove(link.edgeId)}
        />
      ))}
    </section>
  )
}

function NodePanel() {
  const {
    baseline,
    close,
    draft,
    northStarId,
    relink,
    save,
    setDraft,
    target,
    unlink,
    wiring,
  } = useMapActions()

  if (!target || !baseline) {
    return null
  }

  // Nothing to commit reads as nothing to press, so Save waits for an edit.
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline)
  const isStar = target.nodeId === northStarId
  const noun = draft.kind === "metric" ? "metric" : "initiative"

  return (
    <TooltipProvider delay={300}>
      <Card className="h-full gap-0 py-0">
        {/* One row, padded by the panel rather than the Card's header slot, so
          every style keeps the same title band above the tabs. */}
        <header className="flex shrink-0 items-center gap-2 border-b px-4 py-2">
          <CardTitle className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
            <Mark>
              {draft.kind === "metric"
                ? ROLE_MARK[draft.role]
                : SOURCE_MARK[draft.source]}
            </Mark>
            <span className="truncate">{draft.title}</span>
            {draft.kind === "metric" ? (
              <Badge variant={ROLE_CHIP[draft.role]}>
                {ROLE_LABEL[draft.role]}
              </Badge>
            ) : (
              <Badge variant={STATUS_CHIP[draft.status]}>
                {STATUS_LABEL[draft.status]}
              </Badge>
            )}
          </CardTitle>
          <Button
            variant="ghost"
            size="icon-sm"
            className="-me-1.5"
            aria-label={dirty ? "Discard changes" : `Close ${noun} details`}
            onClick={close}
          >
            <IconPlaceholder
              lucide="XIcon"
              tabler="IconX"
              hugeicons="Cancel01Icon"
              phosphor="XIcon"
              remixicon="RiCloseLine"
              aria-hidden="true"
            />
          </Button>
        </header>
        {/* The Tabs root ships a gap of its own, which would open a seam
          between the rule under the triggers and the panel below it. */}
        <Tabs
          defaultValue="settings"
          className="flex min-h-0 flex-1 flex-col gap-0"
        >
          <TabsList
            variant="line"
            className="h-auto w-full shrink-0 justify-start gap-5 border-b px-4 py-0"
          >
            <TabsTrigger
              value="settings"
              className="h-full flex-none px-0 py-2 after:-bottom-px!"
            >
              Settings
            </TabsTrigger>
            <TabsTrigger
              value="links"
              className="h-full flex-none px-0 py-2 after:-bottom-px!"
            >
              Links
            </TabsTrigger>
          </TabsList>
          {/* One scroll body owns the gutter for both panels, as the sibling flow
            panels do, so a switch of tab never moves the fields. */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
            <TabsContent value="settings" className="flex flex-col gap-4">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="card-title">Title</FieldLabel>
                  <Input
                    id="card-title"
                    value={draft.title}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        title: event.target.value,
                      }))
                    }
                  />
                </Field>
                {draft.kind === "metric" ? (
                  <MetricFields isStar={isStar} />
                ) : (
                  <InitiativeFields />
                )}
              </FieldGroup>
            </TabsContent>
            <TabsContent value="links" className="flex flex-col gap-4">
              {draft.kind === "metric" ? (
                <LinkGroup
                  id="upstream"
                  label="Driven by"
                  hint="Work and metrics that feed this number."
                  links={wiring.upstream}
                  ends={wiring.sources}
                  onRelink={relink}
                  onRemove={unlink}
                />
              ) : null}
              <LinkGroup
                id="downstream"
                label={draft.kind === "metric" ? "Moves" : "Drives"}
                hint={
                  draft.kind === "metric"
                    ? "Metrics this one moves, and how strongly."
                    : "Metrics this work is meant to move."
                }
                links={wiring.downstream}
                ends={wiring.targets}
                onRelink={relink}
                onRemove={unlink}
              />
            </TabsContent>
          </div>
        </Tabs>
        {/* Paired actions match the sibling flow panels. */}
        <footer className="shrink-0 border-t p-4">
          <div className="grid w-full grid-cols-2 gap-3">
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button disabled={!dirty || !draft.title.trim()} onClick={save}>
              Save {noun}
            </Button>
          </div>
        </footer>
      </Card>
    </TooltipProvider>
  )
}

/** Role, aggregation and unit, then the three periods and the goal. */
function MetricFields({ isStar }: { isStar: boolean }) {
  const { draft, setDraft } = useMapActions()

  if (draft.kind !== "metric") return null

  const patch = (next: Partial<typeof draft>) =>
    setDraft((current) =>
      current.kind === "metric" ? { ...current, ...next } : current
    )
  const setCell = (
    period: (typeof PERIODS)[number],
    key: "value" | "delta",
    text: string
  ) =>
    setDraft((current) =>
      current.kind === "metric"
        ? {
            ...current,
            values: {
              ...current.values,
              [period]: { ...current.values[period], [key]: text },
            },
          }
        : current
    )

  return (
    <>
      <Field>
        <FieldLabel htmlFor="metric-role">Role</FieldLabel>
        <Select
          value={draft.role}
          disabled={isStar}
          onValueChange={(value) =>
            value && patch({ role: value as MetricRole })
          }
        >
          <SelectTrigger id="metric-role" className="w-full">
            <SelectValue>
              <span className="inline-flex items-center gap-2 align-middle">
                <Mark>{ROLE_MARK[draft.role]}</Mark>
                {ROLE_LABEL[draft.role]}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>
            {ROLES.map((role) => (
              <SelectItem key={role} value={role}>
                <span className="inline-flex items-center gap-2 align-middle">
                  <Mark>{ROLE_MARK[role]}</Mark>
                  {ROLE_LABEL[role]}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isStar ? (
          <FieldDescription>
            Promote another metric to hand this role on.
          </FieldDescription>
        ) : null}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor="metric-aggregation">Aggregation</FieldLabel>
          <Select
            value={draft.aggregation}
            onValueChange={(value) =>
              value && patch({ aggregation: value as Aggregation })
            }
          >
            <SelectTrigger id="metric-aggregation" className="w-full">
              <SelectValue>{AGGREGATION_LABEL[draft.aggregation]}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false}>
              {AGGREGATIONS.map((key) => (
                <SelectItem key={key} value={key}>
                  {AGGREGATION_LABEL[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="metric-unit">Unit</FieldLabel>
          <Select
            value={draft.unit}
            onValueChange={(value) => value && patch({ unit: value as Unit })}
          >
            <SelectTrigger id="metric-unit" className="w-full">
              <SelectValue>{UNIT_LABEL[draft.unit]}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false}>
              {UNITS.map((key) => (
                <SelectItem key={key} value={key}>
                  {UNIT_LABEL[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      {/* A falling discount is good news; the tone of every delta reads this. */}
      <Field>
        <FieldLabel htmlFor="metric-direction">Better when</FieldLabel>
        <Select
          value={draft.direction}
          onValueChange={(value) =>
            value && patch({ direction: value as Direction })
          }
        >
          <SelectTrigger id="metric-direction" className="w-full">
            <SelectValue>{DIRECTION_LABEL[draft.direction]}</SelectValue>
          </SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>
            {DIRECTIONS.map((key) => (
              <SelectItem key={key} value={key}>
                {DIRECTION_LABEL[key]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {/* Three periods as one small table, so a row reads across: which
          window, the number, and how it moved. */}
      <div
        role="group"
        aria-label="Period values"
        className="grid grid-cols-[minmax(0,1fr)_7.5rem_5.5rem] items-center gap-x-2 gap-y-3"
      >
        <span className={GROUP_LABEL}>Period</span>
        <span className={GROUP_LABEL}>Value</span>
        <span className={GROUP_LABEL}>Change %</span>
        {PERIODS.map((period) => (
          <Fragment key={period}>
            <FieldLabel htmlFor={`metric-${period}-value`}>
              {PERIOD_LABEL[period]}
            </FieldLabel>
            <Input
              id={`metric-${period}-value`}
              type="number"
              inputMode="decimal"
              className="tabular-nums"
              value={draft.values[period].value}
              onChange={(event) => setCell(period, "value", event.target.value)}
            />
            <Input
              type="number"
              inputMode="decimal"
              step="0.1"
              className="tabular-nums"
              aria-label={`${PERIOD_LABEL[period]} change`}
              value={draft.values[period].delta}
              onChange={(event) => setCell(period, "delta", event.target.value)}
            />
          </Fragment>
        ))}
      </div>
      <Field>
        <FieldLabel htmlFor="metric-goal">Goal</FieldLabel>
        <Input
          id="metric-goal"
          placeholder="Leave empty for no goal"
          value={draft.goalLabel}
          onChange={(event) => patch({ goalLabel: event.target.value })}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="metric-goal-progress">Goal progress %</FieldLabel>
        <Input
          id="metric-goal-progress"
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          className="tabular-nums"
          disabled={!draft.goalLabel.trim()}
          value={draft.goalProgress}
          onChange={(event) => patch({ goalProgress: event.target.value })}
        />
      </Field>
    </>
  )
}

/** Where the work is tracked, how it is going, and how much is left. */
function InitiativeFields() {
  const { draft, setDraft } = useMapActions()

  if (draft.kind !== "initiative") return null

  const patch = (next: Partial<typeof draft>) =>
    setDraft((current) =>
      current.kind === "initiative" ? { ...current, ...next } : current
    )

  return (
    <>
      <Field>
        <FieldLabel htmlFor="initiative-source">Tracked in</FieldLabel>
        <Select
          value={draft.source}
          onValueChange={(value) =>
            value && patch({ source: value as SourceKey })
          }
        >
          <SelectTrigger id="initiative-source" className="w-full">
            <SelectValue>
              <span className="inline-flex items-center gap-2 align-middle">
                <Mark>{SOURCE_MARK[draft.source]}</Mark>
                {SOURCE_LABEL[draft.source]}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>
            {SOURCES.map((key) => (
              <SelectItem key={key} value={key}>
                <span className="inline-flex items-center gap-2 align-middle">
                  <Mark>{SOURCE_MARK[key]}</Mark>
                  {SOURCE_LABEL[key]}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {/* The control that picks a status speaks the card's own language. */}
      <Field>
        <FieldLabel htmlFor="initiative-status">Status</FieldLabel>
        <Select
          value={draft.status}
          onValueChange={(value) =>
            value && patch({ status: value as InitiativeStatus })
          }
        >
          <SelectTrigger id="initiative-status" className="w-full">
            <SelectValue>
              <Badge variant={STATUS_CHIP[draft.status]}>
                {STATUS_LABEL[draft.status]}
              </Badge>
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>
            {INITIATIVE_STATUSES.map((key) => (
              <SelectItem key={key} value={key}>
                <Badge variant={STATUS_CHIP[key]}>{STATUS_LABEL[key]}</Badge>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor="initiative-issues">Open issues</FieldLabel>
          <Input
            id="initiative-issues"
            type="number"
            inputMode="numeric"
            min={0}
            className="tabular-nums"
            value={draft.issues}
            onChange={(event) => patch({ issues: event.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="initiative-done">Done %</FieldLabel>
          <Input
            id="initiative-done"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            className="tabular-nums"
            value={draft.done}
            onChange={(event) => patch({ done: event.target.value })}
          />
        </Field>
      </div>
    </>
  )
}

// Below lg the panel rides an overlay sheet; at lg+ it floats over the canvas.
// A 384px panel beside the canvas needs about 1024px before both read well.
const LG_QUERY = "(max-width: 1023px)"

function subscribeBelowLg(onChange: () => void) {
  const query = window.matchMedia(LG_QUERY)

  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

/**
 * The server has no viewport, so this starts on the dock and the first client
 * pass swaps a phone to the sheet.
 */
function useIsBelowLg() {
  return useSyncExternalStore(
    subscribeBelowLg,
    () => window.matchMedia(LG_QUERY).matches,
    () => false
  )
}

export function NodeInspectorPanel() {
  const { baseline, close, draft, open, openedOnLoad } = useMapActions()
  const belowLg = useIsBelowLg()
  // The panel the map opens on load appears in place, and while untouched it
  // stays a dock instead of becoming a sheet over a narrowed window.
  const quiet =
    openedOnLoad && JSON.stringify(draft) === JSON.stringify(baseline)
  const panel = <NodePanel />

  return (
    <>
      {/* Floats inset over the canvas rather than resizing it, so only a
          transform moves. Closed, it clears its inset as well as its width. */}
      {belowLg ? null : (
        <div
          role="complementary"
          aria-label="Card details"
          aria-hidden={!open}
          inert={!open}
          data-instant={(open && openedOnLoad) || undefined}
          className={cn(
            "absolute inset-y-4 end-4 z-10 w-96 transition-[translate] duration-300 ease-in-out data-instant:transition-none motion-reduce:transition-none",
            open ? "translate-x-0" : "translate-x-[calc(100%+1rem)]"
          )}
        >
          {panel}
        </div>
      )}

      {/* Mounted closed so the first open still plays the sheet transition.
          The gutter matches the dock's inset, so the card reads the same. */}
      <Sheet
        open={belowLg && open && !quiet}
        onOpenChange={(next) => !next && close()}
      >
        <SheetContent
          side="right"
          initialFocus={false}
          showCloseButton={false}
          className="w-full p-4 sm:max-w-104"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Card Details</SheetTitle>
            <SheetDescription>
              View or edit this initiative or metric.
            </SheetDescription>
          </SheetHeader>
          {panel}
        </SheetContent>
      </Sheet>
    </>
  )
}