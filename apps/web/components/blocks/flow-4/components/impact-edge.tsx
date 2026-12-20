import { Badge } from "@/components/reui/badge"
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  useStore,
  type EdgeProps,
} from "@xyflow/react"
import { cn } from "cn"

import { formatCorrelation, type MapEdgeType } from "./data"
import { SUPPLY_TREE } from "./flow-layout"

// The engine ends an edge at the handle box's outer edge rather than its
// centre, which leaves the line half a port short of the dot it should meet.
const PORT_RADIUS = 3

/** An initiative's link: no pill, since nothing measured it. */
export function DrivesEdge(props: EdgeProps<MapEdgeType>) {
  return <ImpactEdge {...props} />
}

/**
 * A metric to metric link. Every line is the same 1px grey, so the pill is what
 * marks one: it carries the coefficient, or says the pair was never measured.
 */
export function MovesEdge(props: EdgeProps<MapEdgeType>) {
  return <ImpactEdge {...props} measured />
}

function ImpactEdge({
  data,
  id,
  measured,
  sourcePosition,
  sourceX,
  sourceY,
  targetPosition,
  targetX,
  targetY,
}: EdgeProps<MapEdgeType> & { measured?: boolean }) {
  // Strokes scale with the viewport, so dividing by zoom holds every line at 1px.
  const zoom = useStore((state) => state.transform[2])
  // A 1px line centred on a whole pixel smears across two, so every point lands on
  // a half pixel at this zoom; the viewport itself snaps to whole pixels.
  const crisp = (value: number) => (Math.round(value * zoom - 0.5) + 0.5) / zoom
  // The port correction comes first, so the snapped end still meets the dot.
  const source = { x: crisp(sourceX - PORT_RADIUS), y: crisp(sourceY) }
  const target = { x: crisp(targetX + PORT_RADIUS), y: crisp(targetY) }
  let path: string
  let labelX: number
  let labelY: number

  if (data?.lane === "root-gap" || data?.lane === "col-gap") {
    // Supply tree links step through the gap between adjacent columns and
    // branch to the row's card, so no card covers the line or its pill. The
    // pill sits beside the target row, unique within that column.
    const laneX = crisp(targetX - 40)
    const dir = target.y >= source.y ? 1 : -1
    const radius = Math.min(12, Math.abs(target.y - source.y) / 2)

    path = [
      `M ${source.x} ${source.y}`,
      `L ${laneX - radius} ${source.y}`,
      `Q ${laneX} ${source.y} ${laneX} ${source.y + dir * radius}`,
      `L ${laneX} ${target.y - dir * radius}`,
      `Q ${laneX} ${target.y} ${laneX + radius} ${target.y}`,
      `L ${target.x} ${target.y}`,
    ].join(" ")
    labelX = laneX
    labelY = target.y
  } else if (data?.lane === "left-rail") {
    // A left-column category's children sit past the right category column.
    // The link rises through the gap between the category columns, crosses
    // above the first row, and drops through the gap before its child column,
    // so it crosses no card and keeps its pill in that clear gap.
    const railInX = crisp(source.x + 24)
    const railOutX = crisp(targetX - 40)
    const corridorY = crisp(SUPPLY_TREE.railCorridorY)
    const rise = 12
    const fall = Math.min(12, Math.abs(target.y - corridorY) / 2)

    path = [
      `M ${source.x} ${source.y}`,
      `L ${railInX - rise} ${source.y}`,
      `Q ${railInX} ${source.y} ${railInX} ${source.y - rise}`,
      `L ${railInX} ${corridorY + rise}`,
      `Q ${railInX} ${corridorY} ${railInX + rise} ${corridorY}`,
      `L ${railOutX - rise} ${corridorY}`,
      `Q ${railOutX} ${corridorY} ${railOutX} ${corridorY + rise}`,
      `L ${railOutX} ${target.y - fall}`,
      `Q ${railOutX} ${target.y} ${railOutX + fall} ${target.y}`,
      `L ${target.x} ${target.y}`,
    ].join(" ")
    labelX = railOutX
    labelY = target.y
  } else {
    // Right angles with a soft corner, so a fan-in reads as wiring rather than
    // as curves crossing the same gap.
    ;[path, labelX, labelY] = getSmoothStepPath({
      borderRadius: 12,
      centerX: crisp((source.x + target.x) / 2),
      centerY: crisp((source.y + target.y) / 2),
      sourcePosition,
      sourceX: source.x,
      sourceY: source.y,
      targetPosition,
      targetX: target.x,
      targetY: target.y,
    })
  }
  const r = data?.correlation

  return (
    <>
      {/* Always solid; a selected link takes the engine's selected stroke. */}
      <BaseEdge id={id} path={path} style={{ strokeWidth: 1 / zoom }} />
      {measured ? (
        <EdgeLabelRenderer>
          {/* A hairline pill on the line, with the tone in the figure rather
              than in the fill; outline is translucent, so it takes a ground. */}
          <div
            className="absolute"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            <Badge
              variant="outline"
              className={cn(
                // outline turns translucent in dark, which would let the line
                // it sits on show through the pill.
                "bg-card tabular-nums dark:bg-card",
                r !== undefined && r < 0 && "text-destructive"
              )}
            >
              {r === undefined ? "Not measured" : formatCorrelation(r)}
            </Badge>
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  )
}
