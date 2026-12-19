import { useRef, useState, type ReactNode } from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  ButtonGroup,
  ButtonGroupText,
} from "@/components/ui/button-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"

import {
  COUNTRY_REGION,
  FY_LABEL,
  FY_MONTHS,
  FY_START,
  KPIS,
  monthLabel,
  monthShort,
  REGION_LABEL,
  RETURN_LEVELS,
  type Store,
} from "./data"
import { DotTrend } from "./dot-trend"
import {
  formatChange,
  formatDate,
  formatInteger,
  formatKpi,
  formatPace,
} from "./format"
import { UI_ICONS } from "./icons"
import { baseLabel } from "./kpi-headers"
import { returnLevelOf, type Compare, type Reading } from "./model"
import { FactList, SheetSection } from "./sheet-section"
import {
  NAME_FIELD,
  SHEET_BODY,
  SHEET_SHELL,
  StoreForm,
  type StoreFormActions,
} from "./store-form"
import {
  CAP_BOX,
  CountryFace,
  DotSeparator,
  GoalGauge,
  KpiSwatch,
  LEVEL_DOT,
  LEVEL_LABEL,
  ManagerFace,
  MOVE_LABEL,
  PACE_LABEL,
  ReturnSteps,
  StatusFace,
} from "./value-faces"

export type StoreSheetState =
  { mode: "view" | "edit"; id: string; fromView: boolean } | { mode: "create" }

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "kpis", label: "KPIs" },
  { value: "returns", label: "Returns" },
] as const

type SheetTab = (typeof TABS)[number]["value"]

export interface StoreSheetActions extends StoreFormActions {
  onEdit: (store: Store) => void
  onExport: (store: Store) => void
  onDelete: (store: Store) => void
  /** Shows another store in the open sheet. */
  onOpenStore: (id: string) => void
}

/** Steps through the grid's rows in their current filter. */
function RecordNavigator({
  position,
  onStep,
}: {
  position: { index: number; total: number }
  onStep: (direction: 1 | -1) => void
}) {
  return (
    <ButtonGroup aria-label="Stores in view">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label="Previous store"
        disabled={position.index === 0}
        onClick={() => onStep(-1)}
      >
        {UI_ICONS.previous}
      </Button>
      <ButtonGroupText className="min-w-16 justify-center text-xs tabular-nums">
        {position.index + 1} of {position.total}
      </ButtonGroupText>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label="Next store"
        disabled={position.index === position.total - 1}
        onClick={() => onStep(1)}
      >
        {UI_ICONS.next}
      </Button>
    </ButtonGroup>
  )
}

function OverviewTab({
  store,
  reading,
  month,
  onEdit,
}: {
  store: Store
  reading: Reading
  month: number
  onEdit: () => void
}) {
  const goal = reading.goal
  const gap = goal ? goal.toDate - goal.target : 0
  return (
    <>
      <SheetSection
        title="Goal Pace"
        description={`${FY_LABEL} to the end of ${monthLabel(month)}`}
      >
        {goal ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <GoalGauge
                pace={goal.pace}
                band={goal.band}
                className="size-11"
              />
              <span className="flex flex-col gap-1.5">
                <span className="text-2xl leading-none font-light tabular-nums">
                  {formatPace(goal.pace)}
                </span>
                <span className={cn(CAP_BOX, "text-muted-foreground text-xs")}>
                  {PACE_LABEL[goal.band]}
                </span>
              </span>
            </div>
            <FactList
              facts={[
                {
                  label: `${FY_LABEL} goal`,
                  value: formatKpi("netSales", goal.goal),
                },
                {
                  label: "Goal to date",
                  value: formatKpi("netSales", goal.target),
                },
                {
                  label: "Sales to date",
                  value: formatKpi("netSales", goal.toDate),
                },
                {
                  label: gap >= 0 ? "Ahead by" : "Short by",
                  value: formatKpi("netSales", Math.abs(gap)),
                },
              ]}
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">
              {store.goal === null
                ? `No ${FY_LABEL} goal set yet.`
                : "No sales to pace yet."}
            </span>
            {store.goal === null ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onEdit}
              >
                {UI_ICONS.target}
                Set Goal
              </Button>
            ) : null}
          </div>
        )}
      </SheetSection>
      <SheetSection
        title="Details"
        description="Where it trades and who runs it"
      >
        <FactList
          facts={[
            { label: "Market", value: <CountryFace code={store.market} /> },
            {
              label: "Region",
              value: REGION_LABEL[COUNTRY_REGION[store.market]],
            },
            { label: "Format", value: store.format },
            { label: "Status", value: <StatusFace status={store.status} /> },
            {
              label: "Manager",
              value: <ManagerFace managerId={store.managerId} />,
            },
            {
              label: store.opened ? "Opened" : "Opens",
              value: store.opened
                ? formatDate(store.opened)
                : store.plannedOpening
                  ? formatDate(store.plannedOpening)
                  : "Not planned",
            },
          ]}
        />
      </SheetSection>
    </>
  )
}

function KpisTab({
  reading,
  month,
  compare,
}: {
  reading: Reading
  month: number
  compare: Compare
}) {
  return (
    <SheetSection
      title={`KPIs for ${monthLabel(month)}`}
      description={`${baseLabel(month, compare)}, with the ${FY_LABEL} trend`}
    >
      <ul className="flex flex-col divide-y">
        {KPIS.map((kpi) => {
          const item = reading.kpis[kpi.id]
          return (
            <li
              key={kpi.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_140px_9rem]"
            >
              <span className="flex min-w-0 items-center gap-2">
                <KpiSwatch id={kpi.id} />
                <span className={cn(CAP_BOX, "truncate text-sm font-medium")}>
                  {kpi.label}
                </span>
              </span>
              <DotTrend
                trend={kpi.id}
                label={kpi.label}
                values={item.trend}
                picked={month - FY_START}
                format={(value) => formatKpi(kpi.id, value)}
                rows={6}
                readout
                className="max-sm:hidden"
              />
              <span className="flex flex-col items-end gap-1 tabular-nums">
                <span className="text-sm font-semibold">
                  {item.value === null
                    ? "No sales"
                    : formatKpi(kpi.id, item.value)}
                </span>
                <span className="text-muted-foreground text-xs whitespace-nowrap">
                  {item.change === null || item.move === null
                    ? item.value === null
                      ? ""
                      : "New"
                    : `${formatChange(kpi.id, item.change)}, ${MOVE_LABEL[item.move].toLowerCase()}`}
                </span>
              </span>
            </li>
          )
        })}
      </ul>
    </SheetSection>
  )
}

function ReturnsTab({ store, reading }: { store: Store; reading: Reading }) {
  const rates = reading.kpis.returnRate.trend
  const levels = [
    {
      level: "healthy",
      limit: `up to ${(RETURN_LEVELS.healthy * 100).toFixed(1)}%`,
    },
    {
      level: "watch",
      limit: `up to ${(RETURN_LEVELS.watch * 100).toFixed(0)}%`,
    },
    { level: "high", limit: `over ${(RETURN_LEVELS.watch * 100).toFixed(0)}%` },
  ] as const
  return (
    <>
      <SheetSection
        title="Return Rate"
        description={`${FY_LABEL} by month, colored by level`}
      >
        <div className="flex flex-col gap-2">
          <ReturnSteps rates={rates} levelOf={returnLevelOf} className="h-24" />
          <div aria-hidden="true" className="flex">
            {FY_MONTHS.map((month) => (
              <span
                key={month}
                className="text-muted-foreground flex-1 text-center text-xs"
              >
                {monthShort(month).slice(0, 1)}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1">
            {levels.map((item) => (
              <span
                key={item.level}
                className="flex h-4 items-center gap-1.5 text-xs"
              >
                <span
                  aria-hidden="true"
                  className={cn("size-2 rounded-full", LEVEL_DOT[item.level])}
                />
                <span className={CAP_BOX}>{LEVEL_LABEL[item.level]}</span>
                <span className={cn(CAP_BOX, "text-muted-foreground")}>
                  {item.limit}
                </span>
              </span>
            ))}
          </div>
        </div>
      </SheetSection>
      <SheetSection title="By Month" description="Units sold and returned">
        <table className="w-full text-sm tabular-nums">
          <caption className="sr-only">
            {store.name} returns by month, {FY_LABEL}
          </caption>
          <thead className="text-muted-foreground text-xs">
            <tr>
              <th scope="col" className="pb-2 text-start font-medium">
                Month
              </th>
              <th scope="col" className="pb-2 text-end font-medium">
                Units
              </th>
              <th scope="col" className="pb-2 text-end font-medium">
                Returned
              </th>
              <th scope="col" className="pb-2 text-end font-medium">
                Rate
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {[...FY_MONTHS].reverse().map((month) => {
              const totals = store.months[month]
              const rate =
                totals && totals.units > 0
                  ? totals.returnedUnits / totals.units
                  : null
              const level = returnLevelOf(rate)
              return (
                <tr key={month}>
                  <td className="py-1.5">{monthLabel(month)}</td>
                  <td className="py-1.5 text-end">
                    {totals ? formatInteger(totals.units) : ""}
                  </td>
                  <td className="py-1.5 text-end">
                    {totals ? formatInteger(totals.returnedUnits) : ""}
                  </td>
                  <td className="py-1.5">
                    {level ? (
                      <span className="flex items-center justify-end gap-1.5">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-1.5 rounded-full",
                            LEVEL_DOT[level]
                          )}
                        />
                        {formatKpi("returnRate", rate)}
                        <span className="sr-only">, {LEVEL_LABEL[level]}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground flex justify-end">
                        No sales
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </SheetSection>
    </>
  )
}

function StoreView({
  store,
  reading,
  month,
  compare,
  position,
  onStep,
  tab,
  onTabChange,
  actions,
}: {
  store: Store
  reading: Reading
  month: number
  compare: Compare
  position: { index: number; total: number } | null
  onStep: (direction: 1 | -1) => void
  tab: SheetTab
  onTabChange: (tab: SheetTab) => void
  actions: StoreSheetActions
}) {
  return (
    <>
      <div className="flex shrink-0 flex-col border-b px-5 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground min-w-0 truncate font-mono text-xs">
            {store.id}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {position ? (
              <RecordNavigator position={position} onStep={onStep} />
            ) : null}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="More actions"
                  />
                }
              >
                {UI_ICONS.more}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-44">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Store</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => actions.onEdit(store)}>
                    {UI_ICONS.edit}
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => actions.onExport(store)}>
                    {UI_ICONS.download}
                    Export CSV
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => actions.onDelete(store)}
                  >
                    {UI_ICONS.trash}
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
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
          </div>
        </div>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2">
          <SheetTitle className="min-w-0 truncate text-lg">
            {store.name}
          </SheetTitle>
          <StatusFace status={store.status} />
        </div>
        <SheetDescription className="mt-1">
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            <CountryFace code={store.market} />
            <DotSeparator />
            <span>{store.format}</span>
            <DotSeparator />
            <ManagerFace managerId={store.managerId} />
          </span>
        </SheetDescription>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => actions.onEdit(store)}>
            {UI_ICONS.edit}
            Edit
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => actions.onExport(store)}
          >
            {UI_ICONS.download}
            Export CSV
          </Button>
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = TABS.find((item) => item.value === value)
          if (next) onTabChange(next.value)
        }}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <div className="shrink-0 border-b px-5">
          <TabsList
            variant="line"
            className="no-scrollbar -mb-px h-10! max-w-full gap-5 overflow-x-auto bg-transparent p-0"
          >
            {TABS.map((item) => (
              <TabsTrigger
                key={item.value}
                value={item.value}
                className="h-full! flex-none px-0 text-sm font-medium after:-bottom-px!"
              >
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <div className={SHEET_BODY}>
          <div className="flex flex-col gap-3 px-5 py-5">
            <TabsContent value="overview" className="flex flex-col gap-3">
              <OverviewTab
                store={store}
                reading={reading}
                month={month}
                onEdit={() => actions.onEdit(store)}
              />
            </TabsContent>
            <TabsContent value="kpis" className="flex flex-col gap-3">
              <KpisTab reading={reading} month={month} compare={compare} />
            </TabsContent>
            <TabsContent value="returns" className="flex flex-col gap-3">
              <ReturnsTab store={store} reading={reading} />
            </TabsContent>
          </div>
        </div>
      </Tabs>
    </>
  )
}

export function StoreSheet({
  state,
  store,
  reading,
  month,
  compare,
  order,
  names,
  open,
  onOpenChange,
  returnFocus,
  actions,
}: {
  /** The retained state: still set while the sheet animates out. */
  state: StoreSheetState | null
  store: Store | null
  reading: Reading | null
  month: number
  compare: Compare
  /** The grid's store rows in view, in order, for the navigator. */
  order: string[]
  names: Set<string>
  open: boolean
  onOpenChange: (open: boolean) => void
  returnFocus: () => HTMLElement | boolean
  actions: StoreSheetActions
}) {
  const popupRef = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState<SheetTab>("overview")
  const [announcement, setAnnouncement] = useState("")
  const viewing = state?.mode === "view"

  // Each fresh open starts on Overview; stepping and editing keep the tab.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setTab("overview")
  }

  let body: ReactNode = <SheetTitle className="sr-only">Store</SheetTitle>
  if (state?.mode === "create") {
    body = (
      <StoreForm
        key="create"
        store={null}
        names={names}
        fromView={false}
        actions={actions}
      />
    )
  } else if (state && store && reading) {
    const index = order.indexOf(store.id)
    const position = index >= 0 ? { index, total: order.length } : null
    body =
      state.mode === "edit" ? (
        <StoreForm
          key={`edit-${store.id}`}
          store={store}
          names={names}
          fromView={state.fromView}
          actions={actions}
        />
      ) : (
        <StoreView
          key={store.id}
          store={store}
          reading={reading}
          month={month}
          compare={compare}
          position={position}
          onStep={(direction) => {
            const next = order[index + direction]
            if (!next) return
            setAnnouncement(`Store ${index + direction + 1} of ${order.length}`)
            actions.onOpenStore(next)
          }}
          tab={tab}
          onTabChange={setTab}
          actions={actions}
        />
      )
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={popupRef}
        side="right"
        showCloseButton={false}
        // The view focuses the panel itself; a form opens on its Name field.
        initialFocus={() =>
          viewing
            ? (popupRef.current ?? true)
            : (popupRef.current?.querySelector<HTMLElement>(NAME_FIELD) ?? true)
        }
        finalFocus={returnFocus}
        className={SHEET_SHELL}
      >
        {body}
        <span role="status" className="sr-only">
          {announcement}
        </span>
      </SheetContent>
    </Sheet>
  )
}