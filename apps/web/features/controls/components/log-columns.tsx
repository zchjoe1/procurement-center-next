"use no memo"

import { type DataGridFeatures } from "@/components/reui/data-grid/data-grid"
import { type ColumnDef, type Row } from "@tanstack/react-table"

import { type LogEntry } from "./firewall-engine"
import {
  MatchedCell,
  RequestCell,
  SourceCell,
  TimeCell,
  type OpenRequest,
} from "./log-cells"
import { VerdictFace } from "./value-faces"

type LogRow = Row<DataGridFeatures, LogEntry>

/** One line per event; the cells' hover cards carry the rest. */
export function createLogColumns(
  onOpen: OpenRequest
): ColumnDef<DataGridFeatures, LogEntry>[] {
  return [
    {
      id: "time",
      accessorKey: "at",
      header: "Time",
      cell: ({ row }: { row: LogRow }) => <TimeCell entry={row.original} />,
      size: 80,
      enableSorting: false,
    },
    {
      id: "verdict",
      accessorKey: "verdict",
      header: "Verdict",
      cell: ({ row }: { row: LogRow }) => (
        <VerdictFace verdict={row.original.verdict} />
      ),
      size: 116,
      enableSorting: false,
    },
    {
      id: "source",
      accessorKey: "ip",
      header: "Source",
      cell: ({ row }: { row: LogRow }) => (
        <SourceCell entry={row.original} onOpen={onOpen} />
      ),
      size: 164,
      enableSorting: false,
    },
    {
      id: "request",
      accessorKey: "path",
      header: "Action",
      cell: ({ row }: { row: LogRow }) => (
        <RequestCell entry={row.original} onOpen={onOpen} />
      ),
      size: 236,
      enableSorting: false,
    },
    {
      id: "matched",
      header: "Matched By",
      cell: ({ row }: { row: LogRow }) => (
        <MatchedCell entry={row.original} onOpen={onOpen} />
      ),
      size: 184,
      enableSorting: false,
    },
  ]
}
