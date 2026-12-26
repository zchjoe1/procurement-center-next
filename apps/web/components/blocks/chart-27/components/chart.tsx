"use client"

/**
 * Browser Usage: a site's unique visitors split by browser or engine, the
 * donut and its breakdown table in two panels of one height, drilling into a
 * browser's versions against a support line, with a header toolbar for
 * range, compare, display and export. Customize: data.ts.
 */
import { useMemo, useState } from "react"
import {
  Frame,
  FrameFooter,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { toast } from "sonner"

import {
  cachedBreakdown,
  lineOf,
  rangeOf,
  type Breakdown,
  type Slice,
} from "./breakdown"
import { download, summaryOf, tableOf } from "./chart-exports"
import { ChartToolbar, type ChartActions } from "./chart-toolbar"
import {
  BROWSER_COLORS,
  BROWSERS,
  DEFAULT_VIEW,
  SNIPPET,
  type BrowserKey,
  type CategoryPeriodsData,
  type ViewState,
} from "./data"
import { useDemoState, useFrozenDemo } from "./demo-state"
import { formatShare, formatSignedShare, formatSpan } from "./format"
import { TOAST_ERROR_ICON, TOAST_SUCCESS_ICON, UI_ICONS } from "./icons"
import {
  sceneTransition,
  TABLE_VARIANTS,
  type SceneDirection,
} from "./scene-motion"
import { UsageDonut } from "./usage-donut"
import { UsageEmpty, UsageError, UsageSkeleton } from "./usage-states"
import { UsageTable } from "./usage-table"
import { DotSeparator, Fact } from "./value-faces"

const DEMO_STATES = ["empty", "loading", "error"] as const

/** The two panels side by side, the table a little wider than the donut. */
const SPLIT =
  "grid gap-(--frame-gap) @2xl/c27:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"

const sameView = (a: ViewState, b: ViewState) =>
  a.range === b.range &&
  a.view === b.view &&
  a.compare === b.compare &&
  a.line === b.line &&
  a.includeOther === b.includeOther &&
  a.drill === b.drill

async function copyText(text: string, title: string, description: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(title, { icon: TOAST_SUCCESS_ICON, description })
  } catch {
    toast.error("复制失败", {
      icon: TOAST_ERROR_ICON,
      description: "浏览器阻止了剪贴板访问。",
    })
  }
}

/** 真实品类数据 → chart-27 的 Breakdown：切片取 adapter 的 Top8 品类
 *  （已按金额降序、排除其他/未分类桶），占比按「这 8 类的合计」算，合计约 100%。
 *  颜色沿用 chart-27 / ReUI 已有的 var(--color-*) token，不自创色值。 */
function realBreakdownOf(
  inflow: CategoryPeriodsData["inflows"][string]
): Breakdown {
  // 前 5 色与原版 BROWSER_COLORS 一致，前 5 个品类的观感不变；
  // 其余用主题里已有的色阶 token。Top8 只用前 8 色，多出来的色阶保留无害。
  const colors = [
    BROWSER_COLORS.chrome,
    BROWSER_COLORS.safari,
    BROWSER_COLORS.edge,
    BROWSER_COLORS.firefox,
    BROWSER_COLORS.samsung,
    BROWSER_COLORS.other,
    "var(--color-violet-500)",
    "var(--color-emerald-500)",
    "var(--color-amber-500)",
    "var(--color-rose-500)",
    "var(--color-blue-500)",
    "var(--color-red-500)",
    "var(--color-fuchsia-500)",
    "var(--color-purple-500)",
    "var(--color-green-500)",
    "var(--color-yellow-500)",
    "var(--color-teal-300)",
    "var(--color-slate-500)",
    "var(--color-violet-600)",
    "var(--color-teal-600)",
    "var(--color-orange-600)",
    "var(--color-emerald-600)",
    "var(--color-blue-600)",
    "var(--color-rose-400)",
    "var(--color-amber-400)",
    "var(--color-zinc-600)",
  ]
  const total = inflow.total
  const totalBefore = inflow.previousTotal
  const slices: Slice[] = inflow.sources.map((source, index) => {
    const share = total > 0 ? source.amount / total : 0
    const previousShare = totalBefore > 0 ? source.previous / totalBefore : 0
    return {
      key: source.key,
      label: source.name,
      short: source.name,
      name: source.name,
      // 「其他 N 类」兜底桶用中性灰，不占配色循环里的彩色。
      color:
        source.key === "source-other"
          ? BROWSER_COLORS.other
          : colors[index % colors.length],
      visitors: source.amount,
      tons: source.tons,
      previous: source.previous,
      share,
      ofAll: share,
      change: totalBefore > 0 ? share - previousShare : null,
      drill: null,
    }
  })
  return {
    total,
    totalTons: inflow.totalTons,
    totalBefore: totalBefore > 0 ? totalBefore : null,
    slices,
  }
}

/** 复制摘要用的真数据句子。 */
function realSummaryOf(
  period: CategoryPeriodsData["periods"][number] | undefined,
  breakdown: Breakdown,
  planMode = false
) {
  const head = `${period?.caption ?? ""}${planMode ? "采购品类计划构成：计划金额" : "采购品类构成：采购额"} ${breakdown.total.toLocaleString("zh-CN")} 万元`
  const delta = breakdown.totalBefore
    ? `，较${period?.previous ?? (planMode ? "实际" : "上期")}${formatSignedShare(breakdown.total / breakdown.totalBefore - 1)}`
    : "，上期无数据"
  const detail = breakdown.slices
    .map(
      (slice) =>
        `${slice.name} ${slice.visitors.toLocaleString("zh-CN")} 万元（${formatShare(slice.share)}）`
    )
    .join("，")
  return `${head}${delta}；${detail}。`
}

export function Chart({
  data,
  amountColumns = false,
  compactHeader = false,
}: {
  data?: CategoryPeriodsData
  amountColumns?: boolean
  /** 手机端不为标题预留 240px（仅年度计划这处空间够用），默认保持原样。 */
  compactHeader?: boolean
} = {}) {
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW)
  const [periodKey, setPeriodKey] = useState(
    data?.periods[0]?.value ?? "30d"
  )
  // The slice or row in focus, which the center reads out.
  const [focus, setFocus] = useState<string | null>(null)
  const demo = useDemoState(DEMO_STATES)
  const [recovered, setRecovered] = useState(false)
  // 真数据不受 ?demo-state= 影响。
  const state = data ? null : recovered ? null : demo

  const inflow =
    data?.inflows[periodKey] ?? data?.inflows[data.periods[0]?.value ?? ""]
  const realBreakdown = useMemo(
    () => (inflow ? realBreakdownOf(inflow) : null),
    [inflow]
  )
  // 无 prop 时原样走 demo；有 prop 时只换数据源，版式/动画/结构不变。
  const breakdown = realBreakdown ?? cachedBreakdown(view)
  const period = data?.periods.find((item) => item.value === periodKey)
  const range = rangeOf(view.range)
  const periodLabel = data ? (period?.caption ?? "") : range.name
  const previousLabel = data ? (period?.previous ?? "") : range.previous
  const line = lineOf(view.line)
  const drilled = view.drill !== null
  const browser = view.drill ? BROWSERS[view.drill].label : null
  const noun = data
    ? "品类"
    : drilled
      ? "版本"
      : view.view === "engine"
        ? "类别"
        : "品类"
  const count = `${breakdown.slices.length} 个${noun}`
  // 真数据只在切期间时换场景；其余 demo 维度的开关不改变数据。
  const scene = data
    ? `period:${periodKey}`
    : `${view.view}:${view.drill}:${view.includeOther}`
  // Which way a new scene travels, held until the next one: into a browser,
  // back out, or across views.
  const [stage, setStage] = useState<{
    scene: string
    drill: BrowserKey | null
    direction: SceneDirection
  }>({ scene, drill: view.drill, direction: 0 })
  if (stage.scene !== scene) {
    setStage({
      scene,
      drill: view.drill,
      direction:
        view.drill && !stage.drill ? 1 : !view.drill && stage.drill ? -1 : 0,
    })
  }
  const frozen = useFrozenDemo()
  const reduced = useReducedMotion()
  const travel = reduced ? 0 : stage.direction
  // A focus from another scene names no slice here.
  const focusKey = breakdown.slices.some((slice) => slice.key === focus)
    ? focus
    : null
  const showRing = view.compare && !drilled

  const patchView = (patch: Partial<ViewState>) =>
    setView((current) => ({ ...current, ...patch }))

  const amountColumn = data
    ? amountColumns ? "计划金额(万元)" : "采购额(万元)"
    : "访问量"
  const changeColumn = amountColumns ? "较实际(百分点)" : "较上期(百分点)"
  // 仅采购分析页的真实品类构成展示数量（吨）；demo 与计划页无实物吨位，不加列。
  const showTons = Boolean(
    data && !amountColumns && breakdown.totalTons !== undefined
  )
  const actions: ChartActions = {
    downloadCsv: () => {
      const name = data
        ? `采购品类-${periodKey}.csv`
        : `采购品类-${noun}-${view.range}.csv`
      download(
        name,
        tableOf(breakdown, noun, ",", amountColumn, changeColumn, showTons),
        "text/csv"
      )
      toast.success("CSV 已下载", {
        icon: TOAST_SUCCESS_ICON,
        description: `${name}，${count}。`,
      })
    },
    copyData: () =>
      void copyText(
        tableOf(breakdown, noun, "\t", amountColumn, changeColumn, showTons),
        "数据已复制",
        `${count}，已整理成表格，可直接粘贴。`
      ),
    copySummary: () =>
      void copyText(
        data ? realSummaryOf(period, breakdown, amountColumns) : summaryOf(view),
        "摘要已复制",
        "可直接粘贴。"
      ),
    resetView: () => {
      setView(DEFAULT_VIEW)
      if (data) setPeriodKey(data.periods[0].value)
    },
  }

  const sliceList = breakdown.slices
    .map((slice) => `${slice.name} ${formatShare(slice.share)}`)
    .join("，")
  const label = data
    ? `采购品类构成，${periodLabel}：${sliceList}`
    : `${browser ? `${browser}明细` : `按${noun}划分`}，${range.name}：${sliceList}`

  return (
    <Frame
      spacing="default"
      className={`@container/c27 w-full max-w-none min-w-0${data ? " self-start" : ""}`}
    >
      <FrameHeader
        className={`flex-row flex-wrap items-center justify-between gap-x-3 gap-y-2 max-sm:gap-x-2${
          compactHeader ? " max-sm:gap-x-1" : ""
        }`}
      >
        {/* 手机端 (<sm) 标题缩短并去 basis-60，为工具条让出同行空间；桌面保持原版。 */}
        <div
          className="flex min-w-0 flex-1 basis-60 items-center gap-3 max-sm:basis-auto max-sm:gap-2"
        >
          <IconTile variant="frame" aria-hidden="true">
            {UI_ICONS.globe}
          </IconTile>
          <div className="flex min-w-0 flex-col gap-px">
            <FrameTitle role="heading" aria-level={3} className="truncate">
              <span className="sm:hidden">品类</span>
              <span className="hidden sm:inline">
                {amountColumns ? "采购品类计划构成" : "采购品类构成"}
              </span>
            </FrameTitle>
          </div>
        </div>
        <ChartToolbar
          view={view}
          onViewChange={patchView}
          periods={data?.periods}
          period={data ? periodKey : undefined}
          onPeriodChange={data ? setPeriodKey : undefined}
          canExport={state === null}
          canReset={
            data
              ? periodKey !== data.periods[0].value ||
                !sameView(view, DEFAULT_VIEW)
              : !sameView(view, DEFAULT_VIEW)
          }
          // 真数据没有「分组方式 / 支持线 / 其他品类」这些 demo 维度。
          showViewMenu={!data}
          actions={actions}
          compact={compactHeader}
          compareLabel={amountColumns ? "对比实际" : "对比上期"}
        />
      </FrameHeader>

      {state === "loading" ? (
        <UsageSkeleton split={SPLIT} />
      ) : state === "empty" || state === "error" ? (
        <FramePanel>
          {state === "empty" ? (
            <UsageEmpty
              onCopy={() =>
                void copyText(
                  SNIPPET,
                  "标签已复制",
                  "请粘贴到 head 标签结束前。"
                )
              }
            />
          ) : (
            <UsageError onRetry={() => setRecovered(true)} />
          )}
        </FramePanel>
      ) : (
        // The grid stretches both panels to the table's height, which every
        // view shares, so a drill never moves the card's edges.
        <div className={SPLIT}>
          {/* 真数据品类数不固定（实测 26 行），并排时不用 min-h 把面板撑到
              demo 的 6 行高度；窄容器下两面板堆叠，仍留 min-h。
              甜甜圈本身 max-h-80 封顶，表格变高不会把它拉变形。 */}
          <FramePanel
            className={
              data
                ? "relative min-h-72 @2xl/c27:min-h-0"
                : "relative min-h-72"
            }
          >
            <UsageDonut
              breakdown={breakdown}
              scene={scene}
              direction={stage.direction}
              focus={focusKey}
              onFocusChange={setFocus}
              compare={showRing}
              title={data ? (amountColumns ? "计划金额" : "采购额") : (browser ?? "访问量")}
              label={label}
              unit={data ? "万元" : undefined}
              compactTotal={!data}
              compareLabel={amountColumns ? "较实际" : "较上期"}
            />
          </FramePanel>
          {/* The outgoing and incoming tables share one grid cell while they
              swap, so the panel never changes height. */}
          <FramePanel className="grid p-0!">
            <AnimatePresence initial={false} custom={travel}>
              <motion.div
                key={scene}
                custom={travel}
                variants={TABLE_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={sceneTransition(travel, frozen)}
                className="col-start-1 row-start-1 min-w-0"
              >
                <UsageTable
                  breakdown={breakdown}
                  noun={noun}
                  browser={browser}
                  line={line}
                  focus={focusKey}
                  onFocusChange={setFocus}
                  onDrill={(next) => patchView({ drill: next })}
                  onBack={() => patchView({ drill: null })}
                  caption={
                    data
                      ? `${amountColumns ? "采购品类计划明细" : "采购品类明细"}，${periodLabel}`
                      : `${noun}明细，${range.name}`
                  }
                  amountLabel={data ? (amountColumns ? "计划金额（万元）" : "采购额（万元）") : undefined}
                  reserveRows={!data}
                  amountColumns={amountColumns}
                  showTons={showTons}
                />
              </motion.div>
            </AnimatePresence>
          </FramePanel>
        </div>
      )}

      <FrameFooter className="text-muted-foreground flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        <Fact className="tabular-nums">
          {data ? periodLabel : formatSpan(view.range)}
        </Fact>
        <span className="flex min-w-0 items-center gap-1.5">
          <Fact>{data ? "单位：万元" : `支持线 ${line.label}`}</Fact>
          {showRing ? (
            <>
              <DotSeparator />
              <Fact>{`对比环：${data ? previousLabel : range.previous}`}</Fact>
            </>
          ) : null}
        </span>
      </FrameFooter>
    </Frame>
  )
}
