"use client"

/**
 * 供应星图（flow-4 画布版）—— 用 ReUI flow-4 的节点 / 连线 / 画布组件，
 * 数据由服务端 `lib/star-map.ts` 从 `purchase_invoice` 实时聚合（近 3/6/12 月），
 * 四层同页展开/收起：采购中心 → 大类（两列）→ 材料 → 供应商 → 供货材料。
 * 只换数据、文案与布局参数，组件样式与配色走 flow-4 原样。
 */
import { useCallback, useEffect, useRef, useState } from "react"
import {
  Panel,
  ReactFlowProvider,
  useEdgesState,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  type EdgeTypes,
  type FitViewOptions,
  type NodeTypes,
  type OnMoveEnd,
} from "@xyflow/react"
import { ChevronsUpIcon } from "lucide-react"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { StarMapData } from "@/lib/star-map"

import { CanvasToolbar } from "./canvas-toolbar"
import {
  formatValue,
  MAP,
  PERIOD_LABEL,
  PERIODS,
  PERIOD_SHORT,
  SHORTCUTS,
  type MapEdgeType,
  type MetricNodeType,
  type Period,
} from "./data"
import { FlowCanvas } from "./flow-canvas"
import { FlowKeys } from "./flow-keys"
import { DrivesEdge, MovesEdge } from "./impact-edge"
import { MapActionsProvider, type Draft, type Wiring } from "./map-actions"
import { MetricNode } from "./metric-node"
import {
  clearExpanded,
  STAR_MAP_SECTION_HREF,
  toggleExpanded,
} from "./supply-star-nav"
import { buildSupplyTree, PERIOD_KEY } from "./supply-star-tree"
import {
  planViewportChange,
  type ViewportTrigger,
} from "./supply-star-viewport"

// Same ground for the edges as flow-4: a solid grey between two cards instead
// of overlapping translucent strokes.
const EDGE_STROKE =
  "[--xy-edge-stroke:color-mix(in_oklab,var(--muted-foreground)_45%,var(--background))]"

// Air between the map and its frame; the bottom clears the floating toolbar.
const CANVAS_INSET = 24
const TOOLBAR_RESERVE = 16 + 44 + CANVAS_INSET
// "Fit all" must be able to show an arbitrarily expanded tree, even on a
// phone; the kit's 0.25 floor would crop it. The explicit fit button is the
// only automatic use of this range, so a very low floor costs nothing.
const MIN_ZOOM = 0.01

const FIT_VIEW_OPTIONS = {
  minZoom: MIN_ZOOM,
  maxZoom: 1,
  padding: {
    top: `${CANVAS_INSET}px`,
    right: `${CANVAS_INSET}px`,
    bottom: `${TOOLBAR_RESERVE}px`,
    left: `${CANVAS_INSET}px`,
  },
} satisfies FitViewOptions<MetricNodeType>

// Delete, edits and tool modes do not exist on the read-only supply map.
const READ_ONLY_SHORTCUTS = SHORTCUTS.filter(
  (shortcut) =>
    shortcut.label !== "Delete card" &&
    shortcut.label !== "Select" &&
    shortcut.label !== "Pan"
)

// ───────────────────────── 画布 ─────────────────────────

const nodeTypes = { metric: MetricNode } satisfies NodeTypes
const edgeTypes = { moves: MovesEdge, drives: DrivesEdge } satisfies EdgeTypes

const noop = () => {}
const noopId = (_id: string) => {}
const noopRelink = (_edgeId: string, _endId: string) => {}

const EMPTY_DRAFT: Draft = {
  kind: "metric",
  title: "",
  role: "input",
  aggregation: "sum",
  unit: "currency",
  direction: "up",
  values: {
    "7d": { value: "", delta: "" },
    "6w": { value: "", delta: "" },
    "12m": { value: "", delta: "" },
  },
  goalLabel: "",
  goalProgress: "",
}

const EMPTY_WIRING: Wiring = {
  upstream: [],
  downstream: [],
  sources: [],
  targets: [],
}

function SupplyStarMapInner({ data }: { data: StarMapData }) {
  const [period, setPeriod] = useState<Period>("12m")
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [nodes, setNodes, onNodesChange] = useNodesState<MetricNodeType>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<MapEdgeType>([])
  const canvasRef = useRef<HTMLDivElement>(null)
  const { fitView, getNodesBounds, setViewport } = useReactFlow<
    MetricNodeType,
    MapEdgeType
  >()
  const rowHintsRef = useRef<Map<string, number>>(new Map())
  const prevExpandedRef = useRef<ReadonlySet<string>>(new Set())
  const prevPeriodRef = useRef<Period>(period)
  const prevDataRef = useRef(data)
  const initializedRef = useRef(false)
  // 首屏 fitView 必须在节点测出尺寸后再跑一次：早于测量的那次会静默失败，
  // 手机上表现为只看到 1 个节点、其余 11 个在视口外（390/744 都复现）。
  const initialFitPendingRef = useRef(false)
  const nodesInitialized = useNodesInitialized()
  const fitRequestRef = useRef(false)
  const fitTimerRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (fitTimerRef.current !== null) {
        window.clearTimeout(fitTimerRef.current)
        fitTimerRef.current = null
      }
    },
    []
  )

  useEffect(() => {
    const built = buildSupplyTree(
      data,
      PERIOD_KEY[period],
      expanded,
      rowHintsRef.current
    )
    rowHintsRef.current = built.rowHints
    setNodes(built.nodes)
    setEdges(built.edges)

    const prevExpanded = prevExpandedRef.current
    const periodChanged = prevPeriodRef.current !== period
    const dataChanged = prevDataRef.current !== data
    const collapseAllRequested = fitRequestRef.current
    fitRequestRef.current = false
    const initial = !initializedRef.current
    initializedRef.current = true

    prevExpandedRef.current = expanded
    prevPeriodRef.current = period
    prevDataRef.current = data

    let reason: ViewportTrigger = "none"

    if (initial) {
      reason = "initial"
      initialFitPendingRef.current = true
    } else if (collapseAllRequested) {
      reason = "collapse-all"
    } else if (periodChanged || dataChanged) {
      reason = "period"
    } else {
      const added = [...expanded].filter((id) => !prevExpanded.has(id))
      const removed = [...prevExpanded].filter((id) => !expanded.has(id))
      if (added.length > 0) {
        reason = "expand"
      } else if (removed.length > 0) {
        reason = "collapse"
      }
    }

    // Cards no longer move when a branch opens, so expanding/collapsing and
    // period switches leave the viewport untouched; only the opening load and
    // collapse-all fit the root tree. "适配全览" fits on explicit request.
    const plan = planViewportChange(reason)
    if (plan.kind !== "fit") return
    if (fitTimerRef.current !== null) {
      window.clearTimeout(fitTimerRef.current)
      fitTimerRef.current = null
    }
    fitTimerRef.current = window.setTimeout(() => {
      fitTimerRef.current = null
      void fitView({ ...FIT_VIEW_OPTIONS, duration: 300 })
    }, 260)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, period, expanded, setNodes, setEdges, fitView])

  // 节点挂载并测出尺寸后的首屏兜底：上一处的定时 fit 可能早于 React Flow
  // 的测量而失效；这里仅在首次就绪时补一次，展开/切换周期不再重置视口。
  useEffect(() => {
    if (!nodesInitialized || !initialFitPendingRef.current) return
    initialFitPendingRef.current = false
    void fitView({ ...FIT_VIEW_OPTIONS, duration: 0 })
  }, [nodesInitialized, fitView])

  const toggle = useCallback(
    (id: string) => setExpanded((current) => toggleExpanded(current, id)),
    []
  )

  const collapseAll = useCallback(() => {
    fitRequestRef.current = true
    setExpanded(clearExpanded())
  }, [])

  // Explicit overview: fits the whole currently expanded tree, even if that
  // means shrinking it; expanding/collapsing never calls this on its own.
  const fitAll = useCallback(() => {
    void fitView({ ...FIT_VIEW_OPTIONS, duration: 300 })
  }, [fitView])

  const win = data.w[PERIOD_KEY[period]]
  // 新口径下「其他采购」只是尾部小类的合并，仍是真实原材料，不再从总数里剔除。
  const single = win.cats.reduce((s, c) => s + c.single, 0)

  // 右上一行保留根层 KPI（口径同老栈 starmapSummary）。
  const stats = `采购净额 ${formatValue("currency", win.amt)} · 原材料 ${win.mats} 种 · 供应商 ${win.sups} 家 · 单一来源 ${single} 种`

  // The toolbar's own move: the root card at actual size, centred above the
  // floating toolbar, like flow-4's north star focus.
  const focusCenter = useCallback(
    (duration: number) => {
      const canvas = canvasRef.current
      if (!canvas) return

      const center = getNodesBounds(["root"])
      const x = canvas.clientWidth / 2 - (center.x + center.width / 2)
      const y =
        (canvas.clientHeight - TOOLBAR_RESERVE + CANVAS_INSET) / 2 -
        (center.y + center.height / 2)

      void setViewport({ x, y, zoom: 1 }, { duration })
    },
    [getNodesBounds, setViewport]
  )

  const onFocusNorthStar = useCallback(() => focusCenter(300), [focusCenter])

  // Fit centres on half pixels, which smears the 1px edges; snap moves to whole.
  const onMoveEnd = useCallback<OnMoveEnd>(
    (_, viewport) => {
      const x = Math.round(viewport.x)
      const y = Math.round(viewport.y)

      if (x !== viewport.x || y !== viewport.y) {
        void setViewport({ x, y, zoom: viewport.zoom })
      }
    },
    [setViewport]
  )

  return (
    <MapActionsProvider
      period={period}
      northStarId="root"
      readOnly
      open={false}
      openedOnLoad={false}
      inspect={toggle}
      close={noop}
      save={noop}
      setDraft={noop as unknown as React.Dispatch<React.SetStateAction<Draft>>}
      duplicate={noopId}
      remove={noopId}
      promote={noopId}
      unlink={noopId}
      relink={noopRelink}
      target={null}
      draft={EMPTY_DRAFT}
      baseline={undefined}
      wiring={EMPTY_WIRING}
    >
      <div className="flex min-h-0 w-full flex-1 flex-col bg-background">
        {/* flow-4 header: breadcrumb + title + counts/owner, period toggle, tools. */}
        {/* The read-only tools are just the shortcut key, not flow-4's two menus,
            so the right track hugs it and leaves the info room to stay on one line. */}
        <header className="relative z-10 grid h-12 shrink-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b bg-background px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Breadcrumb className="min-w-0 shrink-0 overflow-hidden whitespace-nowrap max-sm:hidden">
              <BreadcrumbList className="flex-nowrap">
                <BreadcrumbItem>
                  <BreadcrumbLink href={STAR_MAP_SECTION_HREF}>
                    {MAP.section}
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>采购中心</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <h1 className="min-w-0 shrink-0 truncate text-sm font-semibold">
              供应关系
            </h1>
            <Separator
              orientation="vertical"
              className="h-4 max-xl:hidden data-vertical:self-center"
            />
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground max-xl:sr-only">
              <span className="min-w-0 truncate tabular-nums">{stats}</span>
              <span
                aria-hidden="true"
                className="size-1 shrink-0 rounded-full bg-muted-foreground/40"
              />
              <Avatar aria-hidden="true" className="size-4 shrink-0">
                <AvatarImage src={MAP.owner.avatar} alt="" />
                <AvatarFallback className="text-[8px]">
                  {MAP.owner.initials}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 shrink-0 truncate">
                {MAP.owner.name}
              </span>
            </p>
          </div>
          <p role="status" className="sr-only">
            {`${PERIOD_LABEL[period]}，${stats}`}
          </p>
          <ToggleGroup
            multiple={false}
            value={[period]}
            onValueChange={(value) => {
              const next = value[0]
              if (next === "7d" || next === "6w" || next === "12m")
                setPeriod(next)
            }}
            variant="outline"
            spacing={0}
            aria-label="Period"
          >
            {PERIODS.map((key) => (
              <ToggleGroupItem key={key} value={key} className="px-2 md:px-3">
                <span className="max-md:hidden">{PERIOD_SHORT[key]}</span>
                <span className="md:hidden">{key}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="col-start-3 flex items-center justify-end gap-2">
            {expanded.size > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={collapseAll}
              >
                <ChevronsUpIcon className="size-3.5" aria-hidden="true" />
                收起全部
              </Button>
            ) : null}
            <FlowKeys shortcuts={READ_ONLY_SHORTCUTS} />
          </div>
        </header>
        <div
          ref={canvasRef}
          className="relative flex min-h-[480px] flex-1 overflow-hidden"
        >
          <FlowCanvas<MetricNodeType, MapEdgeType>
            className={EDGE_STROKE}
            showMiniMap
            miniMapClassName="m-3! rounded-lg border shadow-sm max-md:mb-14!"
            miniMapStyle={{ width: 128, height: 88 }}
            minZoom={MIN_ZOOM}
            fitViewOptions={FIT_VIEW_OPTIONS}
            panOnScroll
            zoomOnScroll={false}
            panOnDrag
            zoomOnPinch
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={(event, node) => {
              if (event.detail > 1) return
              if (node.data.expandable) toggle(node.id)
            }}
            onMoveEnd={onMoveEnd}
            nodesDraggable={false}
            nodesConnectable={false}
            edgesReconnectable={false}
            deleteKeyCode={null}
          >
            <Panel position="bottom-left" className="m-4!">
              <CanvasToolbar
                readOnly
                tool="hand"
                onToolChange={noop}
                fitViewOptions={FIT_VIEW_OPTIONS}
                onFocusNorthStar={onFocusNorthStar}
                onAutoLayout={noop}
                onFitAll={fitAll}
              />
            </Panel>
          </FlowCanvas>
        </div>
      </div>
    </MapActionsProvider>
  )
}

export function SupplyStarMap({ data }: { data: StarMapData }) {
  return (
    <ReactFlowProvider>
      <SupplyStarMapInner data={data} />
    </ReactFlowProvider>
  )
}
