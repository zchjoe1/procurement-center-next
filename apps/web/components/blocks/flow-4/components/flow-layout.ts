/**
 * Map geometry. dagre places the graph left to right, this converts its
 * centres into the top left positions React Flow wants. Positions only.
 */
import {
  Graph,
  layout,
  type EdgeLabel,
  type GraphLabel,
  type NodeLabel,
} from "@dagrejs/dagre"
import type { Edge, Node } from "@xyflow/react"

/** Seeds the layout before the cards are measured, so nothing reflows. */
export const NODE_WIDTH = 288
export const NODE_HEIGHT = 156

// ranksep is the gap between rank edges, so a link is this long whatever the
// cards do; nodesep keeps a column's cards from touching.
const RANK_GAP = 96
const SIBLING_GAP = 40

function sizeOf(node: Node) {
  return {
    width:
      node.measured?.width ?? node.width ?? node.initialWidth ?? NODE_WIDTH,
    height:
      node.measured?.height ?? node.height ?? node.initialHeight ?? NODE_HEIGHT,
  }
}

/** Leaving `align` unset is what centres a rank over the ranks beside it. */
export function layoutMap<N extends Node, E extends Edge>(
  nodes: N[],
  edges: E[]
): N[] {
  const graph = new Graph<GraphLabel, NodeLabel, EdgeLabel>({
    directed: true,
    multigraph: false,
    compound: false,
  })

  graph.setGraph({
    rankdir: "LR",
    ranksep: RANK_GAP,
    nodesep: SIBLING_GAP,
    marginx: 0,
    marginy: 0,
  })
  graph.setDefaultEdgeLabel(() => ({}))

  const boxes = new Map<string, { width: number; height: number }>()

  for (const node of nodes) {
    const box = sizeOf(node)

    boxes.set(node.id, box)
    graph.setNode(node.id, { ...box })
  }

  for (const edge of edges) {
    graph.setEdge(edge.source, edge.target)
  }

  layout(graph)

  return nodes.map((node) => {
    const placed = graph.node(node.id)
    const box = boxes.get(node.id)

    if (!placed || placed.x === undefined || placed.y === undefined || !box) {
      return node
    }

    return {
      ...node,
      position: {
        x: Math.round(placed.x - box.width / 2),
        y: Math.round(placed.y - box.height / 2),
      },
    }
  })
}