import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { Handle, Position, type NodeProps } from "@xyflow/react"
import { cn } from "cn"
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react"

import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu"
import { Progress } from "@/components/reui/progress"

import {
  AGGREGATION_LABEL,
  formatDelta,
  formatValue,
  isGood,
  PERIOD_LABEL,
  ROLE_LABEL,
  ROLE_MARK,
  type MetricNodeType,
} from "./data"
import { useMapActions } from "./map-actions"
import { NodeMenuItems, NodeToolbarActions } from "./node-actions"

// The frame's own ground is translucent, which would let the canvas dots
// through; selection is a ring the node owns, focus the one the engine strips.
export const NODE =
  "bg-muted w-64 data-selected:ring-primary/25 dark:data-selected:ring-primary/40 data-selected:ring-[3px] in-[.react-flow__node:focus-visible]:ring-2 in-[.react-flow__node:focus-visible]:ring-ring/50"

// A node is a label bar over one reading, so the bars pull in from the house
// rung: a 12px inset, 6px on the chrome bar and 10px under the number.
export const DENSITY =
  "[--frame-panel-px-adjust:--spacing(-1)] [--frame-panel-py-adjust:--spacing(-1.5)] [--frame-panel-header-px-adjust:--spacing(-1)] [--frame-panel-header-py-adjust:--spacing(-0.5)]"

// Nothing trails the title, so the text column keeps its full width and the
// longest seeded name still reads whole.
export const NODE_HEADER = "flex-row items-center gap-2.5"

// One reading per node: the fact on top, the detail that qualifies it under.
export const NODE_PANEL = "flex flex-col gap-1"

/**
 * A number the business watches: the header names it, the panel carries what
 * it says for the period the toolbar picked.
 */
export function MetricNode({
  data,
  deletable,
  id,
  isConnectable,
  selected,
}: NodeProps<MetricNodeType>) {
  const { inspect, period, readOnly } = useMapActions()
  const star = data.role === "north_star"
  const cell = data.values[period]
  const flat = cell.delta === 0
  const card = (
    <Frame
      dense
      spacing="default"
      data-selected={selected || undefined}
      className={cn(NODE, DENSITY)}
    >
      <FrameHeader className={NODE_HEADER}>
        <IconTile size="sm" variant="outline">
          {ROLE_MARK[data.role]}
        </IconTile>
        <div className="flex min-w-0 flex-col">
          <FrameTitle className="truncate leading-4">{data.title}</FrameTitle>
          <FrameDescription className="truncate text-xs leading-4">
            {ROLE_LABEL[data.role]}
          </FrameDescription>
        </div>
        {data.expandable ? (
          <button
            type="button"
            aria-label={`${data.expanded ? "收起" : "展开"} ${data.title}`}
            aria-expanded={data.expanded === true}
            className="ms-auto inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            onPointerDown={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation()
              if (event.detail > 1) return
              inspect(id)
            }}
          >
            {data.expanded ? (
              <ChevronDownIcon className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronRightIcon className="size-3.5" aria-hidden="true" />
            )}
          </button>
        ) : null}
      </FrameHeader>
      {/* The number leads; the line under it says which window it is
          read over and how it was rolled up. */}
      <FramePanel className={NODE_PANEL}>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "min-w-0 truncate font-semibold tabular-nums",
              star ? "text-base" : "text-sm"
            )}
          >
            {formatValue(data.unit, cell.value)}
          </span>
          <span
            className={cn(
              "ms-auto shrink-0 text-xs tabular-nums",
              flat
                ? "text-muted-foreground"
                : isGood(data.direction, cell.delta)
                  ? "text-success"
                  : "text-destructive"
            )}
          >
            {formatDelta(cell.delta)}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="truncate">{PERIOD_LABEL[period]}</span>
          <span
            aria-hidden="true"
            className="size-1 shrink-0 rounded-full bg-muted-foreground/40"
          />
          <span className="truncate">
            {AGGREGATION_LABEL[data.aggregation]}
          </span>
          {data.goal ? (
            <>
              <div className="bg-muted ms-auto h-1 w-10 shrink-0 overflow-hidden rounded-md">
                <Progress
                  value={data.goal.progress}
                  aria-label={`${data.goal.progress}% toward ${data.goal.label}`}
                  className="h-full rounded-md"
                />
              </div>
              <span className="shrink-0 tabular-nums">
                {data.goal.progress}%
              </span>
            </>
          ) : null}
        </div>
      </FramePanel>
    </Frame>
  )

  return (
    <div
      onDoubleClick={readOnly ? undefined : () => inspect(id)}
      className={cn("relative", data.expandable && "cursor-pointer")}
    >
      {readOnly ? null : (
        <NodeToolbarActions
          id={id}
          title={data.title}
          selected={!!selected}
          deletable={deletable ?? true}
          promotable={!star}
          openable={data.expandable === true}
        />
      )}
      {readOnly ? (
        card
      ) : (
        <ContextMenu>
          <ContextMenuTrigger>{card}</ContextMenuTrigger>
          <NodeMenuItems
            id={id}
            deletable={deletable ?? true}
            promotable={!star}
            openable={data.expandable === true}
          />
        </ContextMenu>
      )}
      {/* Both ports follow the card, which paints over any earlier handle, and
          take isConnectable, since a port ignores the canvas flag without it. */}
      <Handle
        id="in"
        type="target"
        position={Position.Left}
        isConnectable={isConnectable}
      />
      <Handle
        id="out"
        type="source"
        position={Position.Right}
        isConnectable={isConnectable}
      />
    </div>
  )
}
