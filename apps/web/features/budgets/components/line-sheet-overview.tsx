import { Badge } from "@/components/reui/badge"
import { Frame, FramePanel } from "@/components/reui/frame"
import { Progress } from "@/components/reui/progress"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

import { BudgetForecast } from "./budget-forecast"
import {
  actualOf,
  budgetOf,
  forecastOf,
  overUnderOf,
  vendorNameOf,
} from "./budget-math"
import { budgetUsedOf, dayNumber, forecastEndOf } from "./burn-math"
import { WORKSTREAMS, type Line } from "./data"
import { formatMoney, formatShort, formatSigned, plural } from "./format"
import { FramedSection } from "./line-sheet-parts"
import { CAP_BOX, CAP_TRUNCATE, LineMark, toneOf } from "./value-faces"

const percentOfBudget = (amount: number, budget: number) =>
  budget === 0 ? 0 : Math.round((Math.abs(amount) / budget) * 100)

// ── Overview ──

/** What the line has spent against its budget, where the forecast lands on
 *  the same bar, and when it finishes. */
function SpendCard({ line }: { line: Line }) {
  const budget = budgetOf(line)
  const actual = actualOf(line)
  const forecast = forecastOf(line)
  const overUnder = budget - forecast
  const finish = forecastEndOf(line)
  const slipDays = dayNumber(finish) - dayNumber(line.end)
  const overMax = Math.max(forecast, actual)
  const top = Math.max(1, budget, forecast, actual)
  const at = (value: number) => `${(value / top) * 100}%`
  const over = overUnder < 0

  return (
    <Frame dense spacing="default" className="min-w-0">
      <FramePanel className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <span className={cn("text-sm font-medium", CAP_BOX)}>支出</span>
          <span
            className={cn(
              "text-xs tabular-nums",
              slipDays > 0
                ? "text-destructive/70 dark:text-destructive"
                : "text-muted-foreground",
              CAP_BOX
            )}
          >
            {`预计完成 ${formatShort(finish)}`}
            {slipDays === 0
              ? ""
              : `，${plural(Math.abs(slipDays), "天", "天")}${slipDays > 0 ? "延期" : "提前"}`}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "text-2xl font-semibold tracking-tight tabular-nums",
              CAP_BOX
            )}
          >
            {formatMoney(actual)}
          </span>
          {overUnder !== 0 ? (
            <Badge
              variant={over ? "destructive-light" : "success-light"}
              size="lg"
              className="tabular-nums"
            >
              {`${over ? "+" : "−"}${percentOfBudget(overUnder, budget)}% 较预算`}
            </Badge>
          ) : null}
        </div>
        {/* Spent against the budget; the forecast only when it says more
            than the figures above it. The gap itself is the note below. */}
        <p
          className={cn("text-sm text-muted-foreground tabular-nums", CAP_BOX)}
        >
          {`已支出 ${formatMoney(budget)} 的 ${Math.round(budgetUsedOf(line) * 100)}%`}
          {forecast !== actual && forecast !== budget ? (
            <>
              {"，预测 "}
              <span
                className={cn(
                  "font-medium",
                  over
                    ? "text-destructive/70 dark:text-destructive"
                    : toneOf(overUnder)
                )}
              >
                {formatMoney(forecast)}
              </span>
            </>
          ) : null}
        </p>
        {/* The track is the budget; forecast and actual paint over it, and any
            overrun continues in a second stacked Progress segment past the
            track's end. Layered ReUI Progress bars keep the four meanings. */}
        <div aria-hidden="true" className="flex h-2 w-full items-stretch">
          <div className="grid min-w-0" style={{ width: at(budget) }}>
            <Progress
              value={100}
              className="col-start-1 row-start-1 h-full rounded-full bg-muted"
            />
            {forecast > actual ? (
              <Progress
                value={budget > 0 ? (Math.min(forecast, budget) / budget) * 100 : 0}
                className={cn(
                  "col-start-1 row-start-1 h-full bg-info/30",
                  over ? "rounded-s-full" : "rounded-full"
                )}
              />
            ) : null}
            <Progress
              value={budget > 0 ? (Math.min(actual, budget) / budget) * 100 : 0}
              className={cn(
                "col-start-1 row-start-1 h-full bg-info",
                actual > budget ? "rounded-s-full" : "rounded-full"
              )}
            />
          </div>
          {overMax > budget ? (
            <div className="grid min-w-0" style={{ width: at(overMax - budget) }}>
              {forecast > budget ? (
                <Progress
                  value={
                    overMax > budget
                      ? ((Math.min(forecast, overMax) - budget) /
                          (overMax - budget)) *
                        100
                      : 0
                  }
                  className="col-start-1 row-start-1 h-full rounded-e-full bg-destructive/30"
                />
              ) : null}
              {actual > budget ? (
                <Progress
                  value={
                    overMax > budget
                      ? ((actual - budget) / (overMax - budget)) * 100
                      : 0
                  }
                  className="col-start-1 row-start-1 h-full bg-destructive"
                />
              ) : null}
            </div>
          ) : null}
        </div>
        {/* A key only for what the bar draws: a closed line has nothing
            left to forecast, and a forecast on budget hides the track. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground tabular-nums">
          {actual > 0 ? (
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-info" />
              <span className={CAP_BOX}>实际</span>
            </span>
          ) : null}
          {forecast > actual ? (
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-info/30" />
              <span className={CAP_BOX}>预测</span>
            </span>
          ) : null}
          {over ? (
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-destructive/30" />
              <span className={CAP_BOX}>超支</span>
            </span>
          ) : null}
          {forecast !== budget ? (
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-muted" />
              <span className={CAP_BOX}>预算</span>
            </span>
          ) : null}
        </div>
      </FramePanel>
    </Frame>
  )
}

export function OverviewTab({
  line,
  related,
  relatedTitle,
  onOpenLine,
  onDecide,
}: {
  line: Line
  related: Line[]
  relatedTitle: string
  onOpenLine: (lineId: string) => void
  /** Opens the Decision tab from the forecast note. */
  onDecide: () => void
}) {
  return (
    <>
      <SpendCard line={line} />

      <FramedSection
        title="预算与预测"
        hint="计划、实际与截至目前预测"
      >
        <BudgetForecast line={line} onDecide={onDecide} />
      </FramedSection>

      {related.length > 0 ? (
        <FramedSection
          title={relatedTitle}
          hint={`${plural(related.length, "条其他明细", "条其他明细")}，含预测与结余`}
          flush
        >
          <ul className="flex flex-col">
            {related.map((item) => {
              const balance = overUnderOf(item)
              return (
                <li key={item.id} className="border-b last:border-b-0">
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => onOpenLine(item.id)}
                    className="grid h-auto w-full shrink grid-cols-[minmax(0,1fr)_6rem] items-center justify-start gap-3 rounded-none border-0 bg-transparent px-4 py-3 text-start text-sm font-normal whitespace-normal outline-none hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset active:not-aria-[haspopup]:translate-y-0"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <LineMark line={item} />
                      {/* Cap boxes only, so the text block is its ink and
                          the mark and the badge centre on it. */}
                      <span className="flex min-w-0 flex-col gap-2">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className={CAP_TRUNCATE}>{item.name}</span>
                          <span
                            className={cn("shrink-0 tabular-nums", CAP_BOX)}
                          >
                            {formatMoney(forecastOf(item))}
                          </span>
                        </span>
                        {/* What differs down the list: workstream or vendor. */}
                        <span
                          className={cn(
                            "text-xs text-muted-foreground/70",
                            CAP_TRUNCATE
                          )}
                        >
                          {relatedTitle === "同供应商"
                            ? WORKSTREAMS[item.workstream].label
                            : vendorNameOf(item)}
                        </span>
                      </span>
                    </span>
                    <Badge
                      variant={
                        balance < 0
                          ? "destructive-light"
                          : balance > 0
                            ? "success-light"
                            : "outline"
                      }
                      className="justify-self-end tabular-nums"
                    >
                      {formatSigned(balance)}
                    </Badge>
                  </Button>
                </li>
              )
            })}
          </ul>
        </FramedSection>
      ) : null}
    </>
  )
}
