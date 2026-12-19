"use client"

/**
 * 供应星图（flow-4 画布版）—— 用 ReUI flow-4 的节点 / 连线 / 画布组件，
 * 数据按老栈供应星图的信息骨架（采购中心 → 大类 → 材料 → 供应商）放射展开。
 * 只换数据、文案与坐标，不动组件样式与配色。
 */
import { useCallback, useEffect, useMemo, useState } from "react"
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
import { layoutMap } from "./flow-layout"
import { MapActionsProvider, type Draft, type Wiring } from "./map-actions"
import { MetricNode } from "./metric-node"
import { STAR_DATA } from "./star-data"

// ───────────────────────── 数据形状（star-data.ts 由老栈导出） ─────────────────────────

type WinKey = "3" | "6" | "12"
type SupRow = { name: string; amt: number; amtPrev: number }
type MatRow = { name: string; ns: number; amt: number; amtPrev: number; sups: SupRow[] }
type CatRow = {
  cat: string
  amt: number
  amtPrev: number
  mats: number
  sups: number
  single: number
  top: MatRow[]
}
type Win = { from: string; to: string; amt: number; mats: number; sups: number; cats: CatRow[] }
type SupMatRow = { name: string; amt: number; amtPrev: number }
type StarData = {
  meta: { maxYm: string; froms: Record<WinKey, string> }
  w: Record<WinKey, Win>
  /** 按窗口存「供应商 → 全部供货材料」（全量不截断），供应商层中心卡与子卡同窗口同口径。 */
  supMats: Record<WinKey, Record<string, SupMatRow[]>>
}

const DATA = STAR_DATA as unknown as StarData

const PERIOD_KEY: Record<Period, WinKey> = { "7d": "3", "6w": "6", "12m": "12" }

// ───────────────────────── 几何：放射环 ─────────────────────────

const HALF_W = 128
const HALF_H = 56
const CENTER = { x: -HALF_W, y: -HALF_H }
const ROOT_R1 = 480
const ROOT_R2 = 760
const ROOT_K = 2
const CAT_R = 520
const MAT_R = 460
const SUP_R = 520
/** 供应商层外圈直接展示的材料卡上限，超出部分合成一张「其余 N 种材料」聚合卡。 */
const TOP_MATS = 8

function at(angle: number, radius: number) {
  return {
    x: Math.round(Math.cos(angle) * radius) - HALF_W,
    y: Math.round(Math.sin(angle) * radius) - HALF_H,
  }
}

function ringAt(i: number, n: number, radius: number) {
  return at(-Math.PI / 2 + (i * 2 * Math.PI) / Math.max(n, 1), radius)
}

// ───────────────────────── 取值 / 派生 ─────────────────────────

const pctDelta = (amt: number, prev: number) =>
  prev > 0 ? Math.round(((amt - prev) / prev) * 1000) / 10 : 0

function mkValues(get: (k: WinKey) => { amt: number; prev: number }): Record<Period, MetricValue> {
  const out = {} as Record<Period, MetricValue>
  for (const p of PERIODS) {
    const { amt, prev } = get(PERIOD_KEY[p])
    out[p] = { value: Math.round(amt), delta: pctDelta(amt, prev) }
  }
  return out
}

const sumPrev = (w: Win) => w.cats.reduce((s, c) => s + c.amtPrev, 0)

function matIn(w: Win, cat: string, mat: string): MatRow | undefined {
  return w.cats.find((c) => c.cat === cat)?.top.find((m) => m.name === mat)
}

function matValues(cat: string, mat: string) {
  return mkValues((k) => {
    const m = matIn(DATA.w[k], cat, mat)
    return { amt: m?.amt ?? 0, prev: m?.amtPrev ?? 0 }
  })
}

function supValues(cat: string, mat: string, sup: string) {
  return mkValues((k) => {
    const s = matIn(DATA.w[k], cat, mat)?.sups.find((x) => x.name === sup)
    return { amt: s?.amt ?? 0, prev: s?.amtPrev ?? 0 }
  })
}

/** 某供应商在某窗口的全部供货材料（全量）。 */
const supMatRows = (k: WinKey, sup: string): SupMatRow[] =>
  DATA.supMats[k]?.[sup] ?? []

function supMatValues(sup: string, mat: string) {
  return mkValues((k) => {
    const m = supMatRows(k, sup).find((x) => x.name === mat)
    return { amt: m?.amt ?? 0, prev: m?.amtPrev ?? 0 }
  })
}

/** 一组材料（「其余 N 种」聚合卡）按窗口汇总。 */
function supRestValues(sup: string, names: Set<string>) {
  return mkValues((k) => {
    let amt = 0
    let prev = 0
    for (const m of supMatRows(k, sup)) {
      if (names.has(m.name)) {
        amt += m.amt
        prev += m.amtPrev
      }
    }
    return { amt, prev }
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
  goal: MetricData["goal"],
  pos: { x: number; y: number }
): MetricNodeType {
  return {
    id,
    type: "metric",
    position: pos,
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

/** 当前 trail 对应的整张画布：中心 + 外环（+ 根层全貌网的材料分支）。 */
function buildRaw(trail: Step[], pk: WinKey): { nodes: MetricNodeType[]; edges: MapEdgeType[] } {
  const nodes: MetricNodeType[] = []
  const edges: MapEdgeType[] = []
  const w12 = DATA.w[pk]
  const total12 = w12.amt || 1

  if (trail.length === 0) {
    // 根层：顶部居中「采购中心」汇总卡压阵，下方大类按金额降序分两列
    // （行铺：左 1/3/5…，右 2/4/6…）；不画根→大类连线，免 11 条线穿卡片。
    const COL_W = 256
    const CARD_H = 104
    const GAP_X = 80
    const GAP_Y = 16
    const GAP_ROOT = 32
    const TOTAL_W = COL_W * 2 + GAP_X
    nodes.push(
      mkNode(
        "root",
        "采购中心",
        "north_star",
        mkValues((k) => ({ amt: DATA.w[k].amt, prev: sumPrev(DATA.w[k]) })),
        undefined,
        { x: (TOTAL_W - COL_W) / 2, y: 0 }
      )
    )
    const top = CARD_H + GAP_ROOT
    w12.cats.forEach((c, i) => {
      const cid = `cat|${c.cat}`
      const col = i % 2
      const row = Math.floor(i / 2)
      nodes.push(
        mkNode(
          cid,
          c.cat,
          "input",
          mkValues((k) => {
            const x = DATA.w[k].cats.find((cc) => cc.cat === c.cat)
            return { amt: x?.amt ?? 0, prev: x?.amtPrev ?? 0 }
          }),
          { label: "占总额", progress: pct(c.amt, total12) },
          { x: col === 0 ? 0 : COL_W + GAP_X, y: top + row * (CARD_H + GAP_Y) }
        )
      )
    })
    return { nodes, edges }
  }

  if (trail[0].kind === "cat" && trail.length === 1) {
    const cname = trail[0].name
    const c12 = w12.cats.find((c) => c.cat === cname)
    if (!c12) return { nodes, edges }
    const cid = `cat|${cname}`
    nodes.push(
      mkNode(
        cid,
        cname,
        "north_star",
        mkValues((k) => {
          const x = DATA.w[k].cats.find((cc) => cc.cat === cname)
          return { amt: x?.amt ?? 0, prev: x?.amtPrev ?? 0 }
        }),
        { label: "占总额", progress: pct(c12.amt, total12) },
        CENTER
      )
    )
    const catMats = c12.top.slice(0, 9)
    catMats.forEach((m, i) => {
      const mid = `mat|${cname}|${m.name}`
      nodes.push(
        mkNode(
          mid,
          m.name,
          "input",
          matValues(cname, m.name),
          { label: "占大类", progress: pct(m.amt, c12.amt) },
          ringAt(i, catMats.length, CAT_R)
        )
      )
      edges.push(mkEdge(cid, mid, m.amt / c12.amt))
    })
    return { nodes, edges }
  }

  if (trail.length === 2) {
    const cname = trail[0].name
    const mname = trail[1].name
    const c12 = w12.cats.find((c) => c.cat === cname)
    if (!c12) return { nodes, edges }
    const m12 = matIn(w12, cname, mname)
    const cid = `mat|${cname}|${mname}`
    nodes.push(
      mkNode(
        cid,
        mname,
        "north_star",
        matValues(cname, mname),
        m12 ? { label: "占大类", progress: pct(m12.amt, c12.amt) } : undefined,
        CENTER
      )
    )
    if (!m12) return { nodes, edges }
    m12.sups.forEach((s, i) => {
      const sid = `sup|${mname}|${s.name}`
      nodes.push(
        mkNode(
          sid,
          s.name,
          "input",
          supValues(cname, mname, s.name),
          { label: "占材料", progress: pct(s.amt, m12.amt) },
          ringAt(i, m12.sups.length, MAT_R)
        )
      )
      edges.push(mkEdge(cid, sid, s.amt / m12.amt))
    })
    return { nodes, edges }
  }

  if (trail.length === 3) {
    const mname = trail[1].name
    const sname = trail[2].name
    const sid = `sup|${mname}|${sname}`
    const allMats = supMatRows(pk, sname)
    const total = allMats.reduce((s, m) => s + m.amt, 0)
    const inMat = allMats.find((m) => m.name === mname)?.amt ?? 0
    // 中心卡 = 该供应商全部供货材料合计（按所选窗口，与子卡同口径）；
    // 进度 = 当前下钻的那条材料占该供应商总额（与子卡「占该供应商」同一分母）。
    nodes.push(
      mkNode(
        sid,
        sname,
        "north_star",
        mkValues((k) => {
          const rows = supMatRows(k, sname)
          return {
            amt: rows.reduce((s, m) => s + m.amt, 0),
            prev: rows.reduce((s, m) => s + m.amtPrev, 0),
          }
        }),
        total > 0
          ? { label: "该材料占该供应商", progress: pct(inMat, total) }
          : undefined,
        CENTER
      )
    )
    if (allMats.length === 0) return { nodes, edges }
    const shown = allMats.slice(0, TOP_MATS)
    const rest = allMats.slice(TOP_MATS)
    shown.forEach((m, i) => {
      const mid = `mat2|${m.name}`
      nodes.push(
        mkNode(
          mid,
          m.name,
          "input",
          supMatValues(sname, m.name),
          { label: "占该供应商", progress: pct(m.amt, total) },
          ringAt(i, shown.length, SUP_R)
        )
      )
      edges.push(mkEdge(sid, mid, m.amt / total))
    })
    // 超出前 8 的尾部材料合成一张「其余 N 种」卡：子卡合计 = 中心卡，不再悄悄漏掉尾巴。
    if (rest.length > 0) {
      const restAmt = rest.reduce((s, m) => s + m.amt, 0)
      const rid = `mat2|≠${rest.length}`
      nodes.push(
        mkNode(
          rid,
          `其余 ${rest.length} 种材料`,
          "input",
          supRestValues(sname, new Set(rest.map((m) => m.name))),
          { label: "占该供应商", progress: pct(restAmt, total) },
          ringAt(shown.length, shown.length + 1, SUP_R)
        )
      )
      edges.push(mkEdge(sid, rid, restAmt / total))
    }
    return { nodes, edges }
  }

  return { nodes, edges }
}

/** dagre 左→右层级树：每层一列，同级竖排（根层两列已手写坐标，不走 dagre）。 */
function buildLevel(trail: Step[], pk: WinKey): { nodes: MetricNodeType[]; edges: MapEdgeType[] } {
  const built = buildRaw(trail, pk)
  if (trail.length === 0) return built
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

function SupplyStarMapInner() {
  const [period, setPeriod] = useState<Period>("12m")
  const [trail, setTrail] = useState<Step[]>([])
  const [nodes, setNodes, onNodesChange] = useNodesState<MetricNodeType>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<MapEdgeType>([])
  const { fitView } = useReactFlow<MetricNodeType, MapEdgeType>()

  const trailKey = trail.map((s) => `${s.kind}:${s.name}`).join("/") || "root"

  useEffect(() => {
    const built = buildLevel(trail, PERIOD_KEY[period])
    setNodes(built.nodes)
    setEdges(built.edges)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trailKey, period, setNodes, setEdges])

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

  const win = DATA.w[PERIOD_KEY[period]]
  const rawMats = win.cats
    .filter((c) => c.cat !== "其他采购")
    .reduce((s, c) => s + c.mats, 0)
  const single = win.cats
    .filter((c) => c.cat !== "其他采购")
    .reduce((s, c) => s + c.single, 0)

  // 右上一行 = 老星图随层变的那 4 张 KPI（口径同老栈 starmapSummary / 分类汇总）
  const stats = (() => {
    if (trail.length === 0) {
      return `采购净额 ${formatValue("currency", win.amt)} · 原材料 ${rawMats} 种 · 供应商 ${win.sups} 家 · 单一来源 ${single} 种`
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
    const rows = supMatRows(PERIOD_KEY[period], trail[2].name)
    const tot = rows.reduce((s, m) => s + m.amt, 0)
    return `采购净额 ${formatValue("currency", tot)} · 供货材料 ${rows.length} 种`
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
        {/* 正式页内工具栏：面包屑(兼回上层) · 周期切换 · 随层 KPI 行 */}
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

export function SupplyStarMap() {
  return (
    <ReactFlowProvider>
      <SupplyStarMapInner />
    </ReactFlowProvider>
  )
}
