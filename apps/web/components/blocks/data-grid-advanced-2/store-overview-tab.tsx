import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/reui/alert"
import { cn } from "cn"

import { Button } from "@/components/ui/button"

import { FY_LABEL, MANAGER_BY_ID, PRIOR_FY_LABEL, REGION_LABEL } from "./data"
import { UI_ICONS } from "./icons"
import { FactList, Muted, SheetSection } from "./sheet-section"
import { STATUS_ACTION } from "./store-cells"
import {
  attainmentToneOf,
  changeToneOf,
  COST_LABEL,
  COST_LINES,
  formatArea,
  formatCompactCurrency,
  formatInteger,
  formatPercent,
  formatSignedCurrency,
  formatSignedPercent,
  formatWholeCurrency,
  formatWholePercent,
  marginToneOf,
  monthlyOf,
  openingOf,
  quartersOf,
  type CostLine,
  type StoreRecord,
} from "./store-metrics"
import {
  ATTAINMENT_BAR_TONE,
  AttainmentCaption,
  CHANGE_TEXT,
  DIRECTION_TEXT,
  GeoPathFace,
  ManagerFace,
  MARGIN_BAR_TONE,
  MarginFace,
  MiniBar,
  type BarTone,
} from "./value-faces"

export type CostShares = Record<CostLine, number>

/** One line per open section; the sheet keeps them across stores. */
export interface SectionState {
  isOpen: (id: string) => boolean
  setOpen: (id: string, open: boolean) => void
}

/** A cost line this far above the group's share of sales reads as a watch. */
const COST_WATCH = 0.03

/** The cost line furthest above the group's share of sales. */
function worstCostOf(store: StoreRecord, group: CostShares) {
  const shares: CostShares = {
    cogs: (store.sales - store.grossProfit) / store.sales,
    labor: store.labor / store.sales,
    occupancy: store.occupancy / store.sales,
    otherOpex: store.otherOpex / store.sales,
  }
  const line = COST_LINES.reduce((worst, next) =>
    shares[next] - group[next] > shares[worst] - group[worst] ? next : worst
  )
  return { line, share: shares[line], group: group[line] }
}

/** Pinned above the sections: why this store needs a look, from its numbers. */
function StateAlert({
  store,
  groupShares,
  onViewTrend,
  onSetStatus,
}: {
  store: StoreRecord
  groupShares: CostShares | null
  onViewTrend: () => void
  onSetStatus: () => void
}) {
  const action = STATUS_ACTION[store.status]

  if (store.status === "Refit") {
    const loss = store.operatingProfit < 0
    return (
      <Alert variant="warning">
        {UI_ICONS.refit}
        <AlertTitle>In Refit</AlertTitle>
        <AlertAction>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={onSetStatus}
          >
            {action.label}
          </Button>
        </AlertAction>
        <AlertDescription>
          {store.yoy === null
            ? "The floor is closed for the refit."
            : `Net sales ${store.yoy < 0 ? "fell" : "rose"} ${formatPercent(Math.abs(store.yoy))} against ${PRIOR_FY_LABEL} with the floor closed.`}
          {loss
            ? ` The year closed on a ${formatCompactCurrency(-store.operatingProfit)} operating loss.`
            : ""}
        </AlertDescription>
      </Alert>
    )
  }

  if (store.status === "Pre-opening") {
    const costs = store.labor + store.occupancy + store.otherOpex
    return (
      <Alert variant="info">
        {UI_ICONS.calendar}
        <AlertTitle>Pre-opening</AlertTitle>
        <AlertAction>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={onSetStatus}
          >
            {action.label}
          </Button>
        </AlertAction>
        <AlertDescription>
          {store.plannedOpening
            ? `${openingOf(store)}.`
            : "No opening date set yet."}{" "}
          {costs > 0
            ? `Fit-out has cost ${formatCompactCurrency(costs)} so far.`
            : "No costs booked yet."}
        </AlertDescription>
      </Alert>
    )
  }

  if (store.operatingProfit >= 0 || store.sales <= 0) return null
  const worst = groupShares ? worstCostOf(store, groupShares) : null

  return (
    <Alert variant="destructive">
      {UI_ICONS.warning}
      <AlertTitle>Operating Loss</AlertTitle>
      <AlertAction>
        <Button type="button" size="xs" variant="outline" onClick={onViewTrend}>
          View Trend
        </Button>
      </AlertAction>
      <AlertDescription>
        {`Lost ${formatCompactCurrency(-store.operatingProfit)} on ${formatCompactCurrency(store.sales)} of ${FY_LABEL} sales.`}
        {worst
          ? ` ${COST_LABEL[worst.line]} takes ${formatPercent(worst.share)} of sales against ${formatPercent(worst.group)} across the group.`
          : ""}
      </AlertDescription>
    </Alert>
  )
}

/** The bar cell: its own full row in a narrow sheet, the second column in a wide one. */
const BAR_CELL =
  "col-span-3 row-start-2 @md/section:col-span-1 @md/section:row-start-auto"

type PnlLine = {
  key: string
  label: string
  value: number
  /** A subtotal line carries weight and a rule above it. */
  total?: boolean
  /** A cost line, judged against the group's share of sales. */
  cost?: CostLine
}

function PnlList({
  store,
  groupShares,
}: {
  store: StoreRecord
  groupShares: CostShares | null
}) {
  const lines: PnlLine[] = [
    { key: "sales", label: "Net sales", value: store.sales },
    {
      key: "cogs",
      label: COST_LABEL.cogs,
      value: -(store.sales - store.grossProfit),
      cost: "cogs",
    },
    {
      key: "gross",
      label: "Gross profit",
      value: store.grossProfit,
      total: true,
    },
    {
      key: "labor",
      label: COST_LABEL.labor,
      value: -store.labor,
      cost: "labor",
    },
    {
      key: "occupancy",
      label: COST_LABEL.occupancy,
      value: -store.occupancy,
      cost: "occupancy",
    },
    {
      key: "other",
      label: COST_LABEL.otherOpex,
      value: -store.otherOpex,
      cost: "otherOpex",
    },
    {
      key: "operating",
      label: "Operating profit",
      value: store.operatingProfit,
      total: true,
    },
  ]
  const hasSales = store.sales > 0
  // Sales and subtotals read as magnitude, costs muted unless they run above
  // the group, and the result takes its margin's state.
  const toneOf = (line: PnlLine, share: number): BarTone => {
    if (line.key === "operating")
      return MARGIN_BAR_TONE[marginToneOf(store.margin)]
    if (!line.cost) return "magnitude"
    const group = groupShares?.[line.cost]
    return group !== undefined && share - group >= COST_WATCH
      ? "warning"
      : "muted"
  }

  return (
    <ul className="flex flex-col">
      {lines.map((line) => {
        const ratio = hasSales ? line.value / store.sales : 0
        const share = Math.abs(ratio)
        const tone = toneOf(line, share)
        return (
          <li
            key={line.key}
            // Narrow sheets drop the bar to its own line under the label.
            className={cn(
              "grid grid-cols-[minmax(0,1fr)_5.5rem_3rem] items-center gap-x-3 gap-y-1 py-1.5 text-sm @md/section:grid-cols-[8rem_minmax(0,1fr)_5.5rem_3rem]",
              line.total && "mt-1 border-t py-2 font-medium"
            )}
          >
            <span
              className={cn(
                "truncate",
                line.total ? "text-foreground" : "text-muted-foreground"
              )}
            >
              {line.label}
            </span>
            <MiniBar
              share={Math.min(1, share)}
              tone={tone}
              className={BAR_CELL}
            />
            <span
              className={cn(
                "text-right tabular-nums",
                line.key === "operating" && line.value < 0
                  ? DIRECTION_TEXT.down
                  : "text-foreground"
              )}
            >
              {formatCompactCurrency(line.value)}
            </span>
            {/* The result line keeps its sign: it is the operating margin. */}
            <span className="text-muted-foreground text-right text-xs tabular-nums">
              {!hasSales
                ? "None"
                : line.key === "operating"
                  ? formatPercent(ratio)
                  : formatWholePercent(share)}
              {tone === "warning" && line.cost && groupShares ? (
                <span className="sr-only">
                  , above the group&apos;s{" "}
                  {formatWholePercent(groupShares[line.cost])}
                </span>
              ) : null}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/** The plan, then how far sales came toward it on the block's one bar. */
function PlanFact({ store }: { store: StoreRecord }) {
  if (store.plan === null) return <Muted>No plan</Muted>
  return (
    <>
      <span>{formatCompactCurrency(store.plan)}</span>
      {store.attainment === null ? null : (
        <>
          <MiniBar
            share={Math.min(1, store.attainment)}
            tone={ATTAINMENT_BAR_TONE[attainmentToneOf(store.attainment)]}
            className="max-w-24"
          />
          <AttainmentCaption attainment={store.attainment} />
        </>
      )}
    </>
  )
}

/** The dollar change in its severity text, then the percent the grid shows. */
function ChangeFact({ store }: { store: StoreRecord }) {
  return (
    <>
      <span className={CHANGE_TEXT[changeToneOf(store.changePct)]}>
        {formatSignedCurrency(store.change)}
      </span>
      <Muted>
        {store.changePct === null
          ? `No ${PRIOR_FY_LABEL} profit`
          : formatSignedPercent(store.changePct)}
      </Muted>
    </>
  )
}

/** Each quarter's share of the year's sales, then its result. */
function QuarterList({ store }: { store: StoreRecord }) {
  const quarters = quartersOf(monthlyOf(store))
  return (
    <ul className="flex flex-col">
      {quarters.map((quarter, index) => (
        <li
          key={quarter.key}
          className={cn(
            "grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_4rem] items-center gap-x-3 px-(--frame-panel-px) py-2 text-sm @md/section:grid-cols-[6.5rem_minmax(0,1fr)_4.5rem_4.5rem_4rem]",
            index > 0 && "border-t"
          )}
        >
          <span className="flex min-w-0 flex-col">
            <span className="text-foreground font-medium">{quarter.label}</span>
            <span className="text-muted-foreground truncate text-xs">
              {quarter.months}
            </span>
          </span>
          <MiniBar
            share={store.sales > 0 ? quarter.sales / store.sales : 0}
            tone="magnitude"
            className="hidden @md/section:flex"
          />
          <span className="text-foreground text-right tabular-nums">
            {formatCompactCurrency(quarter.sales)}
          </span>
          <span
            className={cn(
              "text-right tabular-nums",
              quarter.profit < 0 ? DIRECTION_TEXT.down : "text-foreground"
            )}
          >
            {formatCompactCurrency(quarter.profit)}
          </span>
          <span className="flex justify-end">
            <MarginFace margin={quarter.margin} />
          </span>
        </li>
      ))}
    </ul>
  )
}

export function StoreOverviewTab({
  store,
  count,
  groupShares,
  sections,
  onViewTrend,
  onSetStatus,
}: {
  store: StoreRecord
  /** Stores in the full set, the denominator for both ranks. */
  count: number
  groupShares: CostShares | null
  sections: SectionState
  onViewTrend: () => void
  onSetStatus: () => void
}) {
  const manager = MANAGER_BY_ID.get(store.managerId)
  return (
    <>
      <StateAlert
        store={store}
        groupShares={groupShares}
        onViewTrend={onViewTrend}
        onSetStatus={onSetStatus}
      />
      <SheetSection
        title="P&L"
        description={
          store.sales > 0
            ? `${FY_LABEL} lines as a share of sales`
            : `${FY_LABEL}, costs before the first sale`
        }
        open={sections.isOpen("pnl")}
        onOpenChange={(open) => sections.setOpen("pnl", open)}
      >
        <PnlList store={store} groupShares={groupShares} />
      </SheetSection>
      <SheetSection
        title="Details"
        description="Where it trades, who runs it, how it tracks"
        open={sections.isOpen("details")}
        onOpenChange={(open) => sections.setOpen("details", open)}
      >
        <FactList
          facts={[
            { label: "Location", value: <GeoPathFace place={store} /> },
            { label: "Region", value: REGION_LABEL[store.region] },
            { label: "Format", value: store.format },
            {
              label: "Manager",
              value: (
                <>
                  <ManagerFace managerId={store.managerId} />
                  {manager ? <Muted>{manager.role}</Muted> : null}
                </>
              ),
            },
            { label: "Opened", value: openingOf(store) },
            { label: "Selling area", value: formatArea(store.area) },
            {
              label: "Sales per m²",
              value:
                store.salesPerM2 === null
                  ? "No sales"
                  : formatWholeCurrency(store.salesPerM2),
            },
            {
              label: `${FY_LABEL} plan`,
              value: <PlanFact store={store} />,
            },
            {
              label: `Profit vs ${PRIOR_FY_LABEL}`,
              value: <ChangeFact store={store} />,
            },
            {
              label: "Ranks",
              value: (
                <>
                  <span>
                    {formatInteger(store.salesRank)} sales,{" "}
                    {formatInteger(store.profitRank)} profit
                  </span>
                  <Muted>of {formatInteger(count)}</Muted>
                </>
              ),
            },
          ]}
        />
      </SheetSection>
      <SheetSection
        title="Quarters"
        description="Quarters sum to the year"
        open={sections.isOpen("quarters")}
        onOpenChange={(open) => sections.setOpen("quarters", open)}
        flush
      >
        <QuarterList store={store} />
      </SheetSection>
    </>
  )
}