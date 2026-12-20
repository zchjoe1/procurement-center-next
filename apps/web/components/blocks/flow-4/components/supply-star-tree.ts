import type { StarMapData, StarWin, StarWinKey } from "@/lib/star-map"

import {
  PERIODS,
  type MapEdgeType,
  type MetricData,
  type MetricNodeType,
  type MetricRole,
  type MetricValue,
  type Period,
} from "./data"
import { layoutSupplyTree } from "./flow-layout"

export const PERIOD_KEY: Record<Period, StarWinKey> = {
  "7d": "3",
  "6w": "6",
  "12m": "12",
}

export type SupplyTreeNode = MetricNodeType & {
  treeParentId: string | null
  depth: number
  side?: "left" | "right"
}

type NodeMeta = {
  treeParentId: string | null
  depth: number
  side?: "left" | "right"
  expandable?: boolean
  expanded?: boolean
}

// ───────────────────────── 取值 / 派生 ─────────────────────────

const pctDelta = (amt: number, prev: number) =>
  prev > 0 ? Math.round(((amt - prev) / prev) * 1000) / 10 : 0

function mkValues(
  get: (k: StarWinKey) => { amt: number; prev: number }
): Record<Period, MetricValue> {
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

export const pct = (part: number, total: number) =>
  total > 0 ? Math.max(0, Math.min(100, Math.round((part / total) * 100))) : 0

// ───────────────────────── 节点 / 边构造 ─────────────────────────

function mkNode(
  id: string,
  title: string,
  role: MetricRole,
  values: Record<Period, MetricValue>,
  goal: MetricData["goal"],
  meta: NodeMeta
): SupplyTreeNode {
  return {
    id,
    type: "metric",
    position: { x: 0, y: 0 },
    width: 256,
    height: 104,
    treeParentId: meta.treeParentId,
    depth: meta.depth,
    ...(meta.side ? { side: meta.side } : {}),
    data: {
      title,
      role,
      aggregation: "sum",
      unit: "currency",
      direction: "up",
      values,
      ...(goal ? { goal } : {}),
      ...(meta.expandable !== undefined ? { expandable: meta.expandable } : {}),
      ...(meta.expanded !== undefined ? { expanded: meta.expanded } : {}),
    },
  }
}

function mkEdge(
  source: string,
  target: string,
  share: number,
  kind: "moves" | "drives" = "moves",
  lane?: "root-gap" | "left-rail" | "col-gap"
): MapEdgeType {
  return {
    id: `${source}=>${target}`,
    source,
    target,
    type: kind,
    data:
      kind === "moves" ? { correlation: share, ...(lane ? { lane } : {}) } : {},
  }
}

/**
 * 同页展开树：根层始终是采购中心 + 两列大类；已展开的节点递归带上子层，
 * 未展开的分支原样保留。节点位置交给 `layoutSupplyTree` 按列排布。
 */
export function buildSupplyTree(
  data: StarMapData,
  pk: StarWinKey,
  expanded: ReadonlySet<string>,
  rowHints?: ReadonlyMap<string, number>
): {
  nodes: SupplyTreeNode[]
  edges: MapEdgeType[]
  rowHints: Map<string, number>
} {
  const nodes: SupplyTreeNode[] = []
  const edges: MapEdgeType[] = []
  const win = data.w[pk]
  const total = win.amt || 1

  nodes.push(
    mkNode(
      "root",
      "采购中心",
      "north_star",
      mkValues((k) => ({ amt: data.w[k].amt, prev: sumPrev(data.w[k]) })),
      undefined,
      { treeParentId: null, depth: 0 }
    )
  )

  const addSupplier = (
    cat: string,
    mat: string,
    sname: string,
    sAmt: number,
    matAmt: number,
    side: "left" | "right"
  ) => {
    const sid = `sup|${cat}|${mat}|${sname}`
    const profile = data.supMats[pk]?.[sname]
    const totalSup = profile?.amt ?? 0
    const hasLeaves = !!profile && (profile.top.length > 0 || profile.restN > 0)
    const supExpanded = expanded.has(sid) && hasLeaves
    nodes.push(
      mkNode(
        sid,
        sname,
        "input",
        supValues(data, cat, mat, sname),
        { label: "占材料", progress: pct(sAmt, matAmt) },
        {
          treeParentId: `mat|${cat}|${mat}`,
          depth: 3,
          side,
          expandable: hasLeaves,
          expanded: supExpanded,
        }
      )
    )
    edges.push(
      mkEdge(`mat|${cat}|${mat}`, sid, sAmt / matAmt, "moves", "col-gap")
    )
    if (!supExpanded || !profile) return

    profile.top.forEach((m) => {
      const mid = `mat2|${cat}|${mat}|${sname}|${m.name}`
      nodes.push(
        mkNode(
          mid,
          m.name,
          "input",
          supMatValues(data, sname, m.name),
          { label: "占该供应商", progress: pct(m.amt, totalSup) },
          {
            treeParentId: sid,
            depth: 4,
            side,
            expandable: false,
            expanded: false,
          }
        )
      )
      edges.push(mkEdge(sid, mid, m.amt / totalSup, "moves", "col-gap"))
    })
    // 服务端把前 8 之外的尾部材料合成一组，子卡合计 = 中心卡，不再悄悄漏掉尾巴。
    if (profile.restN > 0) {
      const rid = `mat2|${cat}|${mat}|${sname}|≠${profile.restN}`
      nodes.push(
        mkNode(
          rid,
          `其余 ${profile.restN} 种材料`,
          "input",
          supRestValues(data, sname),
          {
            label: "占该供应商",
            progress: pct(profile.restAmt, totalSup),
          },
          {
            treeParentId: sid,
            depth: 4,
            side,
            expandable: false,
            expanded: false,
          }
        )
      )
      edges.push(
        mkEdge(sid, rid, profile.restAmt / totalSup, "moves", "col-gap")
      )
    }
  }

  const addMaterial = (
    cat: string,
    catAmt: number,
    m: StarWin["cats"][number]["top"][number],
    side: "left" | "right"
  ) => {
    const mid = `mat|${cat}|${m.name}`
    const hasSups = m.sups.length > 0
    const matExpanded = expanded.has(mid) && hasSups
    nodes.push(
      mkNode(
        mid,
        m.name,
        "input",
        matValues(data, cat, m.name),
        { label: "占大类", progress: pct(m.amt, catAmt) },
        {
          treeParentId: `cat|${cat}`,
          depth: 2,
          side,
          expandable: hasSups,
          expanded: matExpanded,
        }
      )
    )
    // A left-column category's children live past the right category column;
    // its link takes the rail above the cards so it crosses no category card.
    edges.push(
      mkEdge(
        `cat|${cat}`,
        mid,
        m.amt / catAmt,
        "moves",
        side === "left" ? "left-rail" : "col-gap"
      )
    )
    if (!matExpanded) return

    m.sups.forEach((s) => {
      addSupplier(cat, m.name, s.name, s.amt, m.amt, side)
    })
  }

  // A category owns the same slot in every period. Windows arrive sorted by
  // amount, so using their array order would swap category rows when the
  // period changes; anchor the order on the default 12-month window instead.
  const canonicalCats = data.w["12"].cats
  const canonicalNames = new Set(canonicalCats.map((c) => c.cat))
  const orderedCats: { c: StarWin["cats"][number]; index: number }[] = []
  canonicalCats.forEach((base, index) => {
    const c = win.cats.find((candidate) => candidate.cat === base.cat)
    if (c) orderedCats.push({ c, index })
  })
  win.cats.forEach((c, index) => {
    if (!canonicalNames.has(c.cat)) {
      orderedCats.push({ c, index: canonicalCats.length + index })
    }
  })

  orderedCats.forEach(({ c, index }) => {
    const side: "left" | "right" = index % 2 === 0 ? "left" : "right"
    const cid = `cat|${c.cat}`
    const hasMats = c.top.length > 0
    const catExpanded = expanded.has(cid) && hasMats
    nodes.push(
      mkNode(
        cid,
        c.cat,
        "input",
        mkValues((k) => {
          const x = data.w[k].cats.find((cc) => cc.cat === c.cat)
          return { amt: x?.amt ?? 0, prev: x?.amtPrev ?? 0 }
        }),
        { label: "占总额", progress: pct(c.amt, total) },
        {
          treeParentId: "root",
          depth: 1,
          side,
          expandable: hasMats,
          expanded: catExpanded,
        }
      )
    )
    // The second category column sits behind the first; its links route
    // through the gap between columns so no card hides the line or label.
    edges.push(
      mkEdge(
        "root",
        cid,
        c.amt / total,
        "moves",
        index % 2 === 1 ? "root-gap" : "col-gap"
      )
    )
    if (!catExpanded) return

    c.top.slice(0, 9).forEach((m) => {
      addMaterial(c.cat, c.amt, m, side)
    })
  })

  const laidOut = layoutSupplyTree(nodes, rowHints)
  return { nodes: laidOut.nodes, edges, rowHints: laidOut.rowHints }
}
