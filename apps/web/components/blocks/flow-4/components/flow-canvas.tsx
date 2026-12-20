"use client"

import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  type Edge,
  type MiniMapProps,
  type Node,
  type ReactFlowProps,
} from "@xyflow/react"

import "@xyflow/react/dist/style.css"

import { cn } from "cn"

// React Flow paints from its own --xy-* variables; mapping them onto the
// shadcn tokens makes the canvas follow the active style and dark mode.
const FLOW_THEME = [
  "[--xy-background-color:transparent]",
  // Texture, not a grid: the field is the quietest thing on the canvas, and
  // the border token disappears entirely once the radius is halved by the zoom.
  "[--xy-background-pattern-color:color-mix(in_oklab,var(--muted-foreground)_18%,transparent)]",
  "[--xy-edge-stroke:color-mix(in_oklab,var(--muted-foreground)_75%,transparent)]",
  "[--xy-edge-stroke-selected:var(--primary)]",
  "[--xy-edge-stroke-width:1.5]",
  "[--xy-edge-label-background-color:var(--card)]",
  "[--xy-edge-label-color:var(--muted-foreground)]",
  "[--xy-connectionline-stroke:var(--primary)]",
  "[--xy-connectionline-stroke-width:1]",
  "[--xy-handle-background-color:var(--primary)]",
  "[--xy-handle-border-color:var(--card)]",
  "[--xy-controls-button-background-color:var(--card)]",
  "[--xy-controls-button-background-color-hover:var(--muted)]",
  "[--xy-controls-button-border-color:var(--border)]",
  "[--xy-controls-button-color:var(--foreground)]",
  "[--xy-controls-button-color-hover:var(--foreground)]",
  "[--xy-controls-box-shadow:none]",
  "[--xy-minimap-background-color:var(--card)]",
  "[--xy-minimap-mask-background-color:color-mix(in_oklab,var(--muted)_70%,transparent)]",
  "[--xy-minimap-node-background-color:color-mix(in_oklab,var(--muted-foreground)_35%,transparent)]",
  "[--xy-selection-background-color:color-mix(in_oklab,var(--primary)_8%,transparent)]",
  "[--xy-selection-border:1px_dashed_var(--primary)]",
  "[--xy-attribution-background-color:transparent]",
].join(" ")

/**
 * padding is a share of the viewport per side, so 0.1 leaves a real margin
 * without shrinking the graph; maxZoom 1 keeps Fit from magnifying it.
 */
export const FIT_VIEW_OPTIONS = { padding: 0.1, maxZoom: 1 }

type FlowCanvasProps<N extends Node, E extends Edge> = ReactFlowProps<N, E> & {
  className?: string
  /** A graph small enough to read whole does not need an overview. */
  showMiniMap?: boolean
  miniMapPosition?: MiniMapProps["position"]
  miniMapClassName?: string
  miniMapStyle?: MiniMapProps["style"]
}

export function FlowCanvas<N extends Node, E extends Edge>({
  className,
  children,
  showMiniMap = true,
  miniMapPosition = "bottom-right",
  miniMapClassName = "max-md:hidden",
  miniMapStyle,
  ...props
}: FlowCanvasProps<N, E>) {
  return (
    <div
      className={cn(
        // A plain ground, so the node's own muted bar is what reads as a card.
        "relative min-h-0 flex-1 bg-background",
        FLOW_THEME,
        className
      )}
    >
      <ReactFlow<N, E>
        fitView
        fitViewOptions={FIT_VIEW_OPTIONS}
        attributionPosition="bottom-center"
        minZoom={0.25}
        zoomOnDoubleClick={false}
        maxZoom={2}
        {...props}
      >
        {/* A fine field rather than a coarse grid. The pitch is what makes it
            fine; the radius is half the size times the zoom, so it stops there. */}
        <Background variant={BackgroundVariant.Dots} gap={14} size={2} />
        {showMiniMap ? (
          <MiniMap
            pannable
            zoomable
            position={miniMapPosition}
            className={miniMapClassName}
            style={miniMapStyle}
            ariaLabel="供应星图总览"
          />
        ) : null}
        {children}
      </ReactFlow>
    </div>
  )
}
