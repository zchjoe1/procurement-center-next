"use client"

// ReUI Data Grid reads live TanStack table instances; opt out of React Compiler.
"use no memo"

import { useMemo } from "react"
import { Badge } from "@/components/reui/badge"
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
} from "@/components/reui/frame"
import { IconTile } from "@/components/reui/icon-tile"
import { ClipboardCheck } from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { useTable, type ColumnDef } from "@tanstack/react-table"

import type { QualityDetail } from "@/lib/quality-data"
import { verdictBadge } from "./data"
import { EditableDetailRow } from "./editable-detail-row"
import { batchInfoCells } from "./quality-grid-model"

type BatchRow = {
  id: string
  cells: Record<string, string>
  verdict: ReturnType<typeof verdictBadge>
}

export function QualityBatchInfo({ detail }: { detail: QualityDetail }) {
  const cells = useMemo(() => batchInfoCells(detail), [detail])
  const badge = useMemo(() => verdictBadge(detail.verdict), [detail])
  const row = useMemo<BatchRow>(
    () => ({
      id: "batch",
      cells: Object.fromEntries(cells.map((cell) => [cell.key, cell.value])),
      verdict: badge,
    }),
    [badge, cells]
  )
  const columns = useMemo<ColumnDef<DataGridFeatures, BatchRow>[]>(
    () => [
      ...cells.map((cell): ColumnDef<DataGridFeatures, BatchRow> => ({
        id: cell.key,
        accessorFn: (entry: BatchRow) => entry.cells[cell.key],
        header: ({ column }) => (
          <DataGridColumnHeader title={cell.label} column={column} />
        ),
        cell: ({ row: entry }) => (
          <span className="font-medium whitespace-nowrap tabular-nums">
            {entry.original.cells[cell.key]}
          </span>
        ),
        meta: {
          headerClassName: "whitespace-nowrap",
          cellClassName: "whitespace-nowrap",
        },
      })),
      {
        id: "verdict",
        accessorFn: (entry: BatchRow) => entry.verdict.label,
        header: ({ column }) => (
          <DataGridColumnHeader title="判定结论" column={column} />
        ),
        cell: ({ row: entry }) => (
          <Badge variant={entry.original.verdict.variant}>
            {entry.original.verdict.label}
          </Badge>
        ),
        meta: {
          headerClassName: "text-center whitespace-nowrap",
          cellClassName: "text-center",
        },
      },
    ],
    [cells]
  )
  const grid = useTable({
    features: dataGridFeatures,
    data: [row],
    columns,
    getRowId: (entry) => entry.id,
    enableSorting: false,
    manualPagination: true,
  })

  return (
    <Frame stacked spacing="sm" dense className="w-full">
      <FrameHeader>
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile size="sm" aria-hidden="true">
            <ClipboardCheck />
          </IconTile>
          <div className="flex min-w-0 flex-col gap-0.5">
            <FrameTitle>批次信息</FrameTitle>
            <FrameDescription className="hidden truncate sm:block">
              这块委托的登记信息，来自检测记录快照。
            </FrameDescription>
          </div>
        </div>
      </FrameHeader>

      <FramePanel className="p-0! shadow-none!">
        {/* 宽屏：一行六列的横表，长内容在卡内横向滚动 */}
        <div className="hidden md:block">
          <DataGrid
            table={grid}
            recordCount={1}
            tableLayout={{
              dense: true,
              width: "auto",
              headerBorder: true,
              rowBorder: true,
              cellBorder: true,
              headerSticky: false,
              headerBackground: false,
              columnsResizable: false,
              columnsVisibility: false,
              columnsMovable: false,
              columnsPinnable: false,
              rowsDraggable: false,
              rowsPinnable: false,
              cellSelection: false,
            }}
          >
            <DataGridScrollArea orientation="horizontal">
              <DataGridTable />
            </DataGridScrollArea>
          </DataGrid>
        </div>

        {/* 窄屏：六列横表在 390 上会被裁掉判定列，改成一列一行的竖表 */}
        <div className="md:hidden">
          {cells.map((cell) => (
            <div key={cell.key}>
              <EditableDetailRow
                label={cell.label}
                display={
                  <span className="flex min-h-8 min-w-0 items-center text-sm font-medium text-foreground">
                    <span className="min-w-0 truncate tabular-nums">
                      {cell.value}
                    </span>
                  </span>
                }
              />
              <Separator />
            </div>
          ))}
          <EditableDetailRow
            label="判定结论"
            display={
              <span className="flex min-h-8 items-center">
                <Badge variant={badge.variant}>{badge.label}</Badge>
              </span>
            }
          />
        </div>
      </FramePanel>
    </Frame>
  )
}
