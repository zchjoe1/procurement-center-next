"use client"

import { createContext, useContext, useMemo } from "react"
import type { BadgeProps } from "@/components/reui/badge"

import type {
  Aggregation,
  Direction,
  InitiativeStatus,
  MetricRole,
  Period,
  SourceKey,
  Unit,
} from "./data"

/**
 * What the panel edits; the kind picks which fields it draws. Numbers stay
 * strings here, so a half typed "-0." never snaps to zero under the cursor.
 */
export type Draft =
  | {
      kind: "metric"
      title: string
      role: MetricRole
      aggregation: Aggregation
      unit: Unit
      direction: Direction
      values: Record<Period, { value: string; delta: string }>
      goalLabel: string
      goalProgress: string
    }
  | {
      kind: "initiative"
      title: string
      source: SourceKey
      issues: string
      done: string
      status: InitiativeStatus
    }

export type InspectTarget = { nodeId: string } | null

/** One link off the open node: the far end and what the link itself says. */
export type Link = {
  edgeId: string
  nodeId: string
  name: string
  mark: React.ReactNode
  /** The chip on the port: a coefficient, or the far initiative's status. */
  chip: string
  tone: BadgeProps["variant"]
}

/** Something a link could be pointed at instead. */
export type LinkEnd = { id: string; title: string; mark: React.ReactNode }

export type Wiring = {
  upstream: Link[]
  downstream: Link[]
  /** Anything that can feed the open node: initiatives and other metrics. */
  sources: LinkEnd[]
  /** Anything the open node can move: other metrics. */
  targets: LinkEnd[]
}

type MapActionsApi = {
  /** The column every metric card emphasises. */
  period: Period
  northStarId: string
  /** A read-only map offers the view controls, never edits. */
  readOnly?: boolean
  open: boolean
  /** The open panel is the one the map opened on load, not one a person chose. */
  openedOnLoad: boolean
  inspect: (nodeId: string) => void
  close: () => void
  save: () => void
  setDraft: React.Dispatch<React.SetStateAction<Draft>>
  duplicate: (nodeId: string) => void
  remove: (nodeId: string) => void
  /** Makes this metric the north star and returns the old one to an input. */
  promote: (nodeId: string) => void
  unlink: (edgeId: string) => void
  relink: (edgeId: string, endId: string) => void
  target: InspectTarget
  draft: Draft
  /** The draft as it was seeded, so the panel knows when there is an edit. */
  baseline: Draft | undefined
  wiring: Wiring
}

const MapActionsContext = createContext<MapActionsApi | null>(null)

/** Nodes reach the map's actions here; the shell owns the state. */
export function useMapActions() {
  const api = useContext(MapActionsContext)

  if (!api) {
    throw new Error("useMapActions must be used inside MapActionsProvider")
  }

  return api
}

export function MapActionsProvider({
  children,
  ...api
}: MapActionsApi & { children: React.ReactNode }) {
  // A fresh object here would re-render every node on any shell render.
  const value = useMemo(
    () => api,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      api.period,
      api.northStarId,
      api.readOnly,
      api.open,
      api.openedOnLoad,
      api.inspect,
      api.close,
      api.save,
      api.setDraft,
      api.duplicate,
      api.remove,
      api.promote,
      api.unlink,
      api.relink,
      api.target,
      api.draft,
      api.baseline,
      api.wiring,
    ]
  )

  return (
    <MapActionsContext.Provider value={value}>
      {children}
    </MapActionsContext.Provider>
  )
}
