import { describe, expect, it } from "vitest"

import type {
  StarCatRow,
  StarMapData,
  StarSupProfile,
  StarWin,
  StarWinKey,
} from "@/lib/star-map"

import { SUPPLY_TREE } from "./flow-layout"
import { toggleExpanded } from "./supply-star-nav"
import { buildSupplyTree, type SupplyTreeNode } from "./supply-star-tree"

const CAT_COUNT = 11
const catName = (i: number) => `大类${i}`
const matName = (i: number, m: number) => `材料${i}-${m}`
const supName = (i: number, m: number, s: number) => `供${i}-${m}-${s}`

function makeWindow(scale: number): {
  win: StarWin
  profiles: Record<string, StarSupProfile>
} {
  const profiles: Record<string, StarSupProfile> = {}
  const cats: StarCatRow[] = []

  for (let i = 0; i < CAT_COUNT; i += 1) {
    const catAmt = (1000 - i * 10) * scale
    const top = [0, 1].map((m) => {
      const matAmt = (600 - m * 200) * scale
      const sups = [0, 1].map((s) => {
        const name = supName(i, m, s)
        const supAmt = (matAmt / 2) * 1
        profiles[name] = {
          amt: 5000 * scale,
          amtPrev: 4000 * scale,
          top: [
            {
              name: `供货${i}-${m}-${s}-A`,
              amt: 2000 * scale,
              amtPrev: 1500 * scale,
            },
            {
              name: `供货${i}-${m}-${s}-B`,
              amt: 1000 * scale,
              amtPrev: 900 * scale,
            },
          ],
          restN: 3,
          restAmt: 2000 * scale,
          restPrev: 1600 * scale,
        }
        return { name, amt: supAmt, amtPrev: supAmt * 0.8 }
      })
      return {
        name: matName(i, m),
        ns: 2,
        amt: matAmt,
        amtPrev: matAmt * 0.8,
        sups,
      }
    })
    cats.push({
      cat: catName(i),
      amt: catAmt,
      amtPrev: catAmt * 0.8,
      mats: 2,
      sups: 4,
      single: 0,
      top,
    })
  }

  return {
    win: {
      from: "2026-01",
      to: "2026-11",
      amt: 10000 * scale,
      mats: 22,
      sups: 44,
      cats,
    },
    profiles,
  }
}

function makeData(): StarMapData {
  const keys: StarWinKey[] = ["3", "6", "12"]
  const w = {} as Record<StarWinKey, StarWin>
  const supMats = {} as Record<StarWinKey, Record<string, StarSupProfile>>
  keys.forEach((key, index) => {
    const built = makeWindow(index + 1)
    // Other periods arrive in a different amount order; slots must still hold.
    if (key === "3") built.win.cats.reverse()
    if (key === "6") built.win.cats.push(built.win.cats.shift()!)
    w[key] = built.win
    supMats[key] = built.profiles
  })
  return {
    meta: {
      maxYm: "2026-11",
      froms: { "3": "2026-09", "6": "2026-06", "12": "2026-01" },
    },
    w,
    supMats,
  }
}

const DATA = makeData()
const CAT0 = `cat|${catName(0)}`
const CAT1 = `cat|${catName(1)}`
const MAT0 = `mat|${catName(0)}|${matName(0, 0)}`
const MAT1 = `mat|${catName(0)}|${matName(0, 1)}`
const MAT2 = `mat|${catName(1)}|${matName(1, 0)}`
const SUP0 = `sup|${catName(0)}|${matName(0, 0)}|${supName(0, 0, 0)}`

type Built = ReturnType<typeof buildSupplyTree>

/** Mimics the component: remembers each card's row across rebuilds. */
function steps(...expandedSets: Iterable<string>[]): Built {
  let hints = new Map<string, number>()
  let built: Built | undefined
  for (const ids of expandedSets) {
    built = buildSupplyTree(DATA, "12", new Set(ids), hints)
    hints = built.rowHints
  }
  return built!
}

const at = (nodes: SupplyTreeNode[], id: string) => {
  const node = nodes.find((candidate) => candidate.id === id)
  if (!node) throw new Error(`missing node ${id}`)
  return node.position
}

const snapshot = (nodes: SupplyTreeNode[]) =>
  new Map(nodes.map((node) => [node.id, { ...node.position }]))

function expectKept(
  before: Map<string, { x: number; y: number }>,
  nodes: SupplyTreeNode[],
  keptIds?: string[]
) {
  for (const node of nodes) {
    const prev = before.get(node.id)
    if (!prev) continue
    if (keptIds && !keptIds.includes(node.id)) continue
    expect({ id: node.id, ...node.position }).toEqual({ id: node.id, ...prev })
  }
}

const W = SUPPLY_TREE.cardWidth
const H = SUPPLY_TREE.cardHeight

function expectNoOverlap(nodes: SupplyTreeNode[]) {
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i]
      const b = nodes[j]
      const overlap =
        a.position.x < b.position.x + W &&
        b.position.x < a.position.x + W &&
        a.position.y < b.position.y + H &&
        b.position.y < a.position.y + H
      expect(overlap, `${a.id} overlaps ${b.id}`).toBe(false)
    }
  }
}

function expectValidTree(built: Built) {
  const nodeIds = new Set(built.nodes.map((node) => node.id))
  const edgeIds = built.edges.map((edge) => edge.id)
  expect(new Set(edgeIds).size).toBe(edgeIds.length)
  expect(built.edges).toHaveLength(built.nodes.length - 1)
  for (const edge of built.edges) {
    expect(nodeIds.has(edge.source)).toBe(true)
    expect(nodeIds.has(edge.target)).toBe(true)
    expect(edge.data?.lane).toBeTruthy()
  }
  const incoming = new Map<string, number>()
  for (const edge of built.edges) {
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1)
  }
  for (const node of built.nodes) {
    if (node.id === "root") continue
    expect(incoming.get(node.id), `${node.id} incoming`).toBe(1)
  }
  expectNoOverlap(built.nodes)
}

const initial = steps([])
const initialPositions = snapshot(initial.nodes)

describe("供应星图固定布局与追加式展开", () => {
  it("初始仍是采购中心在左、11 个大类在右两列，根与大类坐标固定", () => {
    expect(initial.nodes).toHaveLength(12)
    expect(initial.edges).toHaveLength(11)
    expect(new Set(initial.edges.map((edge) => edge.id)).size).toBe(11)
    expect(at(initial.nodes, "root")).toEqual({ x: 0, y: 300 })

    for (let i = 0; i < CAT_COUNT; i += 1) {
      const pos = at(initial.nodes, `cat|${catName(i)}`)
      expect(pos.x).toBe(i % 2 === 0 ? 352 : 688)
      expect(pos.y).toBe(Math.floor(i / 2) * 120)
    }
    expect(
      initial.edges.filter((edge) => edge.data?.lane === "root-gap")
    ).toHaveLength(5)
    expect(
      initial.edges.filter((edge) => edge.data?.lane === "col-gap")
    ).toHaveLength(6)
    expectValidTree(initial)
  })

  it("展开左侧大类：根与 11 个大类一个都不动，材料追加到最右列且不压右列大类", () => {
    const next = steps([], [CAT0])

    expectKept(initialPositions, next.nodes)
    expect(next.nodes).toHaveLength(14)
    expect(
      next.nodes.filter((node) => node.id.startsWith("cat|"))
    ).toHaveLength(11)
    expect(next.nodes.find((node) => node.id === CAT0)?.data.expanded).toBe(
      true
    )
    expect(at(next.nodes, MAT0)).toEqual({ x: 1024, y: 0 })
    expect(at(next.nodes, MAT1)).toEqual({ x: 1024, y: 120 })
    expect(at(next.nodes, CAT1).x).toBe(688)
    expect(
      next.edges
        .filter((edge) => edge.source === CAT0)
        .map((edge) => edge.data?.lane)
    ).toEqual(["left-rail", "left-rail"])
    expectValidTree(next)
  })

  it("再展开右侧大类：已有节点位置不变，新列不重叠且新边走列间通道", () => {
    const first = steps([], [CAT0])
    const firstPositions = snapshot(first.nodes)
    const both = steps([], [CAT0], [CAT0, CAT1])

    expectKept(initialPositions, both.nodes)
    expectKept(firstPositions, both.nodes)
    expect(at(both.nodes, MAT2).x).toBe(1024)
    expect(at(both.nodes, CAT1).x).toBe(688)
    expect(
      both.edges
        .filter((edge) => edge.source === CAT1)
        .map((edge) => edge.data?.lane)
    ).toEqual(["col-gap", "col-gap"])
    expectValidTree(both)
  })

  it("逐层展开材料与供应商：每步旧节点都不动，深层列依次向右", () => {
    const s1 = steps([], [CAT0])
    const p1 = snapshot(s1.nodes)
    const s2 = steps([], [CAT0], [CAT0, MAT0])
    const p2 = snapshot(s2.nodes)
    const s3 = steps([], [CAT0], [CAT0, MAT0], [CAT0, MAT0, SUP0])
    const p3 = snapshot(s3.nodes)

    expectKept(initialPositions, s2.nodes)
    expectKept(p1, s2.nodes)
    expectKept(p2, s3.nodes)
    expect(at(s2.nodes, SUP0)).toEqual({ x: 1360, y: 0 })
    expect(at(s3.nodes, SUP0)).toEqual({ x: 1360, y: 0 })
    const leaf = s3.nodes.find((node) => node.id.startsWith("mat2|"))
    expect(leaf?.position.x).toBe(1696)
    expect(leaf?.data.expandable).toBe(false)
    expect(s3.edges.find((edge) => edge.source === SUP0)?.data?.lane).toBe(
      "col-gap"
    )
    expect(s3.edges.find((edge) => edge.target === SUP0)?.data?.lane).toBe(
      "col-gap"
    )
    expect(s3.nodes.filter((node) => node.id.startsWith("mat2|"))).toHaveLength(
      3
    )
    expectValidTree(s3)
  })

  it("收起左侧大类时右侧已展开材料不移动；再展开也不挤动右侧", () => {
    const both = steps([], [CAT0, CAT1])
    const bothPositions = snapshot(both.nodes)
    const onlyRight = steps([], [CAT0, CAT1], [CAT1])

    expectKept(initialPositions, onlyRight.nodes)
    expectKept(bothPositions, onlyRight.nodes)
    expect(onlyRight.nodes.some((node) => node.treeParentId === CAT0)).toBe(
      false
    )
    expect(
      onlyRight.nodes.filter((node) => node.treeParentId === CAT1)
    ).toHaveLength(2)

    const rightPositions = snapshot(onlyRight.nodes)
    const reopened = steps([], [CAT0, CAT1], [CAT1], [CAT0, CAT1])
    expectKept(initialPositions, reopened.nodes)
    expectKept(rightPositions, reopened.nodes)
    expect(
      reopened.nodes.filter((node) => node.treeParentId === CAT1)
    ).toHaveLength(2)
    expectValidTree(reopened)

    const collapsed = toggleExpanded(new Set([CAT0, CAT1]), CAT0)
    expect(collapsed.has(CAT1)).toBe(true)
    expect(collapsed.has(CAT0)).toBe(false)
  })

  it("11 个大类全部展开到四层：列位置固定、节点互不重叠、边完整唯一", () => {
    const expanded = new Set<string>()
    for (let i = 0; i < CAT_COUNT; i += 1) {
      expanded.add(`cat|${catName(i)}`)
      for (let m = 0; m < 2; m += 1) {
        expanded.add(`mat|${catName(i)}|${matName(i, m)}`)
        for (let s = 0; s < 2; s += 1) {
          expanded.add(`sup|${catName(i)}|${matName(i, m)}|${supName(i, m, s)}`)
        }
      }
    }
    const built = steps([], [...expanded])

    expectKept(initialPositions, built.nodes)
    for (const node of built.nodes) {
      if (node.depth === 0) expect(node.position.x).toBe(0)
      if (node.depth === 1) {
        expect(node.position.x).toBe(node.side === "left" ? 352 : 688)
      }
      if (node.depth === 2) expect(node.position.x).toBe(1024)
      if (node.depth === 3) expect(node.position.x).toBe(1360)
      if (node.depth === 4) expect(node.position.x).toBe(1696)
    }
    const leftMatEdges = built.edges.filter(
      (edge) =>
        edge.source.startsWith("cat|") &&
        built.nodes.find((node) => node.id === edge.source)?.side === "left"
    )
    expect(leftMatEdges.length).toBeGreaterThan(0)
    expect(leftMatEdges.every((edge) => edge.data?.lane === "left-rail")).toBe(
      true
    )
    expectValidTree(built)
  })

  it("切换周期沿用展开集合、坐标与行提示", () => {
    const expanded = new Set([CAT0, MAT0])
    const hints = new Map<string, number>()
    const long = buildSupplyTree(DATA, "12", expanded, hints)
    const short = buildSupplyTree(DATA, "3", expanded, long.rowHints)
    expect(short.nodes.map((node) => node.id)).toEqual(
      long.nodes.map((node) => node.id)
    )
    expect(short.nodes.map((node) => node.position)).toEqual(
      long.nodes.map((node) => node.position)
    )
    for (let i = 0; i < CAT_COUNT; i += 1) {
      const id = `cat|${catName(i)}`
      expect(at(short.nodes, id)).toEqual(initialPositions.get(id))
    }
    expect(short.edges).toHaveLength(long.edges.length)
    expect(short.rowHints).toEqual(long.rowHints)
    expect(long.nodes.find((node) => node.id === MAT0)?.data.expanded).toBe(
      true
    )
    expect(short.nodes.find((node) => node.id === MAT0)?.data.expanded).toBe(
      true
    )
    expectValidTree(short)
  })
})
