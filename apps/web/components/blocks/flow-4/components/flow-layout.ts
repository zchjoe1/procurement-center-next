/** Supply star map tree geometry: positions only. */

/**
 * Same-page tree layout for the supply star map: root on the left, categories
 * in two fixed right-hand columns (1/3/5… left, 2/4/6… right), and every
 * expanded branch in fixed columns to the right of the category columns. The
 * root and category positions never depend on what is expanded: descendants
 * only take free rows in their depth column, and previously placed nodes keep
 * their row via `rowHints`, so expanding or collapsing never moves a card that
 * was already on screen. The root sits in a row gap so the root→right-column
 * links can pass between cards.
 */
export const SUPPLY_TREE = {
  cardWidth: 256,
  cardHeight: 104,
  gapRoot: 96,
  gapX: 80,
  gapY: 16,
  /** Fixed vertical centre of the procurement-centre card, between rows 2/3. */
  rootY: 300,
  /** Rail above the first card row for left-category links to the right side. */
  railCorridorY: -40,
} as const

export type SupplyTreeLayoutNode = {
  id: string
  treeParentId: string | null
  depth: number
  side?: "left" | "right"
  position: { x: number; y: number }
}

export type SupplyTreeLayoutResult<N> = {
  nodes: N[]
  /** Row per depth≥2 node, passed back in so existing cards keep their row. */
  rowHints: Map<string, number>
}

function nearestFreeRow(desired: number, occupied: ReadonlySet<number>) {
  for (let distance = 0; ; distance += 1) {
    const below = desired + distance
    if (below >= 0 && !occupied.has(below)) return below
    const above = desired - distance
    if (distance > 0 && above >= 0 && !occupied.has(above)) return above
  }
}

export function layoutSupplyTree<N extends SupplyTreeLayoutNode>(
  nodes: N[],
  rowHints?: ReadonlyMap<string, number>
): SupplyTreeLayoutResult<N> {
  if (nodes.length === 0) return { nodes, rowHints: new Map() }

  const { cardWidth, cardHeight, gapRoot, gapX, gapY } = SUPPLY_TREE
  const rowPitch = cardHeight + gapY
  const colPitch = cardWidth + gapX
  const rowOf = new Map<string, number>()
  const nextHints = new Map<string, number>()

  // Root-layer categories keep the opening two-column rows forever: left
  // 0..5, right 0..4. Expansion never changes these rows or their columns.
  const catRows: Record<"left" | "right", number> = { left: 0, right: 0 }
  for (const node of nodes) {
    if (node.depth !== 1 || !node.side) continue
    const row = catRows[node.side]
    catRows[node.side] += 1
    rowOf.set(node.id, row)
  }

  const children = new Map<string, N[]>()
  for (const node of nodes) {
    if (!node.treeParentId) continue
    const list = children.get(node.treeParentId)
    if (list) list.push(node)
    else children.set(node.treeParentId, [node])
  }

  const maxDepth = nodes.reduce((max, node) => Math.max(max, node.depth), 0)
  for (let depth = 2; depth <= maxDepth; depth += 1) {
    const layer = nodes.filter((node) => node.depth === depth)
    const occupied = new Set<number>()
    const place = (node: N, row: number) => {
      rowOf.set(node.id, row)
      nextHints.set(node.id, row)
      occupied.add(row)
    }

    // Cards already on screen keep their hinted row first; only genuinely
    // new cards look for a free row afterwards.
    for (const node of layer) {
      const hint = rowHints?.get(node.id)
      if (hint !== undefined && hint >= 0 && !occupied.has(hint)) {
        place(node, hint)
      }
    }

    for (const node of layer) {
      if (rowOf.has(node.id)) continue
      const siblings = node.treeParentId
        ? (children.get(node.treeParentId) ?? [node])
        : [node]
      const index = siblings.indexOf(node)
      const parentRow = node.treeParentId
        ? (rowOf.get(node.treeParentId) ?? 0)
        : 0
      const desired = parentRow - Math.floor((siblings.length - 1) / 2) + index
      place(node, nearestFreeRow(desired, occupied))
    }
  }

  const leftCatsX = cardWidth + gapRoot
  const rightCatsX = leftCatsX + colPitch
  const xOf = (node: N) => {
    if (node.depth === 0) return 0
    if (node.depth === 1) {
      return node.side === "right" ? rightCatsX : leftCatsX
    }
    // Every deeper layer continues to the right of the category columns, so a
    // left-category branch can never collide with the right category column.
    return rightCatsX + (node.depth - 1) * colPitch
  }

  return {
    nodes: nodes.map((node) => ({
      ...node,
      position: {
        x: xOf(node),
        y:
          node.depth === 0
            ? SUPPLY_TREE.rootY
            : (rowOf.get(node.id) ?? 0) * rowPitch,
      },
    })),
    rowHints: nextHints,
  }
}
