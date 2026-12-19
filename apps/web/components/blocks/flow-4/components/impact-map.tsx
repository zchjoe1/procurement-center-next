"use client"

/**
 * Repeat Order Growth: the work on the left, the number it is meant to move
 * in the middle, and what that number pays into on the right. Swap
 * INITIAL_NODES and INITIAL_EDGES in data.tsx for your own map.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  addEdge,
  getOutgoers,
  Panel,
  ReactFlowProvider,
  reconnectEdge,
  useEdgesState,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeTypes,
  type FitViewOptions,
  type IsValidConnection,
  type NodeTypes,
  type OnBeforeDelete,
  type OnDelete,
  type OnMoveEnd,
} from "@xyflow/react"
import { toast } from "sonner"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Separator } from "@/components/ui/separator"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group"

import { CanvasToolbar, type CanvasTool } from "./canvas-toolbar"
import {
  createInitiativeNode,
  createMetricNode,
  formatCorrelation,
  formatDelta,
  formatValue,
  INITIAL_EDGES,
  INITIAL_NODES,
  isGood,
  MAP,
  NORTH_STAR_ID,
  PERIOD_LABEL,
  PERIOD_SHORT,
  PERIODS,
  ROLE_MARK,
  SOURCE_MARK,
  STATUS_CHIP,
  TOAST_SUCCESS_ICON,
  type MapEdgeType,
  type MapNodeType,
  type MetricRole,
  type Period,
} from "./data"
import { useDeleteConfirmation } from "./delete-confirmation"
import { FlowCanvas } from "./flow-canvas"
import { FlowKeys } from "./flow-keys"
import { layoutMap } from "./flow-layout"
import { DrivesEdge, MovesEdge } from "./impact-edge"
import { InitiativeNode } from "./initiative-node"
import { MapActionsProvider, type Draft, type Link } from "./map-actions"
import { AddMetricButton, MapMenu } from "./map-controls"
import { MetricNode } from "./metric-node"
import { NodeInspectorPanel } from "./node-inspector"

// Module scope: a new nodeTypes or edgeTypes object per render remounts
// every node and edge on the canvas.
const nodeTypes = {
  initiative: InitiativeNode,
  metric: MetricNode,
} satisfies NodeTypes

const edgeTypes = {
  drives: DrivesEdge,
  moves: MovesEdge,
} satisfies EdgeTypes

const plural = (count: number, noun: string) => `${count} ${noun}`

const isPeriod = (value: unknown): value is Period =>
  PERIODS.some((key) => key === value)

// The kit's edge stroke is translucent, so a shared trunk darkened where two
// links overlap; the same grey mixed into the page stays one solid color.
const EDGE_STROKE =
  "[--xy-edge-stroke:color-mix(in_oklab,var(--muted-foreground)_45%,var(--background))]"

// The air between the map and whatever bounds it, so no card meets an edge.
const CANVAS_INSET = 24

// The canvas toolbar floats over the bottom edge: 16px inset, a bar up to 44px
// tall in the roomiest style, then the same air.
const TOOLBAR_RESERVE = 16 + 44 + CANVAS_INSET

// Equal sides centre the map under the period toggle; the bottom clears the bar.
// A phone pans at half scale, and maxZoom 1 never magnifies a map that fits.
const FIT_VIEW_OPTIONS = {
  minZoom: 0.5,
  maxZoom: 1,
  padding: {
    top: `${CANVAS_INSET}px`,
    right: `${CANVAS_INSET}px`,
    bottom: `${TOOLBAR_RESERVE}px`,
    left: `${CANVAS_INSET}px`,
  },
} satisfies FitViewOptions<MapNodeType>

// The inspector floats over the end edge, so the graph reserves its width
// rather than framing behind it: 384px panel, 16px inset, 24px of air.
const PANEL_RESERVE = 424
const PANEL_FIT_OPTIONS = {
  minZoom: 0.5,
  maxZoom: 1,
  padding: {
    top: `${CANVAS_INSET}px`,
    right: `${PANEL_RESERVE}px`,
    bottom: `${TOOLBAR_RESERVE}px`,
    left: `${CANVAS_INSET}px`,
  },
} satisfies FitViewOptions<MapNodeType>

// The panel opens on load where the columns up to the north star still read
// beside it, near 0.7 scale at 1200px; narrower, the map opens alone.
const OPEN_QUERY = "(min-width: 1200px)"

// The whole chain takes the opening once it fits at this share of the scale the
// columns up to the star would get; hiding a column is not worth more.
const WHOLE_CHAIN_SHARE = 0.9

// Below this the inspector is a sheet over the canvas and reserves no width.
const DOCKED_QUERY = "(min-width: 1024px)"

// The columns the seeded map sits in: work, inputs, the star, what it pays
// into, at the pitch Auto layout settles on so a tidy moves nothing sideways.
const COLUMN_X = { initiative: 0, input: 352, north_star: 704, kpi: 1056 }
const COLUMN_PITCH = 352
const ROW_PITCH = 170

// Inserted ids are counted, never random, so a session reproduces exactly.
let seq = INITIAL_NODES.length

/** The row under the lowest card in a column, so an add never lands on one. */
function nextRow(nodes: MapNodeType[], x: number): number {
  const column = nodes.filter(
    (node) => Math.abs(node.position.x - x) < COLUMN_PITCH / 2
  )

  return column.length
    ? Math.max(...column.map((node) => node.position.y)) + ROW_PITCH
    : 0
}

/** Whether a walk downstream from one card reaches another. */
function reaches(
  fromId: string,
  toId: string,
  nodes: MapNodeType[],
  edges: MapEdgeType[]
): boolean {
  const seen = new Set<string>()
  const stack = [fromId]

  while (stack.length) {
    const id = stack.pop() as string

    if (id === toId) return true
    if (seen.has(id)) continue
    seen.add(id)

    const node = nodes.find((candidate) => candidate.id === id)

    if (node) {
      for (const next of getOutgoers(node, nodes, edges)) stack.push(next.id)
    }
  }

  return false
}

/** The panel's copy of a card, with every number as the text it edits. */
function draftOf(node: MapNodeType): Draft {
  if (node.type === "initiative") {
    return {
      kind: "initiative",
      title: node.data.title,
      source: node.data.source,
      issues: String(node.data.issues),
      done: String(node.data.done),
      status: node.data.status,
    }
  }

  const values = {} as Record<Period, { value: string; delta: string }>

  for (const period of PERIODS) {
    values[period] = {
      value: String(node.data.values[period].value),
      delta: String(node.data.values[period].delta),
    }
  }

  return {
    kind: "metric",
    title: node.data.title,
    role: node.data.role,
    aggregation: node.data.aggregation,
    unit: node.data.unit,
    direction: node.data.direction,
    values,
    goalLabel: node.data.goal?.label ?? "",
    goalProgress: String(node.data.goal?.progress ?? 0),
  }
}

/** A typed number, or zero for a field left blank, half typed, or "-0". */
function num(text: string): number {
  const value = Number(text)

  return Number.isFinite(value) && value !== 0 ? value : 0
}

const EMPTY_DRAFT: Draft = {
  kind: "initiative",
  title: "",
  source: "growth",
  issues: "0",
  done: "0",
  status: "backlog",
}

// A link the map could never read is refused at the drop: a loop, a second
// link between the same two cards, or a cycle of influence.
function useValidConnection(
  nodesRef: React.RefObject<MapNodeType[]>,
  edgesRef: React.RefObject<MapEdgeType[]>
): IsValidConnection<Edge> {
  return useCallback(
    (connection) => {
      const { source, target } = connection

      if (!source || !target || source === target) return false
      if (
        edgesRef.current.some(
          (edge) => edge.source === source && edge.target === target
        )
      ) {
        return false
      }

      return !reaches(target, source, nodesRef.current, edgesRef.current)
    },
    [edgesRef, nodesRef]
  )
}

export function ImpactMap() {
  return (
    <ReactFlowProvider>
      <ImpactMapEditor />
    </ReactFlowProvider>
  )
}

function ImpactMapEditor() {
  const [nodes, setNodes, onNodesChange] =
    useNodesState<MapNodeType>(INITIAL_NODES)
  const [edges, setEdges, onEdgesChange] =
    useEdgesState<MapEdgeType>(INITIAL_EDGES)
  const { deleteElements, fitView, getNodes, getNodesBounds, setViewport } =
    useReactFlow<MapNodeType, MapEdgeType>()
  const canvasRef = useRef<HTMLDivElement>(null)
  const { onBeforeDelete, dialog } = useDeleteConfirmation()
  const nodesRef = useRef(nodes)
  const edgesRef = useRef(edges)
  // Holds the map a mutation replaced, so every Undo restores it exactly.
  const undoRef = useRef<{
    nodes: MapNodeType[]
    edges: MapEdgeType[]
  } | null>(null)

  // Returns the map it captured, so a toast holds its own snapshot and a later
  // edit cannot make an older Undo restore the wrong one.
  const snapshot = useCallback(() => {
    const taken = { nodes: nodesRef.current, edges: edgesRef.current }

    undoRef.current = taken

    return taken
  }, [])

  const restore = useCallback(
    (previous: { nodes: MapNodeType[]; edges: MapEdgeType[] } | null) => {
      if (!previous) return

      setNodes(previous.nodes)
      setEdges(previous.edges)
    },
    [setEdges, setNodes]
  )

  // Toast copy names the card by id lookup, so a rename never reports the old one.
  const titleOf = useCallback(
    (nodeId: string) =>
      nodesRef.current.find((node) => node.id === nodeId)?.data.title ?? "Card",
    []
  )
  const [period, setPeriod] = useState<Period>("7d")
  // Opens in Pan, so a first drag explores the map and never nudges a card.
  const [tool, setTool] = useState<CanvasTool>("hand")
  const [northStarId, setNorthStarId] = useState(NORTH_STAR_ID)
  const [inspected, setInspected] = useState<string | null>(null)
  // Closing keeps the card, so the panel is what slides off the canvas rather
  // than an empty box the panel emptied a frame earlier.
  const [inspectorOpen, setInspectorOpen] = useState(false)
  // Set only by the automatic open on load, cleared by any open a person makes.
  const [openedOnLoad, setOpenedOnLoad] = useState(false)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  // A card added off the current fold would read as nothing happening, so the
  // next commit brings it into view; "all" fits a layout, "opening" a reset.
  const revealRef = useRef<string | null>(null)
  // The mount fit lands before the panel has opened, so the frame is taken
  // again once the cards report their size; it runs once.
  const framedRef = useRef(false)
  const openedRef = useRef(false)
  const measured = useNodesInitialized()
  const isValidConnection = useValidConnection(nodesRef, edgesRef)
  // Every fit reserves the panel's width while it is open; a frozen or
  // reduced motion page gets the frame without the glide.
  const fitOptions = useMemo(
    () => (inspectorOpen ? PANEL_FIT_OPTIONS : FIT_VIEW_OPTIONS),
    [inspectorOpen]
  )
  const glide = () =>
    document.documentElement.dataset.demo === "frozen" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : 300

  // The toolbar's own move: the star at actual size, centred in the canvas the
  // toolbar and a docked panel leave free, with no card cut by the start edge.
  const frameStar = useCallback(
    (duration: number) => {
      const canvas = canvasRef.current

      if (!canvas) return

      const reserve = inspectorOpen && window.matchMedia(DOCKED_QUERY).matches
      const star = getNodesBounds([northStarId])
      const start = CANVAS_INSET
      const end = canvas.clientWidth - (reserve ? PANEL_RESERVE : CANVAS_INSET)
      const nodes = getNodes()
      let x = (start + end) / 2 - (star.x + star.width / 2)

      // A cut card slides in whole, or leaves the canvas when only a sliver shows
      // inside the reserve or the slide would push the star under the panel.
      for (let pass = 0; pass < nodes.length; pass += 1) {
        const cut = nodes.find((node) => {
          const left = node.position.x + x

          return left < start && left + (node.measured?.width ?? 0) > 0
        })

        if (!cut) break

        const left = cut.position.x + x
        const right = left + (cut.measured?.width ?? 0)
        const slide = start - left

        x +=
          right <= start || star.x + x + slide + star.width > end
            ? -right
            : slide
      }

      void setViewport(
        {
          x,
          y:
            (canvas.clientHeight - TOOLBAR_RESERVE + CANVAS_INSET) / 2 -
            (star.y + star.height / 2),
          zoom: 1,
        },
        { duration }
      )
    },
    [getNodes, getNodesBounds, inspectorOpen, northStarId, setViewport]
  )

  // Beside a docked panel the map opens on the columns up to the star, the panel
  // edge on the next column so its links stay in view and it slides under whole.
  const frameOpening = useCallback(
    (duration: number) => {
      const canvas = canvasRef.current
      const docked = inspectorOpen && window.matchMedia(DOCKED_QUERY).matches
      const nodes = getNodes()

      if (!canvas || !docked || !nodes.length) {
        void fitView({ ...fitOptions, duration })
        return
      }

      const height = canvas.clientHeight
      const panel = canvas.clientWidth - PANEL_RESERVE + CANVAS_INSET
      const chain = getNodesBounds(nodes)
      const star = getNodesBounds([northStarId])
      const past = nodes
        .map((node) => node.position.x)
        .filter((left) => left >= star.x + star.width)
      const tall = (height - CANVAS_INSET - TOOLBAR_RESERVE) / chain.height
      const whole = Math.min(
        1,
        (canvas.clientWidth - CANVAS_INSET - PANEL_RESERVE) / chain.width,
        tall
      )
      const next = Math.min(...past)
      const zoom = Math.min(1, (panel - CANVAS_INSET) / (next - chain.x), tall)

      if (!past.length || whole >= zoom * WHOLE_CHAIN_SHARE) {
        void fitView({ ...fitOptions, duration })
        return
      }

      void setViewport(
        {
          x: panel - next * zoom,
          y:
            (height - TOOLBAR_RESERVE + CANVAS_INSET) / 2 -
            (chain.y + chain.height / 2) * zoom,
          zoom,
        },
        { duration }
      )
    },
    [
      fitOptions,
      fitView,
      getNodes,
      getNodesBounds,
      inspectorOpen,
      northStarId,
      setViewport,
    ]
  )

  // Fit centres the map on half pixels, which smears every 1px line; each move,
  // a toolbar glide included, lands on whole pixels so the links stay crisp.
  const snapViewport = useCallback<OnMoveEnd>(
    (_, viewport) => {
      const x = Math.round(viewport.x)
      const y = Math.round(viewport.y)

      if (x !== viewport.x || y !== viewport.y) {
        void setViewport({ x, y, zoom: viewport.zoom })
      }
    },
    [setViewport]
  )

  useEffect(() => {
    nodesRef.current = nodes
    edgesRef.current = edges
  }, [edges, nodes])

  useEffect(() => {
    if (!measured || framedRef.current) return

    framedRef.current = true
    frameOpening(0)
  }, [frameOpening, measured])

  useEffect(() => {
    const id = revealRef.current

    if (!id) return

    if (id === "opening") {
      // A reset swaps in unmeasured cards; the frame waits until they have a size.
      if (!nodes.every((node) => node.measured?.width)) return

      revealRef.current = null
      frameOpening(glide())
      return
    }

    if (id !== "all" && !nodes.some((node) => node.id === id)) return

    revealRef.current = null
    // A new card arrives in the whole map rather than filling the canvas.
    void fitView({ ...fitOptions, duration: glide() })
  }, [fitOptions, fitView, frameOpening, nodes])

  // A deleted card simply stops resolving; a stale id no-ops everywhere else.
  const inspectedNode = nodes.find((node) => node.id === inspected)
  const target = useMemo(
    () => (inspectedNode ? { nodeId: inspectedNode.id } : null),
    [inspectedNode]
  )
  const baseline = useMemo(
    () => (inspectedNode ? draftOf(inspectedNode) : undefined),
    [inspectedNode]
  )

  // Named by the far card, and chipped with what the link itself says: a
  // coefficient, the work's progress, or the far number this period.
  const wiring = useMemo(() => {
    const linkTo = (edge: MapEdgeType, farId: string): Link => {
      const far = nodes.find((candidate) => candidate.id === farId)
      const base = { edgeId: edge.id, nodeId: farId }

      if (!far) {
        return {
          ...base,
          name: farId,
          mark: null,
          chip: farId,
          tone: "outline",
        }
      }

      if (far.type === "initiative") {
        return {
          ...base,
          name: far.data.title,
          mark: SOURCE_MARK[far.data.source],
          chip: `${far.data.done}% done`,
          tone: STATUS_CHIP[far.data.status],
        }
      }

      const name = far.data.title
      const mark = ROLE_MARK[far.data.role]

      if (edge.type === "moves") {
        const r = edge.data?.correlation

        return r === undefined
          ? { ...base, name, mark, chip: "Not measured", tone: "primary-light" }
          : {
              ...base,
              name,
              mark,
              chip: formatCorrelation(r),
              tone: r < 0 ? "destructive-light" : "success-light",
            }
      }

      const cell = far.data.values[period]

      return {
        ...base,
        name,
        mark,
        chip: `${formatValue(far.data.unit, cell.value)} ${formatDelta(cell.delta)}`,
        tone:
          cell.delta === 0
            ? "primary-light"
            : isGood(far.data.direction, cell.delta)
              ? "success-light"
              : "destructive-light",
      }
    }
    const endOf = (node: MapNodeType) => ({
      id: node.id,
      title: node.data.title,
      mark:
        node.type === "initiative"
          ? SOURCE_MARK[node.data.source]
          : ROLE_MARK[node.data.role],
    })

    return {
      upstream: edges
        .filter((edge) => edge.target === inspected)
        .map((edge) => linkTo(edge, edge.source)),
      downstream: edges
        .filter((edge) => edge.source === inspected)
        .map((edge) => linkTo(edge, edge.target)),
      sources: nodes.filter((node) => node.id !== inspected).map(endOf),
      targets: nodes
        .filter((node) => node.type === "metric" && node.id !== inspected)
        .map(endOf),
    }
  }, [edges, inspected, nodes, period])

  // The reason anyone opens a growth map, so it is one click from the toolbar.
  const focusNorthStar = useCallback(() => {
    frameStar(glide())
  }, [frameStar])

  // What the link is follows from what is at its start: work drives a
  // metric, a metric moves one.
  const onConnect = useCallback(
    (connection: Connection) => {
      const from = nodesRef.current.find(
        (node) => node.id === connection.source
      )

      setEdges((current) =>
        addEdge(
          {
            ...connection,
            id: `${connection.source}->${connection.target}`,
            type: from?.type === "initiative" ? "drives" : "moves",
          },
          current
        )
      )
    },
    [setEdges]
  )

  // An edge end can be dragged onto another card, so links stay editable. A
  // coefficient belongs to the pair it was measured on, so a moved end drops it.
  const onReconnect = useCallback(
    (oldEdge: MapEdgeType, connection: Connection) => {
      const from = nodesRef.current.find(
        (node) => node.id === connection.source
      )
      const type = from?.type === "initiative" ? "drives" : "moves"

      setEdges((current) =>
        reconnectEdge({ ...oldEdge, type, data: {} }, connection, current)
      )
    },
    [setEdges]
  )

  // The draft is seeded on open, so typing never fights the canvas.
  const inspect = useCallback((nodeId: string) => {
    const node = nodesRef.current.find((candidate) => candidate.id === nodeId)

    if (!node) return

    setDraft(draftOf(node))
    setInspected(nodeId)
    setInspectorOpen(true)
    // Any open uses up the automatic one, so it never replaces a chosen card.
    openedRef.current = true
    setOpenedOnLoad(false)
  }, [])

  // One star at a time: the promoted card takes the role and the delete
  // guard, and the card it replaces goes back to being an input.
  const promote = useCallback(
    (nodeId: string) => {
      const taken = snapshot()
      setNodes((current) =>
        current.map((node): MapNodeType => {
          if (node.type !== "metric") return node

          if (node.id === nodeId) {
            return {
              ...node,
              deletable: false,
              data: { ...node.data, role: "north_star" },
            }
          }

          return node.data.role === "north_star"
            ? {
                ...node,
                deletable: true,
                data: { ...node.data, role: "input" },
              }
            : node
        })
      )
      setNorthStarId(nodeId)
      // An open panel keeps up, or its next Save would undo the promotion.
      setDraft((current) => {
        if (current.kind !== "metric") return current

        if (inspected === nodeId) return { ...current, role: "north_star" }

        return current.role === "north_star"
          ? { ...current, role: "input" }
          : current
      })
      toast.success("North star changed", {
        description: titleOf(nodeId),
        icon: TOAST_SUCCESS_ICON,
        action: { label: "Undo", onClick: () => restore(taken) },
        duration: 8000,
      })
    },
    [inspected, restore, setNodes, snapshot, titleOf]
  )

  const save = useCallback(() => {
    if (!inspected) return

    const taken = snapshot()
    const name = draft.title || titleOf(inspected)

    setNodes((current) =>
      current.map((node): MapNodeType => {
        if (node.id !== inspected) return node

        if (node.type === "initiative" && draft.kind === "initiative") {
          return {
            ...node,
            data: {
              title: draft.title,
              source: draft.source,
              issues: Math.max(0, Math.round(num(draft.issues))),
              done: Math.min(100, Math.max(0, Math.round(num(draft.done)))),
              status: draft.status,
            },
          }
        }

        if (node.type === "metric" && draft.kind === "metric") {
          const values = { ...node.data.values }

          for (const key of PERIODS) {
            values[key] = {
              value: num(draft.values[key].value),
              delta: num(draft.values[key].delta),
            }
          }

          const goalLabel = draft.goalLabel.trim()

          return {
            ...node,
            data: {
              ...node.data,
              title: draft.title,
              aggregation: draft.aggregation,
              unit: draft.unit,
              direction: draft.direction,
              values,
              goal: goalLabel
                ? {
                    label: goalLabel,
                    progress: Math.min(
                      100,
                      Math.max(0, Math.round(num(draft.goalProgress)))
                    ),
                  }
                : undefined,
            },
          }
        }

        return node
      })
    )

    // Role goes through promotion, so the old star is handled with it.
    if (draft.kind === "metric") {
      if (draft.role === "north_star" && inspected !== northStarId) {
        promote(inspected)
      } else if (draft.role !== "north_star" && inspected !== northStarId) {
        const role: MetricRole = draft.role

        setNodes((current) =>
          current.map((node): MapNodeType =>
            node.id === inspected && node.type === "metric"
              ? { ...node, data: { ...node.data, role } }
              : node
          )
        )
      }
    }

    setInspectorOpen(false)
    toast.success("Card updated", {
      description: name,
      icon: TOAST_SUCCESS_ICON,
      action: { label: "Undo", onClick: () => restore(taken) },
      duration: 8000,
    })
  }, [
    draft,
    inspected,
    northStarId,
    promote,
    restore,
    setNodes,
    snapshot,
    titleOf,
  ])

  // A wide screen opens on the one number the whole map is about; watched so
  // a window that grows past the width still gets it, and only the first time.
  useEffect(() => {
    const query = window.matchMedia(OPEN_QUERY)
    const openOnce = () => {
      if (!query.matches || openedRef.current) return

      openedRef.current = true
      // The panel arriving changes what the canvas has to itself.
      framedRef.current = false
      inspect(northStarId)
      setOpenedOnLoad(true)
    }

    openOnce()
    query.addEventListener("change", openOnce)
    return () => query.removeEventListener("change", openOnce)
  }, [inspect, northStarId])

  const unlink = useCallback(
    (edgeId: string) => {
      setEdges((current) => current.filter((edge) => edge.id !== edgeId))
    },
    [setEdges]
  )

  // The far end moves; the end the panel is open on stays. A link that would
  // double one already there, or loop back on itself, is left as it was.
  const relink = useCallback(
    (edgeId: string, endId: string) => {
      setEdges((current) => {
        const edge = current.find((candidate) => candidate.id === edgeId)

        if (!edge || endId === inspected) return current

        const moved =
          edge.target === inspected
            ? { ...edge, source: endId }
            : { ...edge, target: endId }
        const from = nodesRef.current.find((node) => node.id === moved.source)
        const type = from?.type === "initiative" ? "drives" : "moves"
        const next: MapEdgeType = {
          ...moved,
          id: `${moved.source}->${moved.target}`,
          type,
          data: {},
        }
        const taken = current.some(
          (candidate) =>
            candidate.id !== edgeId &&
            candidate.source === next.source &&
            candidate.target === next.target
        )
        const loops = reaches(
          next.target,
          next.source,
          nodesRef.current,
          current.filter((candidate) => candidate.id !== edgeId)
        )

        return taken || loops
          ? current
          : current.map((candidate) =>
              candidate.id === edgeId ? next : candidate
            )
      })
    },
    [inspected, setEdges]
  )

  // The id and the slot are settled before the updaters run: a state updater
  // must be pure, and a counter bumped inside one runs twice.
  const addInitiative = useCallback(() => {
    seq += 1
    const id = `init_${seq}`
    const x = COLUMN_X.initiative

    revealRef.current = id
    const card = createInitiativeNode(id, {
      x,
      y: nextRow(nodesRef.current, x),
    })

    setNodes((current) => [...current, card])
    toast.success("Initiative created", {
      description: card.data.title,
      icon: TOAST_SUCCESS_ICON,
    })
  }, [setNodes])

  const addMetric = useCallback(
    (role: "input" | "kpi") => {
      seq += 1
      const id = `${role === "kpi" ? "k" : "m"}_${seq}`
      const x = COLUMN_X[role]

      revealRef.current = id
      const card = createMetricNode(
        id,
        { x, y: nextRow(nodesRef.current, x) },
        role
      )

      setNodes((current) => [...current, card])
      toast.success("Metric created", {
        description: card.data.title,
        icon: TOAST_SUCCESS_ICON,
      })
    },
    [setNodes]
  )

  // A copy of the star is an input: there is one star, and it stays put.
  const duplicate = useCallback(
    (nodeId: string) => {
      const source = nodesRef.current.find((node) => node.id === nodeId)

      if (!source) return

      seq += 1
      const id = `${source.id.split("_")[0]}_${seq}`
      const position = {
        x: source.position.x,
        y: nextRow(nodesRef.current, source.position.x),
      }
      const title = `${source.data.title} copy`

      revealRef.current = id
      setNodes((current) => [
        ...current,
        source.type === "initiative"
          ? {
              ...source,
              id,
              selected: false,
              position,
              data: { ...source.data, title },
            }
          : {
              ...source,
              id,
              selected: false,
              deletable: true,
              position,
              data: {
                ...source.data,
                title,
                role:
                  source.data.role === "north_star"
                    ? "input"
                    : source.data.role,
              },
            },
      ])
      toast.success(
        source.type === "initiative"
          ? "Initiative duplicated"
          : "Metric duplicated",
        { description: source.data.title, icon: TOAST_SUCCESS_ICON }
      )
    },
    [setNodes]
  )

  // The prompt settles before the engine removes anything, so the snapshot it
  // takes still holds every card the confirmed delete is about to take.
  const confirmDelete = useCallback<OnBeforeDelete<MapNodeType, MapEdgeType>>(
    async (elements) => {
      const allowed = await onBeforeDelete(elements)

      if (allowed) {
        snapshot()
      }

      return allowed
    },
    [onBeforeDelete, snapshot]
  )

  // Runs after the engine removed them, so the count it reports is what left.
  const announceDelete = useCallback<OnDelete<MapNodeType, MapEdgeType>>(
    ({ nodes: removed }) => {
      if (removed.length === 0) return

      const taken = undoRef.current

      toast.success(removed.length > 1 ? "Cards deleted" : "Card deleted", {
        description:
          removed.length > 1
            ? `${removed.length} cards left the map.`
            : removed[0].data.title,
        icon: TOAST_SUCCESS_ICON,
        action: { label: "Undo", onClick: () => restore(taken) },
        duration: 8000,
      })
    },
    [restore]
  )

  // One removal path, so the engine drops the links with the card and the
  // deletable flag is honoured however the delete was fired.
  const remove = useCallback(
    (nodeId: string) => {
      void deleteElements({ nodes: [{ id: nodeId }] })
    },
    [deleteElements]
  )

  // dagre reads the measured cards, so a tidy respects a taller goal card.
  const autoLayout = useCallback(() => {
    revealRef.current = "all"
    setNodes((current) => layoutMap(current, edgesRef.current))
  }, [setNodes])

  // Focus would otherwise drop to the body as the dock goes inert.
  const close = useCallback(() => {
    if (inspected) {
      document
        .querySelector<HTMLElement>(`.react-flow__node[data-id="${inspected}"]`)
        ?.focus()
    }

    setInspectorOpen(false)
  }, [inspected])

  // Back to the block as it loaded: the seeded map, the seeded star, and the
  // panel wherever it opened on this width.
  const reset = useCallback(() => {
    const seeded = INITIAL_NODES.map((node) => ({ ...node }))

    revealRef.current = "opening"
    // The draft is read from the ref, which still holds the edited map this click.
    nodesRef.current = seeded
    setNorthStarId(NORTH_STAR_ID)
    setNodes(seeded)
    setEdges(INITIAL_EDGES.map((edge) => ({ ...edge })))

    if (window.matchMedia(OPEN_QUERY).matches) {
      inspect(NORTH_STAR_ID)
      return
    }

    setInspectorOpen(false)
    setInspected(null)
  }, [inspect, setEdges, setNodes])

  // Counts come from the cards themselves, so they cannot drift from the canvas.
  const initiatives = nodes.filter((node) => node.type === "initiative").length
  const metrics = nodes.length - initiatives
  const counts = `${plural(initiatives, "项保障举措")} · ${plural(metrics, "张指标卡")}`
  // The header says what the pills on the lines say: a metric link keeps its
  // correlation, or reads as not measured once a moved end drops it.
  const correlations = edges.filter((edge) => edge.type === "moves")
  const unmeasured = correlations.filter(
    (edge) => edge.data?.correlation === undefined
  ).length
  const coverage = unmeasured
    ? plural(unmeasured, "条未测连线")
    : plural(correlations.length, "条份额连线")
  // Pan holds every card still, so a drag anywhere moves the view, never the map.
  const editable = tool === "select"

  return (
    <MapActionsProvider
      period={period}
      northStarId={northStarId}
      open={inspectorOpen && inspectedNode !== undefined}
      openedOnLoad={openedOnLoad}
      inspect={inspect}
      close={close}
      save={save}
      setDraft={setDraft}
      duplicate={duplicate}
      remove={remove}
      promote={promote}
      unlink={unlink}
      relink={relink}
      target={target}
      draft={draft}
      baseline={baseline}
      wiring={wiring}
    >
      <div className="bg-background flex h-svh w-full flex-col">
        {/* Three zones: what this is, which period leads, what you can do. The start
            track shrinks and the end keeps its buttons whole, so none covers the toggle. */}
        <header className="grid h-12 shrink-0 grid-cols-[minmax(0,1fr)_auto_1fr] items-center gap-3 border-b px-4 max-md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="flex min-w-0 items-center gap-2">
            {/* The trail stops at the parent; the title is its own heading, so it keeps
                text-sm in every style, where some styles shrink the crumb list. */}
            <Breadcrumb className="max-sm:hidden">
              <BreadcrumbList className="flex-nowrap">
                <BreadcrumbItem>
                  {/* customize: point at your maps list route. */}
                  <BreadcrumbLink href="#">{MAP.section}</BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
              </BreadcrumbList>
            </Breadcrumb>
            <h1 className="min-w-0 truncate text-sm font-semibold">
              {MAP.name}
            </h1>
            <Separator
              orientation="vertical"
              className="h-4 data-vertical:self-center max-xl:hidden"
            />
            {/* Collapses with sr-only below xl, where the centred toggle leaves
                this zone half the header; a phone still hears the counts. */}
            <p className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs max-xl:sr-only">
              <span className="shrink-0 tabular-nums">{counts}</span>
              <span
                aria-hidden="true"
                className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"
              />
              <span className="min-w-0 truncate tabular-nums">{coverage}</span>
              <span
                aria-hidden="true"
                className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"
              />
              {/* The avatar carries who owns the number; the name is the label. */}
              <Avatar aria-hidden="true" className="size-4 shrink-0">
                <AvatarImage src={MAP.owner.avatar} alt="" />
                <AvatarFallback className="text-[8px]">
                  {MAP.owner.initials}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 truncate">{MAP.owner.name}</span>
            </p>
          </div>
          {/* The sentence a screen reader hears change as the period moves. */}
          <p role="status" className="sr-only">
            {`${PERIOD_LABEL[period]}，${plural(initiatives, "项保障举措")}，${plural(metrics, "张指标卡")}`}
          </p>
          {/* One value with no panel to switch, so a toggle group rather than tabs;
              at its default size it stands as tall as the header buttons. */}
          <ToggleGroup
            multiple={false}
            value={[period]}
            onValueChange={(value) => {
              const next = value[0]

              if (isPeriod(next)) {
                setPeriod(next)
              }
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
            <FlowKeys />
            <AddMetricButton onAddInput={() => addMetric("input")} />
            <MapMenu
              onAddKpi={() => addMetric("kpi")}
              onAddInitiative={addInitiative}
              onReset={reset}
            />
          </div>
        </header>
        <div
          ref={canvasRef}
          className="relative flex min-h-0 flex-1 overflow-hidden"
        >
          <FlowCanvas<MapNodeType, MapEdgeType>
            className={EDGE_STROKE}
            showMiniMap={false}
            fitViewOptions={fitOptions}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onReconnect={onReconnect}
            reconnectRadius={16}
            isValidConnection={isValidConnection}
            onBeforeDelete={confirmDelete}
            onDelete={announceDelete}
            onMoveEnd={snapViewport}
            nodesDraggable={editable}
            nodesConnectable={editable}
            edgesReconnectable={editable}
          >
            {/* 16px, not the kit's 24, so the bar shares the floating inspector's
                inset-y-4 end-4 edge; the engine's margin is unlayered, so this wins. */}
            <Panel position="bottom-left" className="m-4!">
              <CanvasToolbar
                tool={tool}
                onToolChange={setTool}
                fitViewOptions={fitOptions}
                onFocusNorthStar={focusNorthStar}
                onAutoLayout={autoLayout}
              />
            </Panel>
          </FlowCanvas>
          <NodeInspectorPanel />
          {dialog}
        </div>
      </div>
    </MapActionsProvider>
  )
}