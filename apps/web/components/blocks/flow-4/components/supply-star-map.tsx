"use client"

/**
 * 供应星图（flow-4 画布版）—— 用 ReUI flow-4 的节点 / 连线 / 画布组件，
 * 数据由服务端 `lib/star-map.ts` 从 `purchase_invoice` 实时聚合（近 3/6/12 月），
 * 四层下钻：采购中心 → 大类（两列）→ 材料 → 供应商 → 供货材料。
 * 只换数据、文案与布局参数，组件样式与配色走 flow-4 原样。
 */
import { useCallback, useEffect, useState } from "react"
import {
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type EdgeTypes,
  type NodeTypes,
} from "@xyflow/react"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { StarMapData, StarWin, StarWinKey } from "@/lib/star-map"

import {
  formatValue,
  PERIODS,
  PERIOD_SHORT,
  type MapEdgeType,
  type MetricData,
  type MetricNodeType,
  type MetricRole,
  type MetricValue,
  type Period,
} from "./data"
import { FlowCanvas } from "./flow-canvas"
import { DrivesEdge, MovesEdge } from "./impact-edge"
import { layoutMap, layoutRootMap } from "./flow-layout"
import { MapActionsProvider, type Draft, type Wiring } from "./map-actions"
import { MetricNode } from "./metric-node"

const PERIOD_KEY: Record<Period, StarWinKey> = { "7d": "3", "6w": "6", "12m": "12" }

// ───────────────────────── 取值 / 派生 ─────────────────────────

const pctDelta = (amt: number, prev: number) =>
  prev > 0 ? Math.round(((amt - prev) / prev) * 1000) / 10 : 0

function mkValues(get: (k: StarWinKey) => { amt: number; prev: number }): Record<Period, MetricValue> {
  const out = {} as Record<Period, MetricValue>
  for (const p of PERIODS) {
    const { amt, prev } = get(PERIOD_KEY[p])
    out[p] = { value: Math.round(amt), delta: pctDelta(amt, prev) }
  }
  return out
}

const sumPrev = (w: StarWin) => w.cats.reduce((s, c) => s + c.amtPrev, 0)

function matIn(w: StarWin, cat: string, mat: string) {
  return w.cats.find((c) => c.cat === cat)?.top.find((m) => m.name === mat)
}

function matValues(data: StarMapData, cat: string, mat: string) {
  return mkValues((k) => {
    const m = matIn(data.w[k], cat, mat)
    return { amt: m?.amt ?? 0, prev: m?.amtPrev ?? 0 }
  })
}

function supValues(data: StarMapData, cat: string, mat: string, sup: string) {
  return mkValues((k) => {
    const s = matIn(data.w[k], cat, mat)?.sups.find((x) => x.name === sup)
    return { amt: s?.amt ?? 0, prev: s?.amtPrev ?? 0 }
  })
}

function supMatValues(data: StarMapData, sup: string, mat: string) {
  return mkValues((k) => {
    const m = data.supMats[k]?.[sup]?.top.find((x) => x.name === mat)
    return { amt: m?.amt ?? 0, prev: m?.amtPrev ?? 0 }
  })
}

/** 「其余 N 种材料」聚合卡的按窗金额（服务端已把尾部材料合计好）。 */
function supRestValues(data: StarMapData, sup: string) {
  return mkValues((k) => {
    const profile = data.supMats[k]?.[sup]
    return { amt: profile?.restAmt ?? 0, prev: profile?.restPrev ?? 0 }
  })
}

const pct = (part: number, total: number) =>
  total > 0 ? Math.max(0, Math.min(100, Math.round((part / total) * 100))) : 0

// ───────────────────────── 节点 / 边构造 ─────────────────────────

function mkNode(
  id: string,
  title: string,
  role: MetricRole,
  values: Record<Period, MetricValue>,
  goal?: MetricData["goal"],
  pos?: { x: number; y: number }
): MetricNodeType {
  return {
    id,
    type: "metric",
    position: pos ?? { x: 0, y: 0 },
    width: 256,
    height: 104,
    data: {
      title,
      role,
      aggregation: "sum",
      unit: "currency",
      direction: "up",
      values,
      ...(goal ? { goal } : {}),
    },
  }
}

function mkEdge(
  source: string,
  target: string,
  share: number,
  kind: "moves" | "drives" = "moves"
): MapEdgeType {
  return {
    id: `${source}=>${target}`,
    source,
    target,
    type: kind,
    data: kind === "moves" ? { correlation: share } : {},
  }
}

type Step = { kind: "cat" | "mat" | "sup"; name: string }

/**
 * 当前 trail 对应的整张画布（中心 + 外环）。
 * 非根层的节点只带数据、位置交给 dagre；根层节点顺序（采购中心在前、大类按金额降序）
 * 交给 `layoutRootMap` 排两列。
 */
function buildRaw(
  data: StarMapData,
  trail: Step[],
  pk: StarWinKey
): { nodes: MetricNodeType[]; edges: MapEdgeType[] } {
  const nodes: MetricNodeType[] = []
  const edges: MapEdgeType[] = []
  const win = data.w[pk]
  const total = win.amt || 1

  if (trail.length === 0) {
    nodes.push(
      mkNode(
        "root",
        "采购中心",
        "north_star",
        mkValues((k) => ({ amt: data.w[k].amt, prev: sumPrev(data.w[k]) }))
      )
    )
    win.cats.forEach((c) => {
      const cid = `cat|${c.cat}`
      nodes.push(
        mkNode(
          cid,
          c.cat,
          "input",
          mkValues((k) => {
            const x = data.w[k].cats.find((cc) => cc.cat === c.cat)
            return { amt: x?.amt ?? 0, prev: x?.amtPrev ?? 0 }
          }),
          { label: "占总额", progress: pct(c.amt, total) }
        )
      )
    })
    return { nodes, edges }
  }

  if (trail[0].kind === "cat" && trail.length === 1) {
    const cname = trail[0].name
    const c = win.cats.find((x) => x.cat === cname)
    if (!c) return { nodes, edges }
    const cid = `cat|${cname}`
    nodes.push(
      mkNode(
        cid,
        cname,
        "north_star",
        mkValues((k) => {
          const x = data.w[k].cats.find((cc) => cc.cat === cname)
          return { amt: x?.amt ?? 0, prev: x?.amtPrev ?? 0 }
        }),
        { label: "占总额", progress: pct(c.amt, total) }
      )
    )
    c.top.slice(0, 9).forEach((m) => {
      const mid = `mat|${cname}|${m.name}`
      nodes.push(
        mkNode(
          mid,
          m.name,
          "input",
          matValues(data, cname, m.name),
          { label: "占大类", progress: pct(m.amt, c.amt) }
        )
      )
      edges.push(mkEdge(cid, mid, m.amt / c.amt))
    })
    return { nodes, edges }
  }

  if (trail.length === 2) {
    const cname = trail[0].name
    const mname = trail[1].name
    const c = win.cats.find((x) => x.cat === cname)
    if (!c) return { nodes, edges }
    const m = matIn(win, cname, mname)
    const cid = `mat|${cname}|${mname}`
    nodes.push(
      mkNode(
        cid,
        mname,
        "north_star",
        matValues(data, cname, mname),
        m ? { label: "占大类", progress: pct(m.amt, c.amt) } : undefined
      )
    )
    if (!m) return { nodes, edges }
    m.sups.forEach((s) => {
      const sid = `sup|${mname}|${s.name}`
      nodes.push(
        mkNode(
          sid,
          s.name,
          "input",
          supValues(data, cname, mname, s.name),
          { label: "占材料", progress: pct(s.amt, m.amt) }
        )
      )
      edges.push(mkEdge(cid, sid, s.amt / m.amt))
    })
    return { nodes, edges }
  }

  if (trail.length === 3) {
    const cname = trail[0].name
    const mname = trail[1].name
    const sname = trail[2].name
    const sid = `sup|${mname}|${sname}`
    const profile = data.supMats[pk]?.[sname]
    const totalSup = profile?.amt ?? 0
    // 进度 = 当前下钻的那条材料占该供应商总额（与子卡「占该供应商」同一分母）
    const inMat = matIn(win, cname, mname)?.sups.find((x) => x.name === sname)?.amt ?? 0
    nodes.push(
      mkNode(
        sid,
        sname,
        "north_star",
        mkValues((k) => {
          const p = data.supMats[k]?.[sname]
          return { amt: p?.amt ?? 0, prev: p?.amtPrev ?? 0 }
        }),
        totalSup > 0
          ? { label: "该材料占该供应商", progress: pct(inMat, totalSup) }
          : undefined
      )
    )
    if (!profile || profile.top.length === 0) return { nodes, edges }
    profile.top.forEach((m) => {
      const mid = `mat2|${m.name}`
      nodes.push(
        mkNode(
          mid,
          m.name,
          "input",
          supMatValues(data, sname, m.name),
          { label: "占该供应商", progress: pct(m.amt, totalSup) }
        )
      )
      edges.push(mkEdge(sid, mid, m.amt / totalSup))
    })
    // 服务端把前 8 之外的尾部材料合成一组，子卡合计 = 中心卡，不再悄悄漏掉尾巴。
    if (profile.restN > 0) {
      const rid = `mat2|≠${profile.restN}`
      nodes.push(
        mkNode(
          rid,
          `其余 ${profile.restN} 种材料`,
          "input",
          supRestValues(data, sname),
          { label: "占该供应商", progress: pct(profile.restAmt, totalSup) }
        )
      )
      edges.push(mkEdge(sid, rid, profile.restAmt / totalSup))
    }
    return { nodes, edges }
  }

  return { nodes, edges }
}

/** 根层走两列网格布局（dagre 不支持两列）；下钻层走 dagre 左→右层级树。 */
function buildLevel(
  data: StarMapData,
  trail: Step[],
  pk: StarWinKey
): { nodes: MetricNodeType[]; edges: MapEdgeType[] } {
  const built = buildRaw(data, trail, pk)
  if (trail.length === 0) {
    return { nodes: layoutRootMap(built.nodes), edges: built.edges }
  }
  return { nodes: layoutMap(built.nodes, built.edges), edges: built.edges }
}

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

const EMPTY_WIRING: Wiring = { upstream: [], downstream: [], sources: [], targets: [] }

function SupplyStarMapInner({ data }: { data: StarMapData }) {
  const [period, setPeriod] = useState<Period>("12m")
  const [trail, setTrail] = useState<Step[]>([])
  const [nodes, setNodes, onNodesChange] = useNodesState<MetricNodeType>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<MapEdgeType>([])
  const { fitView } = useReactFlow<MetricNodeType, MapEdgeType>()

  const trailKey = trail.map((s) => `${s.kind}:${s.name}`).join("/") || "root"

  useEffect(() => {
    const built = buildLevel(data, trail, PERIOD_KEY[period])
    setNodes(built.nodes)
    setEdges(built.edges)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, trailKey, period, setNodes, setEdges])

  useEffect(() => {
    const t = window.setTimeout(() => {
      void fitView({ padding: 0.04, duration: 300 })
    }, 260)
    return () => window.clearTimeout(t)
  }, [trailKey, period, fitView])

  const drill = useCallback(
    (id: string) => {
      if (id === "root") return
      const p = id.split("|")
      if (p[0] === "cat") setTrail([{ kind: "cat", name: p[1] }])
      else if (p[0] === "mat" && p.length === 3)
        setTrail([
          { kind: "cat", name: p[1] },
          { kind: "mat", name: p[2] },
        ])
      else if (p[0] === "sup" && trail.length === 2)
        setTrail([...trail, { kind: "sup", name: p[2] }])
    },
    [trail]
  )

  const centerId =
    trail.length === 0
      ? "root"
      : trail.length === 1
        ? `cat|${trail[0].name}`
        : trail.length === 2
          ? `mat|${trail[0].name}|${trail[1].name}`
          : `sup|${trail[1].name}|${trail[2].name}`

  const win = data.w[PERIOD_KEY[period]]
  // 新口径下「其他采购」只是尾部小类的合并，仍是真实原材料，不再从总数里剔除。
  const single = win.cats.reduce((s, c) => s + c.single, 0)

  // 右上一行 = 老星图随层变的那 4 张 KPI（口径同老栈 starmapSummary / 分类汇总）
  const stats = (() => {
    if (trail.length === 0) {
      return `采购净额 ${formatValue("currency", win.amt)} · 原材料 ${win.mats} 种 · 供应商 ${win.sups} 家 · 单一来源 ${single} 种`
    }
    if (trail.length === 1) {
      const c = win.cats.find((x) => x.cat === trail[0].name)
      if (!c) return ""
      const top = c.top[0]
      return `采购净额 ${formatValue("currency", c.amt)} · 材料 ${c.mats} 种 · 单一来源 ${c.single} 种 · 头部集中度 ${top ? pct(top.amt, c.amt) : 0}%${top ? `（${top.name}）` : ""}`
    }
    if (trail.length === 2) {
      const c = win.cats.find((x) => x.cat === trail[0].name)
      const m = c?.top.find((x) => x.name === trail[1].name)
      if (!c || !m) return ""
      const topSup = m.sups[0]
      return `采购净额 ${formatValue("currency", m.amt)} · 供应商 ${m.ns} 家 · 头部份额 ${topSup ? pct(topSup.amt, m.amt) : 0}%${topSup ? `（${topSup.name}）` : ""}`
    }
    const profile = data.supMats[PERIOD_KEY[period]]?.[trail[2].name]
    const count = profile ? profile.top.length + profile.restN : 0
    return `采购净额 ${formatValue("currency", profile?.amt ?? 0)} · 供货材料 ${count} 种`
  })()

  return (
    <MapActionsProvider
      period={period}
      northStarId={centerId}
      open={false}
      openedOnLoad={false}
      inspect={drill}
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
      <div className="flex min-h-0 w-full flex-1 flex-col">
        {/* 正式页内工具栏：面包屑(兼回上层) · 周期切换 · 随层 KPI 行（结构与 flow-4 自带 header 一致） */}
        <header className="grid h-10 shrink-0 grid-cols-[minmax(0,1fr)_auto_1fr] items-center gap-3 border-b max-md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="flex min-w-0 items-center gap-2">
            <Breadcrumb className="max-sm:hidden">
              <BreadcrumbList className="flex-nowrap">
                <BreadcrumbItem>
                  <BreadcrumbLink href="#">采购分析</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink
                    href="#"
                    onClick={(e) => {
                      e.preventDefault()
                      setTrail([])
                    }}
                  >
                    采购中心
                  </BreadcrumbLink>
                </BreadcrumbItem>
                {trail.map((s, i) => (
                  <span key={`${s.kind}:${s.name}`} className="contents">
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <BreadcrumbLink
                        href="#"
                        onClick={(e) => {
                          e.preventDefault()
                          if (i < trail.length - 1) setTrail(trail.slice(0, i + 1))
                        }}
                      >
                        {s.name}
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                  </span>
                ))}
              </BreadcrumbList>
            </Breadcrumb>
          </div>
          <ToggleGroup
            multiple={false}
            value={[period]}
            onValueChange={(value) => {
              const next = value[0]
              if (next === "7d" || next === "6w" || next === "12m") setPeriod(next)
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
            <p className="text-muted-foreground min-w-0 truncate text-xs tabular-nums">{stats}</p>
          </div>
        </header>
        <div className="relative flex min-h-[480px] flex-1 overflow-hidden">
          <FlowCanvas<MetricNodeType, MapEdgeType>
            showMiniMap={false}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={(_, node) => drill(node.id)}
          />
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
