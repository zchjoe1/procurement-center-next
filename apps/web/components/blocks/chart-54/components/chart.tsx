"use client"

/**
 * 年度采购计划: a budget rose of amortized cloud cost, a wedge per category as
 * wide as its budget and as long as its use, beside a budget watch panel;
 * opening a category turns the rose to point at its services. Customize: data.ts.
 */
import { useCallback, useState } from "react"
import {
  Frame,
  FrameDescription,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { toast } from "sonner"

import { BudgetRose } from "./budget-rose"
import { download, summaryOf, tableOf } from "./chart-exports"
import { ChartToolbar, type ChartActions } from "./chart-toolbar"
import {
  CONNECT_COMMAND,
  DEFAULT_VIEW,
  type CategoryKey,
  type ViewState,
} from "./data"
import { useDemoState, useFrozenDemo } from "./demo-state"
import { formatSpan, formatUse } from "./format"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON } from "./icons"
import { PANEL_VARIANTS, type Scene, type SceneDirection } from "./scene-motion"
import { buildSpendFor, rangeOf, SPEND, statusOf, type Spend } from "./spend"
import { planDataOf } from "./data"
import type { AnnualPlan } from "../../../../features/reports-plan/data/annual-plans"
import { CategoryServices, CategoryWatch } from "./spend-panel"
import { SpendEmpty, SpendError, SpendSkeleton } from "./spend-states"
import { DotSeparator, Fact, LegendKey } from "./value-faces"

const DEMO_STATES = ["empty", "loading", "error"] as const

/** The rose and its panel side by side, the rose a little wider. */
const SPLIT =
  "grid gap-(--frame-gap) @2xl/c54:grid-cols-[minmax(0,4fr)_minmax(0,3fr)]"

const sameView = (a: ViewState, b: ViewState) =>
  a.range === b.range && a.focus === b.focus && a.sort === b.sort

async function copyText(text: string, title: string, description: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(title, { icon: TOAST_SUCCESS_ICON, description })
  } catch {
    toast.error("Copy failed", {
      icon: TOAST_ERROR_ICON,
      description: "The browser blocked clipboard access.",
    })
  }
}

/** What the rose shows, for a reader that cannot see it. */
const roseLabel = (spend: Spend, range: string) =>
  `各品类完成率，${range}: ${spend.categories
    .map((row) => {
      const status = statusOf(row.use)
      return `${row.label} ${formatUse(row.use ?? 0)}${status === "over" ? "，超计划" : status === "risk" ? "，接近达标" : ""}`
    })
    .join("; ")}`

/** The rose and its panel. The pointed row lives here, so a hover never
 *  re-renders the header or the toolbar. */
function SpendSplit({
  spend,
  view,
  onFocusChange,
  year = 2026,
  plan,
}: {
  spend: Spend
  view: ViewState
  onFocusChange: (focus: CategoryKey | null) => void
  year?: number
  plan?: AnnualPlan | null
}) {
  const planData = planDataOf(year, plan)
  // The wedge or row pointed at, which the hole reads out.
  const [spot, setSpot] = useState<string | null>(null)
  const open = spend.categories.find((row) => row.key === view.focus) ?? null
  // Which way the panel travels, held until the next change, and the
  // category just closed, whose row takes focus back.
  const [stage, setStage] = useState<{
    focus: CategoryKey | null
    direction: SceneDirection
    returnTo: CategoryKey | null
  }>({ focus: view.focus, direction: 0, returnTo: null })
  if (stage.focus !== view.focus) {
    setStage({
      focus: view.focus,
      direction: view.focus ? 1 : -1,
      returnTo: view.focus ? null : stage.focus,
    })
    setSpot(null)
  }
  const frozen = useFrozenDemo()
  const reduced = useReducedMotion()
  const scene: Scene = { direction: reduced ? 0 : stage.direction, frozen }
  // An open wedge points at its panel: beside the rose, or below it once
  // the panels stack.
  const [pointTo, setPointTo] = useState<0 | 90>(0)
  const splitRef = useCallback((node: HTMLDivElement | null) => {
    if (!node) return
    const observer = new ResizeObserver(() => {
      const [rose, panel] = node.children
      setPointTo(
        rose &&
          panel &&
          panel.getBoundingClientRect().top > rose.getBoundingClientRect().top
          ? 90
          : 0
      )
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    // The grid stretches both panels to the panel's height, which every
    // view shares, so opening a category never moves the card's edges.
    <div ref={splitRef} className={SPLIT}>
      {/* Square on its own row, so a stacked rose keeps its size. */}
      <FramePanel className="aspect-square @2xl/c54:aspect-auto">
        <BudgetRose
          spend={spend}
          focus={view.focus}
          onFocusChange={onFocusChange}
          spot={spot}
          onSpotChange={setSpot}
          pointTo={pointTo}
          budgets={planData?.budgets}
          categories={planData?.keys}
          colors={planData?.colors}
          label={roseLabel(spend, rangeOf(view.range).name)}
        />
      </FramePanel>
      {/* The views share one cell, so the height holds, and each carries the
          panel's inset, so a full-width push clears the clip entirely. */}
      <FramePanel className="grid p-0!">
        <AnimatePresence initial={false} custom={scene}>
          <motion.div
            key={view.focus ?? "all"}
            custom={scene}
            variants={PANEL_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="col-start-1 row-start-1 min-w-0 px-(--frame-panel-px) py-(--frame-panel-py)"
          >
            {open ? (
              <CategoryServices
                spend={spend}
                open={open}
                spot={spot}
                onSpotChange={setSpot}
                onBack={() => onFocusChange(null)}
              />
            ) : (
              <CategoryWatch
                spend={spend}
                sort={view.sort}
                spot={spot}
                returnTo={stage.returnTo}
                onSpotChange={setSpot}
                onOpen={onFocusChange}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </FramePanel>
    </div>
  )
}

export function Chart({ year = 2026, plan }: { year?: number; plan?: AnnualPlan | null } = {}) {
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW)
  const demo = useDemoState(DEMO_STATES)
  const [recovered, setRecovered] = useState(false)
  const state = recovered ? null : demo

  const planData = planDataOf(year, plan)
  const spend = buildSpendFor(year, view.range, plan) ?? SPEND.y2026
  const open = spend.categories.find((row) => row.key === view.focus) ?? null

  const patchView = useCallback(
    (patch: Partial<ViewState>) =>
      setView((current) => ({ ...current, ...patch })),
    []
  )
  const setFocus = useCallback(
    (focus: CategoryKey | null) => patchView({ focus }),
    [patchView]
  )

  const actions: ChartActions = {
    downloadCsv: () => {
      const name = `cloud-spend-${view.focus ?? "all"}-${view.range}.csv`
      download(name, tableOf(spend, view.focus, ","), "text/csv")
      toast.success("CSV downloaded", {
        icon: TOAST_SUCCESS_ICON,
        description: `${name}, one row per service.`,
      })
    },
    copyData: () =>
      void copyText(
        tableOf(spend, view.focus, "\t"),
        "Data copied",
        "One row per service, ready to paste."
      ),
    copySummary: () =>
      void copyText(summaryOf(spend), "Summary copied", "Ready to paste."),
    resetView: () => setView(DEFAULT_VIEW),
  }

  return (
    <Frame
      spacing="default"
      className="@container/c54 w-full max-w-4xl min-w-0"
    >
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {/* The basis wraps the toolbar below the title before the subtitle
            would truncate. */}
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-px">
          <FrameTitle role="heading" aria-level={3} className="truncate">
            年度采购计划
          </FrameTitle>
          {/* Until a category opens, the subtitle reads the rose. */}
          <FrameDescription className="truncate">
            {open
              ? `${open.label} 各物料明细`
              : "扇区宽度=计划占比，长度=实际完成度"}
          </FrameDescription>
        </div>
        <ChartToolbar
          view={view}
          onViewChange={patchView}
          hasData={state === null}
          canReset={!sameView(view, DEFAULT_VIEW)}
          actions={actions}
        />
      </FrameHeader>

      {state === "loading" ? (
        <SpendSkeleton split={SPLIT} />
      ) : state === "empty" || state === "error" ? (
        <FramePanel>
          {state === "empty" ? (
            <SpendEmpty
              onCopy={() =>
                void copyText(
                  CONNECT_COMMAND,
                  "Command copied",
                  "Run it where your billing account lives."
                )
              }
            />
          ) : (
            <SpendError onRetry={() => setRecovered(true)} />
          )}
        </FramePanel>
      ) : (
        <SpendSplit spend={spend} view={view} onFocusChange={setFocus} year={year} plan={plan} />
      )}

      <FrameFooter className="text-muted-foreground flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        <Fact className="tabular-nums">{formatSpan(view.range)}</Fact>
        {state === null ? (
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
            <LegendKey mark="budget" />
            <Fact>计划线</Fact>
            <DotSeparator />
            <LegendKey mark="risk" />
            <Fact>接近达标</Fact>
            <DotSeparator />
            <LegendKey mark="over" />
            <Fact>超计划</Fact>
          </span>
        ) : null}
      </FrameFooter>
    </Frame>
  )
}