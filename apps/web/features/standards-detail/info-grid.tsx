"use client"

// ReUI Data Grid reads live TanStack table instances; opt out of React Compiler.
"use no memo"

import { useMemo } from "react"
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from "@/components/reui/data-grid/data-grid"
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header"
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table"
import {
  RowHint,
  type InfoRowItem,
} from "@/components/blocks/form-6/components/verification-section"
import { useTable, type ColumnDef } from "@tanstack/react-table"

import {
  infoCellValue,
  infoValueText,
  toInfoGridRows,
  type InfoGridRow,
} from "./info-grid-model"

function LabelCell({ row }: { row: InfoGridRow }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
      <span className="min-w-0 whitespace-nowrap">{row.label}</span>
      {row.labelHint ? (
        <RowHint label={`${row.label} info`}>{row.labelHint}</RowHint>
      ) : null}
    </span>
  )
}

function ValueCell({ row }: { row: InfoGridRow }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm leading-6 text-foreground">
      <span className="min-w-0 break-words">{infoCellValue(row.value)}</span>
      {row.valueHint ? (
        <RowHint label={`${row.label} value info`}>{row.valueHint}</RowHint>
      ) : null}
    </span>
  )
}

/**
 * Read-only two-column info table using the same ReUI Data Grid language as
 * the standards specification tables. Shared `InfoRows` stays untouched for
 * the other pages that still use it.
 */
export function InfoGrid({ rows }: { rows: InfoRowItem[] }) {
  const data = useMemo(() => toInfoGridRows(rows), [rows])

  const columns = useMemo<ColumnDef<DataGridFeatures, InfoGridRow>[]>(
    () => [
      {
        id: "label",
        enableSorting: false,
        accessorFn: (row) => row.label,
        header: ({ column }) => (
          <DataGridColumnHeader title="字段" column={column} />
        ),
        cell: ({ row }) => <LabelCell row={row.original} />,
        size: 176,
        meta: {
          headerClassName:
            "w-[8rem] min-w-[8rem] sm:w-[11rem] sm:min-w-[11rem]",
          cellClassName:
            "w-[8rem] min-w-[8rem] align-top sm:w-[11rem] sm:min-w-[11rem]",
        },
      },
      {
        id: "value",
        enableSorting: false,
        accessorFn: (row) => infoValueText(row.value),
        header: ({ column }) => (
          <DataGridColumnHeader title="内容" column={column} />
        ),
        cell: ({ row }) => <ValueCell row={row.original} />,
        meta: {
          cellClassName: "align-top",
        },
      },
    ],
    []
  )

  const grid = useTable({
    features: dataGridFeatures,
    data,
    columns,
    getRowId: (row) => row.id,
    // Info grids are never paged; render every row (TanStack defaults to 10).
    manualPagination: true,
  })

  return (
    <DataGrid
      table={grid}
      recordCount={data.length}
      emptyMessage="未登记数据"
      tableLayout={{
        dense: true,
        width: "auto",
        headerBorder: true,
        rowBorder: true,
        cellBorder: false,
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
      <DataGridTable />
    </DataGrid>
  )
}
