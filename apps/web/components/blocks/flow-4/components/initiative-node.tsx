import { Badge } from "@/components/reui/badge"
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

import {
  ContextMenu,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import { Progress } from "@/components/ui/progress"

import {
  INITIATIVE_LABEL,
  INITIATIVE_MARK,
  SOURCE_LABEL,
  STATUS_CHIP,
  STATUS_LABEL,
  type InitiativeNodeType,
} from "./data"
import { useMapActions } from "./map-actions"
import { DENSITY, NODE, NODE_HEADER, NODE_PANEL } from "./metric-node"
import { NodeMenuItems, NodeToolbarActions } from "./node-actions"

/**
 * Work that is meant to move a metric, in the same three bars as the metric
 * it feeds: who owns it, how far along it is, and what is left.
 */
export function InitiativeNode({
  data,
  deletable,
  id,
  isConnectable,
  selected,
}: NodeProps<InitiativeNodeType>) {
  const { inspect } = useMapActions()

  return (
    <div onDoubleClick={() => inspect(id)} className="relative">
      <NodeToolbarActions
        id={id}
        title={data.title}
        selected={!!selected}
        deletable={deletable ?? true}
        source={data.source}
      />
      <ContextMenu>
        <ContextMenuTrigger>
          <Frame
            dense
            spacing="default"
            data-selected={selected || undefined}
            className={cn(NODE, DENSITY)}
          >
            <FrameHeader className={NODE_HEADER}>
              <IconTile size="sm" variant="outline">
                {INITIATIVE_MARK}
              </IconTile>
              <div className="flex min-w-0 flex-col">
                <FrameTitle className="truncate leading-4">
                  {data.title}
                </FrameTitle>
                <FrameDescription className="truncate text-xs leading-4">
                  {INITIATIVE_LABEL}
                </FrameDescription>
              </div>
            </FrameHeader>
            {/* How far along it is, then who tracks it and what is still open,
                on the same two lines a metric uses. */}
            <FramePanel className={NODE_PANEL}>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tabular-nums">
                  {data.done}%
                </span>
                <Progress
                  value={data.done}
                  aria-label={`${data.done}% done`}
                  className="ms-auto w-10 shrink-0"
                />
                <Badge variant={STATUS_CHIP[data.status]} className="shrink-0">
                  {STATUS_LABEL[data.status]}
                </Badge>
              </div>
              <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <span className="truncate">{SOURCE_LABEL[data.source]}</span>
                <span
                  aria-hidden="true"
                  className="bg-muted-foreground/40 size-1 shrink-0 rounded-full"
                />
                <span className="shrink-0 tabular-nums">
                  {data.issues} 项待办
                </span>
              </div>
            </FramePanel>
          </Frame>
        </ContextMenuTrigger>
        <NodeMenuItems
          id={id}
          deletable={deletable ?? true}
          source={data.source}
        />
      </ContextMenu>
      {/* A port stays connectable by default, so Pan mode is passed down. */}
      <Handle
        id="out"
        type="source"
        position={Position.Right}
        isConnectable={isConnectable}
      />
    </div>
  )
}